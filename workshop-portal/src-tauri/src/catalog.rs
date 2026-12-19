use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde::{Deserialize, Serialize};

use crate::process::SessionManager;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogApp {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub version: String,
    #[serde(default = "default_platform")]
    pub platform: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub extract: bool,
    #[serde(default)]
    pub builtin: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogRepo {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub url: String,
    #[serde(default = "default_branch")]
    pub branch: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub version: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub apps: Vec<CatalogApp>,
    #[serde(default)]
    pub repos: Vec<CatalogRepo>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileItem {
    pub name: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub path: String,
}

fn default_platform() -> String {
    "all".to_string()
}

fn default_branch() -> String {
    "main".to_string()
}

pub fn current_platform_id() -> String {
    let os = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    };
    let arch = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x64"
    };
    format!("{}-{}", os, arch)
}

pub fn builtin_catalog() -> Catalog {
    Catalog {
        version: "1.0.0".to_string(),
        updated_at: "2026-12-19".to_string(),
        apps: vec![
            CatalogApp {
                id: "antigravity-win".to_string(),
                name: "Antigravity IDE".to_string(),
                description: "Official isolated AI-native workspace running inside this session.".to_string(),
                version: "sandbox".to_string(),
                platform: "windows-x64".to_string(),
                category: "IDE".to_string(),
                url: None,
                extract: false,
                builtin: true,
            },
            CatalogApp {
                id: "antigravity-linux".to_string(),
                name: "Antigravity IDE".to_string(),
                description: "Official isolated AI-native workspace running inside this session.".to_string(),
                version: "sandbox".to_string(),
                platform: "linux-x64".to_string(),
                category: "IDE".to_string(),
                url: None,
                extract: false,
                builtin: true,
            },
            CatalogApp {
                id: "workshop-portal-repo".to_string(),
                name: "WorkshopPortal Source".to_string(),
                description: "Reference repository downloaded straight from GitHub into your workspace.".to_string(),
                version: "main".to_string(),
                platform: "all".to_string(),
                category: "Starter".to_string(),
                url: Some("https://github.com/ETC-MVGR/workshop-portal".to_string()),
                extract: true,
                builtin: false,
            },
        ],
        repos: vec![CatalogRepo {
            id: "etc-mvgr-starter".to_string(),
            name: "WorkshopPortal Repo".to_string(),
            description: "Pull the full repository archive from GitHub into your isolated workspace.".to_string(),
            url: "https://github.com/ETC-MVGR/workshop-portal".to_string(),
            branch: "main".to_string(),
        }],
    }
}

fn sanitize_filename(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim_matches('_');
    if trimmed.is_empty() {
        "download".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

/// Converts a plain GitHub repo URL like `https://github.com/OWNER/REPO`
/// into a downloadable branch archive zip URL. Direct URLs are kept as-is.
pub fn resolve_download_url(raw_url: &str, branch: Option<&str>) -> Result<(String, String), String> {
    let trimmed = raw_url.trim().trim_end_matches('/');
    if !trimmed.starts_with("https://") {
        return Err("Only HTTPS URLs are allowed for downloads".to_string());
    }

    if let Some(rest) = trimmed.strip_prefix("https://github.com/") {
        let parts: Vec<&str> = rest.split('/').collect();
        if parts.len() == 2 && !parts[0].is_empty() && !parts[1].is_empty() {
            let repo = parts[1].strip_suffix(".git").unwrap_or(parts[1]);
            let target_branch = branch
                .map(str::trim)
                .filter(|b| !b.is_empty())
                .unwrap_or("main");
            let archive_url = format!(
                "https://github.com/{}/{}/archive/refs/heads/{}.zip",
                parts[0], repo, target_branch
            );
            return Ok((archive_url, format!("{}.zip", sanitize_filename(repo))));
        }
    }

    let inferred = trimmed
        .rsplit('/')
        .next()
        .map(sanitize_filename)
        .unwrap_or_else(|| "download".to_string());
    Ok((trimmed.to_string(), inferred))
}

fn ensure_workspace_dir(state: &SessionManager) -> Result<PathBuf, String> {
    let session_dir = state
        .session_dir
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "Session is not active".to_string())?;
    let ws = session_dir.join("workspace");
    fs::create_dir_all(&ws).map_err(|e| format!("Failed to create workspace dir: {}", e))?;
    Ok(ws)
}

fn curl_bin() -> &'static str {
    if cfg!(target_os = "windows") {
        "curl.exe"
    } else {
        "curl"
    }
}

pub fn fetch_catalog_json(url: Option<&str>) -> Catalog {
    if let Some(u) = url.map(str::trim).filter(|s| s.starts_with("https://")) {
        if let Ok(output) = Command::new(curl_bin())
            .args(["-fsSL", "--max-time", "8", u])
            .output()
        {
            if output.status.success() {
                if let Ok(parsed) = serde_json::from_slice::<Catalog>(&output.stdout) {
                    return parsed;
                }
            }
        }
    }
    builtin_catalog()
}

pub fn download_to_workspace(
    state: &SessionManager,
    url: &str,
    name_hint: Option<&str>,
    branch: Option<&str>,
    extract: bool,
) -> Result<String, String> {
    let ws = ensure_workspace_dir(state)?;
    let (resolved_url, default_name) = resolve_download_url(url, branch)?;

    let file_name = name_hint
        .map(sanitize_filename)
        .filter(|n| !n.is_empty())
        .map(|n| {
            if resolved_url.ends_with(".zip") && !n.ends_with(".zip") {
                format!("{}.zip", n)
            } else {
                n
            }
        })
        .unwrap_or(default_name);

    let dest_file = ws.join(&file_name);

    let status = Command::new(curl_bin())
        .args([
            "-fsSL",
            "--max-time",
            "180",
            "-o",
            &dest_file.to_string_lossy(),
            &resolved_url,
        ])
        .status()
        .map_err(|e| format!("Failed to run curl: {}", e))?;

    if !status.success() {
        let _ = fs::remove_file(&dest_file);
        return Err(format!("Download failed from {}", resolved_url));
    }

    if extract && dest_file.extension().and_then(|e| e.to_str()) == Some("zip") {
        let stem = dest_file
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("extracted");
        let extract_dir = ws.join(stem);
        let _ = fs::create_dir_all(&extract_dir);
        if extract_zip(&dest_file, &extract_dir).is_ok() {
            let _ = fs::remove_file(&dest_file);
            return Ok(format!("Downloaded & extracted to workspace/{}", stem));
        }
    }

    Ok(format!("Downloaded to workspace/{}", file_name))
}

fn extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let zip_str = zip_path.to_string_lossy().replace('\'', "''");
        let dest_str = dest_dir.to_string_lossy().replace('\'', "''");
        let script = format!(
            "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
            zip_str, dest_str
        );
        let status = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("PowerShell Expand-Archive failed".to_string())
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let status = Command::new("unzip")
            .args([
                "-o",
                "-q",
                &zip_path.to_string_lossy(),
                "-d",
                &dest_dir.to_string_lossy(),
            ])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("unzip failed".to_string())
        }
    }
}

pub fn list_workspace_items(state: &SessionManager) -> Result<Vec<WorkspaceFileItem>, String> {
    let ws = ensure_workspace_dir(state)?;
    let mut items = Vec::new();
    let entries = fs::read_dir(&ws).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let path = entry.path();
        let meta = entry.metadata().ok();
        let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
        let size_bytes = if is_dir {
            0
        } else {
            meta.as_ref().map(|m| m.len()).unwrap_or(0)
        };
        let name = entry.file_name().to_string_lossy().to_string();
        items.push(WorkspaceFileItem {
            name,
            is_dir,
            size_bytes,
            path: path.to_string_lossy().to_string(),
        });
    }
    items.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.cmp(&b.name)));
    Ok(items)
}

pub fn open_workspace_dir(state: &SessionManager) -> Result<(), String> {
    let ws = ensure_workspace_dir(state)?;
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&ws)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&ws)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&ws)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
