use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use anyhow::{bail, Context, Result};
use sysinfo::{Pid, ProcessesToUpdate, System};

use crate::job::SessionJob;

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
        // Breadth-first search up to depth 5 so both flat and nested archives work.
        let mut queue = vec![(search_root, 0usize)];
        while let Some((dir, depth)) = queue.pop() {
            if depth > 5 {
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

    #[cfg(not(target_os = "windows"))]
    if root.join("Antigravity.exe").is_file() || root.join("antigravity.exe").is_file() {
        bail!(
            "OS mismatch: this runtime.pak contains Windows Antigravity.exe, not the Linux binary. Bundle a Linux runtime-linux.pak for .deb/.AppImage."
        );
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

/// Spawns a scoped Terminal window rooted at `{session_dir}/workspace` with isolated
/// `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `XDG_*`, `TEMP`, and `TMP` env vars.
pub fn spawn_scoped_terminal(session_dir: &Path) -> Result<u32> {
    let workspace_dir = session_dir.join("workspace");
    let home_dir = session_dir.join("home");
    let appdata_dir = session_dir.join("appdata");
    let local_appdata_dir = session_dir.join("localappdata");
    let tmp_dir = session_dir.join("tmp");
    let xdg_config_dir = session_dir.join("xdg_config");
    let xdg_data_dir = session_dir.join("xdg_data");
    let xdg_cache_dir = session_dir.join("xdg_cache");

    for dir in [
        &workspace_dir,
        &home_dir,
        &appdata_dir,
        &local_appdata_dir,
        &tmp_dir,
        &xdg_config_dir,
        &xdg_data_dir,
        &xdg_cache_dir,
    ] {
        fs::create_dir_all(dir)?;
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("powershell.exe");
        cmd.arg("-NoExit")
            .arg("-NoLogo")
            .arg("-Command")
            .arg(
                "$Host.UI.RawUI.WindowTitle = 'WorkshopPortal Scoped Terminal'; \
                 Write-Host 'WorkshopPortal Isolated Terminal' -ForegroundColor Cyan; \
                 Write-Host ('Workspace: ' + (Get-Location).Path) -ForegroundColor DarkGray",
            )
            .current_dir(&workspace_dir)
            .env("HOME", &home_dir)
            .env("USERPROFILE", &home_dir)
            .env("APPDATA", &appdata_dir)
            .env("LOCALAPPDATA", &local_appdata_dir)
            .env("TEMP", &tmp_dir)
            .env("TMP", &tmp_dir)
            // CREATE_NEW_CONSOLE (0x00000010) | CREATE_NEW_PROCESS_GROUP (0x00000200)
            .creation_flags(0x00000010 | 0x00000200);

        let child = cmd.spawn().context("Failed to spawn scoped PowerShell terminal")?;
        return Ok(child.id());
    }

    #[cfg(not(target_os = "windows"))]
    {
        let candidates = [
            ("gnome-terminal", vec!["--", "bash"]),
            ("konsole", vec!["-e", "bash"]),
            ("xfce4-terminal", vec!["-e", "bash"]),
            ("x-terminal-emulator", vec!["-e", "bash"]),
            ("xterm", vec!["-e", "bash"]),
        ];

        for (bin, args) in candidates {
            let mut cmd = Command::new(bin);
            cmd.args(args)
                .current_dir(&workspace_dir)
                .env("HOME", &home_dir)
                .env("XDG_CONFIG_HOME", &xdg_config_dir)
                .env("XDG_DATA_HOME", &xdg_data_dir)
                .env("XDG_STATE_HOME", &xdg_data_dir)
                .env("XDG_CACHE_HOME", &xdg_cache_dir)
                .env("TMPDIR", &tmp_dir)
                .env("TEMP", &tmp_dir)
                .env("TMP", &tmp_dir);

            if let Ok(child) = cmd.spawn() {
                return Ok(child.id());
            }
        }
        bail!("No supported terminal emulator found on this Linux system")
    }
}

/// Locates an available Chromium-based browser on the host system (Edge, Chrome, Brave, Chromium)
/// and launches it with an ephemeral profile inside `{session_dir}/browser_data`.
pub fn spawn_isolated_browser(session_dir: &Path, start_url: Option<&str>) -> Result<u32> {
    let browser_data = session_dir.join("browser_data");
    let tmp_dir = session_dir.join("tmp");
    fs::create_dir_all(&browser_data)?;
    fs::create_dir_all(&tmp_dir)?;

    let url = start_url
        .map(str::trim)
        .filter(|u| u.starts_with("https://") || u.starts_with("http://"))
        .unwrap_or("https://github.com/ETC-MVGR");

    let exe = find_system_browser()?;
    let mut cmd = Command::new(&exe);
    cmd.arg(format!("--user-data-dir={}", browser_data.display()))
        .arg("--no-first-run")
        .arg("--no-default-browser-check")
        .arg("--disable-sync")
        .arg(url)
        .env("TEMP", &tmp_dir)
        .env("TMP", &tmp_dir);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x00000200);
    }

    let child = cmd
        .spawn()
        .with_context(|| format!("Failed to spawn browser '{}'", exe.display()))?;
    Ok(child.id())
}

fn find_system_browser() -> Result<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        let candidates = [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
        ];
        for c in candidates {
            let p = PathBuf::from(c);
            if p.is_file() {
                return Ok(p);
            }
        }
        bail!("Could not find Chrome, Edge, or Brave installed on this PC")
    }

    #[cfg(not(target_os = "windows"))]
    {
        let candidates = [
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/usr/bin/google-chrome",
            "/usr/bin/brave-browser",
        ];
        for c in candidates {
            let p = PathBuf::from(c);
            if p.is_file() {
                return Ok(p);
            }
        }
        bail!("Could not find Chromium, Chrome, or Brave installed on this system")
    }
}

/// Global session state managed by Tauri with guaranteed Drop & Win32 Job Object cleanup.
pub struct SessionManager {
    pub child_pid: Mutex<Option<u32>>,
    pub extra_pids: Mutex<Vec<u32>>,
    pub job: Mutex<Option<SessionJob>>,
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
            extra_pids: Mutex::new(Vec::new()),
            job: Mutex::new(SessionJob::new()),
            docked_hwnd: Mutex::new(None),
            session_dir: Mutex::new(None),
            stop_dock_flag: Arc::new(AtomicBool::new(false)),
            cancel_extract_flag: Arc::new(AtomicBool::new(false)),
            active: AtomicBool::new(false),
        }
    }

    pub fn assign_pid_to_job(&self, pid: u32) {
        if let Ok(mut guard) = self.job.lock() {
            if guard.is_none() {
                *guard = SessionJob::new();
            }
            if let Some(job) = guard.as_ref() {
                job.assign_pid(pid);
            }
        }
    }

    pub fn track_extra_pid(&self, pid: u32) {
        self.assign_pid_to_job(pid);
        if let Ok(mut guard) = self.extra_pids.lock() {
            if !guard.contains(&pid) {
                guard.push(pid);
            }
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

        // First terminate the entire Win32 Job Object instantaneously (covers all descendants)
        if let Ok(mut guard) = self.job.lock() {
            if let Some(job) = guard.take() {
                job.terminate_all();
                // Dropping `job` closes the OS handle cleanly
            }
        }

        // Fallback sweep for any process outside the job (Linux/macOS or non-job child)
        if let Ok(mut guard) = self.extra_pids.lock() {
            for pid in guard.drain(..) {
                kill_process_tree(pid, dir.as_deref());
            }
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
