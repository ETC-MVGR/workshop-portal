use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::path::PathBuf;

use aes_gcm::aead::{Aead, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use anyhow::{bail, Context, Result};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use clap::Parser;
use rand::RngCore;

/// Magic header to identify WorkshopPortal encrypted runtime archives.
const MAGIC_HEADER: &[u8; 8] = b"WPPAK001";

#[derive(Parser, Debug)]
#[command(
    name = "packer-cli",
    version,
    about = "Pack and encrypt an extracted Antigravity directory into runtime.pak"
)]
struct Args {
    /// Path to the extracted official Antigravity directory
    #[arg(short, long)]
    input: PathBuf,

    /// Output path for the encrypted runtime.pak file
    #[arg(short, long, default_value = "runtime.pak")]
    output: PathBuf,

    /// Zstd compression level (1-22, default 6 for fast/balanced ratio)
    #[arg(short, long, default_value_t = 6)]
    level: i32,
}

struct TempFileGuard(PathBuf);

impl Drop for TempFileGuard {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn read_chunk_full<R: Read>(reader: &mut R, buf: &mut [u8]) -> io::Result<usize> {
    let mut total = 0;
    while total < buf.len() {
        let n = reader.read(&mut buf[total..])?;
        if n == 0 {
            break;
        }
        total += n;
    }
    Ok(total)
}

fn main() -> Result<()> {
    let args = Args::parse();

    if !args.input.is_dir() {
        bail!(
            "Input path '{}' does not exist or is not a directory",
            args.input.display()
        );
    }

    println!("[1/4] Archiving directory '{}'...", args.input.display());

    // Stream tar -> zstd into a temporary staging file so memory stays bounded.
    let staging_path = std::env::temp_dir().join(format!("wp_pack_{}.tar.zst", std::process::id()));
    let _staging_guard = TempFileGuard(staging_path.clone());
    {
        let staging_file = File::create(&staging_path)
            .with_context(|| format!("Failed to create staging file '{}'", staging_path.display()))?;
        let staging_writer = BufWriter::with_capacity(1024 * 1024, staging_file);
        let encoder = zstd::stream::Encoder::new(staging_writer, args.level)
            .context("Failed to initialize zstd encoder")?;
        let mut tar_builder = tar::Builder::new(encoder);
        tar_builder.follow_symlinks(false);
        tar_builder
            .append_dir_all(".", &args.input)
            .context("Failed to archive input directory")?;
        let encoder = tar_builder
            .into_inner()
            .context("Failed to finalize tar archive")?;
        let mut staging_writer = encoder
            .finish()
            .context("Failed to finalize zstd compression")?;
        staging_writer
            .flush()
            .context("Failed to flush staging file")?;
    }

    let compressed_len = fs::metadata(&staging_path)
        .with_context(|| format!("Failed to stat staging file '{}'", staging_path.display()))?
        .len();

    println!(
        "[2/4] Compressed archive size: {:.2} MiB",
        compressed_len as f64 / (1024.0 * 1024.0)
    );

    // Generate random 256-bit (32-byte) key and 96-bit (12-byte) base nonce
    let mut raw_key = [0u8; 32];
    let mut base_nonce = [0u8; 12];
    OsRng.fill_bytes(&mut raw_key);
    OsRng.fill_bytes(&mut base_nonce);

    let key = Key::<Aes256Gcm>::from_slice(&raw_key);
    let cipher = Aes256Gcm::new(key);

    println!("[3/4] Encrypting with AES-256-GCM (4 MiB authenticated chunks)...");

    if let Some(parent) = args.output.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .with_context(|| format!("Failed to create output directory '{}'", parent.display()))?;
        }
    }

    let out_file = File::create(&args.output)
        .with_context(|| format!("Failed to create '{}'", args.output.display()))?;
    let mut writer = BufWriter::new(out_file);

    // File format:
    // [0..8]   MAGIC_HEADER ("WPPAK001")
    // [8..20]  12-byte base nonce
    // [20..28] u64 LE total plaintext (compressed tar.zst) byte length
    // Followed by sequential chunks:
    //   [4 bytes u32 LE ciphertext_len] [ciphertext_len bytes of AES-256-GCM ciphertext+tag]
    // Each chunk i derives its unique nonce by XORing the last 8 bytes of base_nonce with i (u64 LE).
    writer.write_all(MAGIC_HEADER)?;
    writer.write_all(&base_nonce)?;
    writer.write_all(&compressed_len.to_le_bytes())?;

    const CHUNK_SIZE: usize = 4 * 1024 * 1024; // 4 MiB
    let staging_file = File::open(&staging_path)
        .with_context(|| format!("Failed to open staging file '{}'", staging_path.display()))?;
    let mut staging_reader = BufReader::with_capacity(1024 * 1024, staging_file);
    let mut chunk_buf = vec![0u8; CHUNK_SIZE];
    let mut chunk_idx: u64 = 0;

    loop {
        let n = read_chunk_full(&mut staging_reader, &mut chunk_buf)?;
        if n == 0 {
            break;
        }
        let nonce_bytes = derive_chunk_nonce(&base_nonce, chunk_idx);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = cipher
            .encrypt(nonce, &chunk_buf[..n])
            .map_err(|e| anyhow::anyhow!("AES-GCM encryption failed at chunk {}: {}", chunk_idx, e))?;

        let len_u32: u32 = ciphertext
            .len()
            .try_into()
            .context("Encrypted chunk exceeded u32::MAX")?;
        writer.write_all(&len_u32.to_le_bytes())?;
        writer.write_all(&ciphertext)?;
        chunk_idx += 1;
    }

    writer.flush()?;
    drop(_staging_guard);

    let final_size = fs::metadata(&args.output)?.len();
    println!(
        "[4/4] Successfully wrote '{}' ({:.2} MiB)",
        args.output.display(),
        final_size as f64 / (1024.0 * 1024.0)
    );
    println!();
    println!("==================== DECRYPTION KEY ====================");
    println!("Hex   : {}", hex::encode(raw_key));
    println!("Base64: {}", BASE64.encode(raw_key));
    println!("========================================================");
    println!("Paste the Hex key into your Mobile Admin Decryption Key Vault.");

    Ok(())
}

fn derive_chunk_nonce(base_nonce: &[u8; 12], chunk_idx: u64) -> [u8; 12] {
    let mut nonce = *base_nonce;
    let idx_bytes = chunk_idx.to_le_bytes();
    for i in 0..8 {
        nonce[4 + i] ^= idx_bytes[i];
    }
    nonce
}
