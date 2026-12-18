use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::process::SessionManager;

/// Height of the persistent Windows 11-style bottom taskbar in logical pixels.
pub const TASKBAR_LOGICAL_HEIGHT: i32 = 48;

/// Tracks the spawned Antigravity window as a normal top-level window (no `SetParent`/`WS_CHILD`,
/// which breaks Electron/Chromium minimize, maximize, resize, and GPU rendering).
/// Positions it cleanly above the bottom taskbar and emits `antigravity-window-state`
/// (`"visible"`, `"minimized"`, `"closed"`) so the taskbar & desktop stay in sync.
pub fn start_window_docking(
    app: AppHandle,
    host_window: WebviewWindow,
    root_pid: u32,
    stop_flag: Arc<AtomicBool>,
) {
    thread::spawn(move || {
        #[cfg(target_os = "windows")]
        windows_impl::dock_loop(app, host_window, root_pid, stop_flag);

        #[cfg(not(target_os = "windows"))]
        unix_impl::dock_loop(app, host_window, root_pid, stop_flag);
    });
}

/// Restores a minimized Antigravity window back above the taskbar.
pub fn restore_docked_window(app: &AppHandle, state: &SessionManager) -> bool {
    #[cfg(target_os = "windows")]
    {
        return windows_impl::restore_window(app, state);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, state);
        false
    }
}

/// Toggles the Antigravity window between visible and minimized, just like a Windows taskbar button.
/// Returns `"visible"`, `"minimized"`, or `"none"` if no window exists.
pub fn toggle_docked_window(app: &AppHandle, state: &SessionManager) -> &'static str {
    #[cfg(target_os = "windows")]
    {
        return windows_impl::toggle_window(app, state);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, state);
        "none"
    }
}

fn collect_tree_pids(root_pid: u32) -> HashSet<u32> {
    use sysinfo::{ProcessesToUpdate, System};
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let mut pids = HashSet::new();
    pids.insert(root_pid);

    let mut added = true;
    while added {
        added = false;
        for (pid, info) in sys.processes() {
            if let Some(parent) = info.parent() {
                if pids.contains(&parent.as_u32()) && pids.insert(pid.as_u32()) {
                    added = true;
                }
            }
        }
    }
    pids
}

#[cfg(target_os = "windows")]
mod windows_impl {
    use super::*;
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsIconic,
        IsWindow, IsWindowVisible, SetForegroundWindow, SetWindowPos, ShowWindow,
        SystemParametersInfoW, HWND_TOP, SPI_GETWORKAREA, SWP_NOACTIVATE, SWP_NOZORDER,
        SWP_SHOWWINDOW, SW_MINIMIZE, SW_RESTORE,
    };

    struct FindTargetData {
        pids: HashSet<u32>,
        found: HWND,
    }

    unsafe extern "system" fn enum_windows_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let data = &mut *(lparam as *mut FindTargetData);
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if data.pids.contains(&pid) {
            let mut r = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            if GetWindowRect(hwnd, &mut r) == 0 {
                return 1;
            }
            if (r.right - r.left) < 300 || (r.bottom - r.top) < 200 {
                return 1;
            }
            data.found = hwnd;
            return 0;
        }
        1
    }

    /// Places `child_hwnd` neatly across the desktop work area ABOVE the bottom taskbar.
    unsafe fn fit_above_taskbar(host_window: &WebviewWindow, child_hwnd: HWND) {
        let mut work = RECT {
            left: 0,
            top: 0,
            right: 1280,
            bottom: 720,
        };
        let _ = SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut work as *mut _ as *mut _, 0);

        let scale = host_window.scale_factor().unwrap_or(1.0);
        let taskbar_px = (TASKBAR_LOGICAL_HEIGHT as f64 * scale).round() as i32;
        let width = (work.right - work.left).max(400);
        let height = (work.bottom - work.top - taskbar_px).max(300);

        SetWindowPos(
            child_hwnd,
            HWND_TOP,
            work.left,
            work.top,
            width,
            height,
            SWP_SHOWWINDOW | SWP_NOACTIVATE,
        );
    }

    pub fn restore_window(app: &AppHandle, state: &SessionManager) -> bool {
        let hwnd_raw = match state.docked_hwnd.lock().ok().and_then(|g| *g) {
            Some(h) => h,
            None => return false,
        };
        let child_hwnd = hwnd_raw as HWND;
        unsafe {
            if IsWindow(child_hwnd) == 0 {
                if let Ok(mut g) = state.docked_hwnd.lock() {
                    *g = None;
                }
                return false;
            }
            ShowWindow(child_hwnd, SW_RESTORE);
            if let Some(host_window) = app.get_webview_window("main") {
                fit_above_taskbar(&host_window, child_hwnd);
            }
            SetForegroundWindow(child_hwnd);
        }
        let _ = app.emit("antigravity-window-state", "visible");
        true
    }

    pub fn toggle_window(app: &AppHandle, state: &SessionManager) -> &'static str {
        let hwnd_raw = match state.docked_hwnd.lock().ok().and_then(|g| *g) {
            Some(h) => h,
            None => return "none",
        };
        let child_hwnd = hwnd_raw as HWND;
        unsafe {
            if IsWindow(child_hwnd) == 0 {
                if let Ok(mut g) = state.docked_hwnd.lock() {
                    *g = None;
                }
                return "none";
            }

            let is_iconic = IsIconic(child_hwnd) != 0;
            let fg = GetForegroundWindow();
            if is_iconic || fg != child_hwnd {
                ShowWindow(child_hwnd, SW_RESTORE);
                if let Some(host_window) = app.get_webview_window("main") {
                    fit_above_taskbar(&host_window, child_hwnd);
                }
                SetForegroundWindow(child_hwnd);
                let _ = app.emit("antigravity-window-state", "visible");
                "visible"
            } else {
                ShowWindow(child_hwnd, SW_MINIMIZE);
                let _ = app.emit("antigravity-window-state", "minimized");
                "minimized"
            }
        }
    }

    pub fn dock_loop(
        app: AppHandle,
        host_window: WebviewWindow,
        root_pid: u32,
        stop_flag: Arc<AtomicBool>,
    ) {
        // Wait up to 20 seconds for Antigravity's main window to appear.
        let mut child_hwnd: HWND = std::ptr::null_mut();
        for _ in 0..80 {
            if stop_flag.load(Ordering::SeqCst) {
                return;
            }
            let pids = collect_tree_pids(root_pid);
            let mut data = FindTargetData {
                pids,
                found: std::ptr::null_mut(),
            };
            unsafe {
                EnumWindows(Some(enum_windows_cb), &mut data as *mut _ as LPARAM);
            }
            if !data.found.is_null() {
                child_hwnd = data.found;
                break;
            }
            thread::sleep(Duration::from_millis(250));
        }

        if child_hwnd.is_null() || stop_flag.load(Ordering::SeqCst) {
            return;
        }

        // Initial clean placement above the bottom taskbar (NO SetParent / NO WS_CHILD)
        unsafe {
            ShowWindow(child_hwnd, SW_RESTORE);
            fit_above_taskbar(&host_window, child_hwnd);
            SetForegroundWindow(child_hwnd);
        }

        if let Ok(mut guard) = app.state::<SessionManager>().docked_hwnd.lock() {
            *guard = Some(child_hwnd as isize);
        }
        let _ = app.emit("antigravity-window-state", "visible");

        let mut last_minimized = false;

        while !stop_flag.load(Ordering::SeqCst) {
            unsafe {
                if IsWindow(child_hwnd) == 0 {
                    if let Ok(mut guard) = app.state::<SessionManager>().docked_hwnd.lock() {
                        *guard = None;
                    }
                    let _ = app.emit("antigravity-window-state", "closed");
                    return;
                }

                let is_iconic = IsIconic(child_hwnd) != 0;
                if is_iconic && !last_minimized {
                    last_minimized = true;
                    let _ = app.emit("antigravity-window-state", "minimized");
                } else if !is_iconic && last_minimized {
                    last_minimized = false;
                    // Keep the restored window clear of the bottom taskbar
                    let mut work = RECT {
                        left: 0,
                        top: 0,
                        right: 1280,
                        bottom: 720,
                    };
                    let _ =
                        SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut work as *mut _ as *mut _, 0);
                    let scale = host_window.scale_factor().unwrap_or(1.0);
                    let taskbar_px = (TASKBAR_LOGICAL_HEIGHT as f64 * scale).round() as i32;
                    let max_h = (work.bottom - work.top - taskbar_px).max(300);
                    let mut wr = RECT {
                        left: 0,
                        top: 0,
                        right: 0,
                        bottom: 0,
                    };
                    if GetWindowRect(child_hwnd, &mut wr) != 0 && (wr.bottom - work.top) > max_h {
                        SetWindowPos(
                            child_hwnd,
                            HWND_TOP,
                            wr.left,
                            wr.top,
                            (wr.right - wr.left).max(400),
                            max_h,
                            SWP_NOZORDER | SWP_NOACTIVATE,
                        );
                    }
                    let _ = app.emit("antigravity-window-state", "visible");
                }
            }
            thread::sleep(Duration::from_millis(150));
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod unix_impl {
    use super::*;
    use std::process::Command;

    pub fn dock_loop(
        _app: AppHandle,
        host_window: WebviewWindow,
        root_pid: u32,
        stop_flag: Arc<AtomicBool>,
    ) {
        let _ = host_window.set_always_on_top(false);
        while !stop_flag.load(Ordering::SeqCst) {
            if let (Ok(pos), Ok(size)) = (host_window.outer_position(), host_window.outer_size()) {
                let scale = host_window.scale_factor().unwrap_or(1.0);
                let taskbar_px = (TASKBAR_LOGICAL_HEIGHT as f64 * scale).round() as i32;
                let x = pos.x;
                let y = pos.y;
                let w = size.width as i32;
                let h = (size.height as i32 - taskbar_px).max(200);

                let pids = collect_tree_pids(root_pid);
                if let Ok(output) = Command::new("wmctrl").arg("-lp").output() {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    for line in stdout.lines() {
                        let cols: Vec<&str> = line.split_whitespace().collect();
                        if cols.len() >= 3 {
                            if let Ok(pid) = cols[2].parse::<u32>() {
                                if pids.contains(&pid) {
                                    let wid = cols[0];
                                    let _ = Command::new("wmctrl")
                                        .args([
                                            "-i",
                                            "-r",
                                            wid,
                                            "-e",
                                            &format!("0,{},{},{},{}", x, y, w, h),
                                        ])
                                        .output();
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            thread::sleep(Duration::from_millis(500));
        }
    }
}
