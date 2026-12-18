use std::fs::{self, File};
use std::io::{self, BufReader, Read, Seek, SeekFrom, Take};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use anyhow::{bail, Context, Result};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;

const MAGIC_HEADER: &[u8; 8] = b"WPPAK001";
const EMBEDDED_TRAILER_MAGIC: &[u8; 8] = b"WPEMBED1";

/// Parses a 32-byte AES-256 key from either 64-char hex or base64.
pub fn parse_decryption_key(input: &str) -> Result<[u8; 32]> {
    let trimmed = input.trim();
    if let Ok(bytes) = hex::decode(trimmed) {
        if bytes.len() == 32 {
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&bytes);
            return Ok(arr);
        }
    }
    if let Ok(bytes) = BASE64.decode(trimmed) {
        if bytes.len() == 32 {
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&bytes);
            return Ok(arr);
        }
    }
    bail!("Invalid decryption key: expected 32-byte Hex (64 chars) or Base64 string")
}

/// Locates `runtime.pak` adjacent to the WorkshopPortal executable, in Tauri's resource dir,
/// or in CWD ancestors (for dev).
pub fn resolve_runtime_pak(resource_dir: Option<&Path>) -> Result<PathBuf> {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let candidate = exe_dir.join("runtime.pak");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }

    if let Some(res_dir) = resource_dir {
        let candidate = res_dir.join("runtime.pak");
        if candidate.is_file() {
            return Ok(candidate);
        }
    }

    if let Ok(cwd) = std::env::current_dir() {
        for dir in cwd.ancestors().take(4) {
            let candidate = dir.join("runtime.pak");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }

    bail!("runtime.pak not found adjacent to WorkshopPortal executable")
}

fn derive_chunk_nonce(base_nonce: &[u8; 12], chunk_idx: u64) -> [u8; 12] {
    let mut nonce = *base_nonce;
    let idx_bytes = chunk_idx.to_le_bytes();
    for i in 0..8 {
        nonce[4 + i] ^= idx_bytes[i];
    }
    nonce
}

/// Streaming reader that decrypts AES-256-GCM chunks on the fly and emits progress.
struct DecryptChunkReader<R: Read, F: FnMut(u8)> {
    reader: R,
    cipher: Aes256Gcm,
    base_nonce: [u8; 12],
    total_plaintext_len: u64,
    bytes_read: u64,
    decrypted_bytes: u64,
    chunk_idx: u64,
    current_chunk: Vec<u8>,
    chunk_pos: usize,
    last_pct: u8,
    cancel_flag: Arc<AtomicBool>,
    on_progress: F,
}

impl<R: Read, F: FnMut(u8)> DecryptChunkReader<R, F> {
    fn new(
        mut reader: R,
        key_bytes: &[u8; 32],
        cancel_flag: &Arc<AtomicBool>,
        on_progress: F,
    ) -> Result<Self> {
        let mut magic = [0u8; 8];
        reader
            .read_exact(&mut magic)
            .context("Failed to read runtime.pak magic header")?;
        if &magic != MAGIC_HEADER {
            bail!("Invalid runtime.pak format (bad magic header)");
        }

        let mut base_nonce = [0u8; 12];
        reader
            .read_exact(&mut base_nonce)
            .context("Failed to read runtime.pak nonce")?;

        let mut len_buf = [0u8; 8];
        reader
            .read_exact(&mut len_buf)
            .context("Failed to read runtime.pak length")?;
        let total_plaintext_len = u64::from_le_bytes(len_buf);

        let key = Key::<Aes256Gcm>::from_slice(key_bytes);
        let cipher = Aes256Gcm::new(key);

        Ok(Self {
            reader,
            cipher,
            base_nonce,
            total_plaintext_len,
            bytes_read: 0,
            decrypted_bytes: 0,
            chunk_idx: 0,
            current_chunk: Vec::new(),
            chunk_pos: 0,
            last_pct: 0,
            cancel_flag: Arc::clone(cancel_flag),
            on_progress,
        })
    }

    fn load_next_chunk(&mut self) -> io::Result<bool> {
        let mut len_buf = [0u8; 4];
        match self.reader.read_exact(&mut len_buf) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => {
                if self.decrypted_bytes != self.total_plaintext_len {
                    return Err(io::Error::new(
                        io::ErrorKind::UnexpectedEof,
                        "Truncated runtime.pak: unexpected end of file",
                    ));
                }
                return Ok(false);
            }
            Err(e) => return Err(e),
        }

        let ct_len = u32::from_le_bytes(len_buf) as usize;
        let mut ct = vec![0u8; ct_len];
        self.reader.read_exact(&mut ct)?;

        let nonce_bytes = derive_chunk_nonce(&self.base_nonce, self.chunk_idx);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let plaintext = self
            .cipher
            .decrypt(nonce, ct.as_ref())
            .map_err(|_| {
                io::Error::new(
                    io::ErrorKind::InvalidData,
                    "AES-256-GCM authentication failed (wrong key or corrupted runtime.pak)",
                )
            })?;

        self.decrypted_bytes += plaintext.len() as u64;
        self.chunk_idx += 1;
        self.current_chunk = plaintext;
        self.chunk_pos = 0;
        Ok(true)
    }
}

impl<R: Read, F: FnMut(u8)> Read for DecryptChunkReader<R, F> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if self.cancel_flag.load(Ordering::SeqCst) {
            return Err(io::Error::new(
                io::ErrorKind::Interrupted,
                "Extraction cancelled",
            ));
        }

        if self.chunk_pos >= self.current_chunk.len() && !self.load_next_chunk()? {
            return Ok(0);
        }

        let avail = &self.current_chunk[self.chunk_pos..];
        let n = avail.len().min(buf.len());
        buf[..n].copy_from_slice(&avail[..n]);
        self.chunk_pos += n;
        self.bytes_read += n as u64;

        if let Some(raw_pct) = (self.bytes_read * 95).checked_div(self.total_plaintext_len) {
            let pct = raw_pct.min(95) as u8;
            if pct > self.last_pct {
                self.last_pct = pct;
                (self.on_progress)(pct);
            }
        }

        Ok(n)
    }
}

/// Stream-decrypts `runtime.pak` from any `Read` source (AES-256-GCM -> zstd -> tar) into `dest_dir`.
pub fn decrypt_and_extract_reader<R, F>(
    reader: R,
    key_bytes: &[u8; 32],
    dest_dir: &Path,
    cancel_flag: &Arc<AtomicBool>,
    mut on_progress: F,
) -> Result<()>
where
    R: Read,
    F: FnMut(u8, &str),
{
    on_progress(1, "Opening encrypted runtime.pak...");
    fs::create_dir_all(dest_dir)
        .with_context(|| format!("Failed to create ephemeral dir '{}'", dest_dir.display()))?;

    let decrypt_reader = DecryptChunkReader::new(reader, key_bytes, cancel_flag, |pct| {
        on_progress(pct, "Decrypting & extracting ephemeral workspace...");
    })?;

    let zstd_decoder = zstd::stream::Decoder::new(decrypt_reader)
        .context("Failed to initialize zstd decompressor")?;
    let mut archive = tar::Archive::new(zstd_decoder);
    archive
        .unpack(dest_dir)
        .context("Failed to extract decrypted archive")?;

    on_progress(100, "Ephemeral runtime ready");
    Ok(())
}

/// Checks if `runtime.pak` was appended as a PE/ELF overlay to the current executable.
/// Trailer layout at EOF: `[pak_len: u64 LE][b"WPEMBED1": 8 bytes]`.
fn open_embedded_pak() -> Result<Option<Take<BufReader<File>>>> {
    let exe_path = std::env::current_exe().context("Failed to locate current executable")?;
    let mut file = File::open(&exe_path)
        .with_context(|| format!("Failed to open executable '{}'", exe_path.display()))?;
    let file_len = file.metadata()?.len();
    if file_len < 16 {
        return Ok(None);
    }

    file.seek(SeekFrom::End(-16))?;
    let mut trailer = [0u8; 16];
    file.read_exact(&mut trailer)?;

    if &trailer[8..16] != EMBEDDED_TRAILER_MAGIC {
        return Ok(None);
    }

    let pak_len = u64::from_le_bytes(trailer[0..8].try_into().unwrap());
    let pak_offset = file_len
        .checked_sub(16 + pak_len)
        .context("Invalid embedded runtime.pak length in executable trailer")?;

    file.seek(SeekFrom::Start(pak_offset))?;
    Ok(Some(BufReader::with_capacity(1024 * 1024, file).take(pak_len)))
}

/// Stream-decrypts `runtime.pak` from an external path if present, or falls back to the embedded overlay.
pub fn decrypt_and_extract_auto<F>(
    pak_path: Option<&Path>,
    key_bytes: &[u8; 32],
    dest_dir: &Path,
    cancel_flag: &Arc<AtomicBool>,
    on_progress: F,
) -> Result<()>
where
    F: FnMut(u8, &str),
{
    if let Some(path) = pak_path {
        let file =
            File::open(path).with_context(|| format!("Failed to open '{}'", path.display()))?;
        let reader = BufReader::with_capacity(1024 * 1024, file);
        decrypt_and_extract_reader(reader, key_bytes, dest_dir, cancel_flag, on_progress)
    } else if let Some(embedded_reader) = open_embedded_pak()? {
        decrypt_and_extract_reader(embedded_reader, key_bytes, dest_dir, cancel_flag, on_progress)
    } else {
        bail!("runtime.pak not found adjacent to WorkshopPortal executable")
    }
}
