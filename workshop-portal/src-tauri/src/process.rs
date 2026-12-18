use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use anyhow::{bail, Context, Result};
use sysinfo::{Pid, ProcessesToUpdate, System};

pub const EPHEMERAL_DIR_PREFIX: &str = "wp_ephemeral_session";

pub fn ephemeral_session_dir() -> PathBuf {
    std::env::temp_dir().join(format!("{}_{}", EPHEMERAL_DIR_PREFIX, std::process::id()))
}

/// Returns true if another `workshop-portal` process is currently running.
pub fn is_another_instance_running() -> bool {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let self_pid = Pid::from_u32(std::process::id());
    for (pid, proc_info) in sys.processes() {
        if *pid == self_pid {
            continue;
        }
        let name = proc_info.name().to_string_lossy().to_ascii_lowercase();
        if name.contains("workshop-portal") {
            return true;
        }
    }
    false
}

/// Creates the private ephemeral session directory (0o700 on Unix).
pub fn create_secure_session_dir(dir: &Path) -> Result<()> {
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder
        .create(dir)
        .with_context(|| format!("Failed to create ephemeral dir '{}'", dir.display()))
}

/// Recursively deletes a directory, retrying up to 15 times (200ms sleep) in case
/// a terminated child process is still releasing file handles.
pub fn cleanup_ephemeral_dir(dir: &Path) {
    if !dir.exists() {
        return;
    }

    for attempt in 0..15 {
        match fs::remove_dir_all(dir) {
            Ok(()) => return,
            Err(_) if attempt < 14 => {
                thread::sleep(Duration::from_millis(200));
            }
            Err(e) => {
                eprintln!(
                    "[WorkshopPortal] Warning: could not fully remove '{}': {}",
                    dir.display(),
                    e
                );
            }
        }
    }
}

/// Scans `std::env::temp_dir()` for any directory starting with `wp_ephemeral_session`
/// and deletes them (crash recovery).
pub fn cleanup_all_ephemeral_dirs() {
    let temp = std::env::temp_dir();
    let entries = match fs::read_dir(&temp) {
        Ok(e) => e,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.starts_with(EPHEMERAL_DIR_PREFIX) {
                    cleanup_ephemeral_dir(&path);
                }
            }
        }
    }
}

/// Finds the official Antigravity executable inside the extracted ephemeral directory.
/// Finds the official Antigravity executable inside the extracted ephemeral directory
/// (preferring any in-session updated binary in `localappdata/Programs` if present).
pub fn find_antigravity_executable(root: &Path) -> Result<PathBuf> {
    #[cfg(target_os = "windows")]
    let target_names = ["Antigravity.exe", "antigravity.exe"];
    #[cfg(not(target_os = "windows"))]
    let target_names = ["antigravity", "Antigravity"];

    let local_programs = root.join("localappdata").join("Programs");
    let search_roots = if local_programs.is_dir() {
        vec![local_programs, root.to_path_buf()]
    } else {
        vec![root.to_path_buf()]
    };

    for search_root in search_roots {
        // Breadth-first search up to depth 3 so both flat and nested archives work.
        let mut queue = vec![(search_root, 0usize)];
        while let Some((dir, depth)) = queue.pop() {
            if depth > 3 {
                continue;
            }
            let entries = match fs::read_dir(&dir) {
                Ok(e) => e,
                Err(_) => continue,
            };
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        if target_names.iter().any(|t| t.eq_ignore_ascii_case(name)) {
                            ensure_executable(&path)?;
                            return Ok(path);
                        }
                    }
                } else if path.is_dir() {
                    queue.push((path, depth + 1));
                }
            }
        }
    }

    bail!(
        "Could not locate Antigravity executable inside '{}'",
        root.display()
    )
}

fn ensure_executable(path: &Path) -> Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = fs::metadata(path)
            .with_context(|| format!("Failed to read permissions for '{}'", path.display()))?
            .permissions();
        let mode = perms.mode();
        if mode & 0o111 == 0 {
            perms.set_mode(mode | 0o755);
            fs::set_permissions(path, perms)
                .with_context(|| format!("Failed to chmod +x '{}'", path.display()))?;
        }
    }
    #[cfg(not(unix))]
    let _ = path;
    Ok(())
}

/// Spawns Antigravity with strict portable isolation flags and isolated user/config env vars
/// so zero credentials or files leak from or touch the host %USERPROFILE%, %APPDATA%, or ~/.config.
/// Auto-updates remain enabled inside the isolated sandbox `session_dir` (VM-like behavior).
pub fn spawn_isolated_antigravity(exe_path: &Path, session_dir: &Path) -> Result<Child> {
    let user_data_dir = session_dir.join("user_data");
    let extensions_dir = session_dir.join("extensions");
    let home_dir = session_dir.join("home");
    let appdata_dir = session_dir.join("appdata");
    let local_appdata_dir = session_dir.join("localappdata");
    let xdg_config_dir = session_dir.join("xdg_config");
    let xdg_data_dir = session_dir.join("xdg_data");
    let xdg_cache_dir = session_dir.join("xdg_cache");

    for dir in [
        &user_data_dir,
        &extensions_dir,
        &home_dir,
        &appdata_dir,
        &local_appdata_dir,
        &xdg_config_dir,
        &xdg_data_dir,
        &xdg_cache_dir,
    ] {
        fs::create_dir_all(dir)?;
    }

    let mut cmd = Command::new(exe_path);
    cmd.arg(format!("--user-data-dir={}", user_data_dir.display()))
        .arg(format!("--extensions-dir={}", extensions_dir.display()))
        .env("HOME", &home_dir)
        .env("USERPROFILE", &home_dir)
        .env("APPDATA", &appdata_dir)
        .env("LOCALAPPDATA", &local_appdata_dir)
        .env("XDG_CONFIG_HOME", &xdg_config_dir)
        .env("XDG_DATA_HOME", &xdg_data_dir)
        .env("XDG_STATE_HOME", &xdg_data_dir)
        .env("XDG_CACHE_HOME", &xdg_cache_dir);

    #[cfg(target_os = "linux")]
    cmd.arg("--no-sandbox");

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NEW_PROCESS_GROUP (0x00000200)
        cmd.creation_flags(0x00000200);
    }

    let child = cmd
        .spawn()
        .with_context(|| format!("Failed to spawn '{}'", exe_path.display()))?;
    Ok(child)
}

/// Terminates the root PID, all descendant processes, and any process whose executable
/// resides inside `session_dir` (catches re-parented helper processes).
pub fn kill_process_tree(root_pid: u32, session_dir: Option<&Path>) {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let root = Pid::from_u32(root_pid);
    let mut to_kill = vec![root];
    let mut idx = 0;

    while idx < to_kill.len() {
        let parent = to_kill[idx];
        idx += 1;
        for (pid, proc_info) in sys.processes() {
            if proc_info.parent() == Some(parent) && !to_kill.contains(pid) {
                to_kill.push(*pid);
            }
        }
    }

    if let Some(dir) = session_dir {
        for (pid, proc_info) in sys.processes() {
            if let Some(exe) = proc_info.exe() {
                if exe.starts_with(dir) && !to_kill.contains(pid) {
                    to_kill.push(*pid);
                }
            }
        }
    }

    // Kill children first (reverse order), then root.
    for pid in to_kill.into_iter().rev() {
        if let Some(proc_info) = sys.process(pid) {
            let _ = proc_info.kill();
        }
    }
}

/// Checks if `root_pid`, any descendant, or any process with `exe()` inside `session_dir`
/// is still running.
pub fn is_session_process_alive(root_pid: u32, session_dir: &Path) -> bool {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let root = Pid::from_u32(root_pid);
    if sys.process(root).is_some() {
        return true;
    }

    for proc_info in sys.processes().values() {
        if proc_info.parent() == Some(root) {
            return true;
        }
        if let Some(exe) = proc_info.exe() {
            if exe.starts_with(session_dir) {
                return true;
            }
        }
    }

    false
}

/// Finds a running Antigravity process whose executable resides inside `session_dir`
/// (used to re-attach docking after an in-sandbox "Restart to update").
pub fn find_session_antigravity_pid(session_dir: &Path) -> Option<u32> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    for (pid, proc_info) in sys.processes() {
        if let Some(exe) = proc_info.exe() {
            if exe.starts_with(session_dir) {
                if let Some(name) = exe.file_name().and_then(|n| n.to_str()) {
                    if name.to_ascii_lowercase().contains("antigravity") {
                        return Some(pid.as_u32());
                    }
                }
            }
        }
    }
    None
}

/// Global session state managed by Tauri with guaranteed Drop cleanup.
pub struct SessionManager {
    pub child_pid: Mutex<Option<u32>>,
    pub docked_hwnd: Mutex<Option<isize>>,
    pub session_dir: Mutex<Option<PathBuf>>,
    pub stop_dock_flag: Arc<AtomicBool>,
    pub cancel_extract_flag: Arc<AtomicBool>,
    pub active: AtomicBool,
}

impl SessionManager {
    pub fn new() -> Self {
        Self {
            child_pid: Mutex::new(None),
            docked_hwnd: Mutex::new(None),
            session_dir: Mutex::new(None),
            stop_dock_flag: Arc::new(AtomicBool::new(false)),
            cancel_extract_flag: Arc::new(AtomicBool::new(false)),
            active: AtomicBool::new(false),
        }
    }

    pub fn terminate_and_wipe(&self) {
        self.cancel_extract_flag.store(true, Ordering::SeqCst);
        self.stop_dock_flag.store(true, Ordering::SeqCst);
        self.active.store(false, Ordering::SeqCst);

        let dir = self.session_dir.lock().ok().and_then(|mut g| g.take());

        if let Ok(mut guard) = self.docked_hwnd.lock() {
            *guard = None;
        }

        if let Ok(mut guard) = self.child_pid.lock() {
            if let Some(pid) = guard.take() {
                kill_process_tree(pid, dir.as_deref());
            }
        }

        if let Some(dir) = dir {
            cleanup_ephemeral_dir(&dir);
        }
    }
}

impl Drop for SessionManager {
    fn drop(&mut self) {
        self.terminate_and_wipe();
    }
}
