use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use sysinfo::{ProcessesToUpdate, System};
use tauri::WebviewWindow;

/// Height of the persistent WorkshopPortal top bar in logical pixels.
pub const TOP_BAR_LOGICAL_HEIGHT: i32 = 48;

/// Starts a background synchronization loop that frames/docks the spawned Antigravity window
/// inside the WorkshopPortal shell below the persistent top bar.
pub fn start_window_docking(
    host_window: WebviewWindow,
    root_pid: u32,
    stop_flag: Arc<AtomicBool>,
) {
    thread::spawn(move || {
        #[cfg(target_os = "windows")]
        windows_impl::dock_loop(host_window, root_pid, stop_flag);

        #[cfg(not(target_os = "windows"))]
        unix_impl::dock_loop(host_window, root_pid, stop_flag);
    });
}

fn collect_tree_pids(root_pid: u32) -> HashSet<u32> {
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
        EnumWindows, GetClientRect, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId,
        IsWindowVisible, MoveWindow, SetParent, SetWindowLongW, ShowWindow, GWL_STYLE, SW_RESTORE,
        WS_CAPTION, WS_CHILD, WS_POPUP, WS_THICKFRAME,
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

    pub fn dock_loop(host_window: WebviewWindow, root_pid: u32, stop_flag: Arc<AtomicBool>) {
        let host_hwnd = match host_window.hwnd() {
            Ok(h) => h.0 as HWND,
            Err(_) => return,
        };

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

        unsafe {
            ShowWindow(child_hwnd, SW_RESTORE);
            let style = GetWindowLongW(child_hwnd, GWL_STYLE);
            let new_style =
                (style & !(WS_CAPTION as i32) & !(WS_THICKFRAME as i32) & !(WS_POPUP as i32))
                    | (WS_CHILD as i32);
            SetWindowLongW(child_hwnd, GWL_STYLE, new_style);
            SetParent(child_hwnd, host_hwnd);
        }

        let mut last_rect = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };

        while !stop_flag.load(Ordering::SeqCst) {
            unsafe {
                let mut rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if GetClientRect(host_hwnd, &mut rect) != 0
                    && (rect.right != last_rect.right || rect.bottom != last_rect.bottom)
                {
                    let scale = host_window.scale_factor().unwrap_or(1.0);
                    let bar_px = (TOP_BAR_LOGICAL_HEIGHT as f64 * scale).round() as i32;
                    let width = (rect.right - rect.left).max(100);
                    let height = (rect.bottom - rect.top - bar_px).max(100);
                    MoveWindow(child_hwnd, 0, bar_px, width, height, 1);
                    last_rect = rect;
                }
            }
            thread::sleep(Duration::from_millis(120));
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod unix_impl {
    use super::*;
    use std::process::Command;

    pub fn dock_loop(host_window: WebviewWindow, root_pid: u32, stop_flag: Arc<AtomicBool>) {
        // On Linux (X11/Wayland), keep the WorkshopPortal top bar aligned above the workspace
        // and attempt wmctrl geometry sync when running under X11.
        let _ = host_window.set_always_on_top(false);
        while !stop_flag.load(Ordering::SeqCst) {
            if let (Ok(pos), Ok(size)) = (host_window.outer_position(), host_window.outer_size()) {
                let scale = host_window.scale_factor().unwrap_or(1.0);
                let bar_px = (TOP_BAR_LOGICAL_HEIGHT as f64 * scale).round() as i32;
                let x = pos.x;
                let y = pos.y + bar_px;
                let w = size.width as i32;
                let h = (size.height as i32 - bar_px).max(200);

                let pids = collect_tree_pids(root_pid);
                if let Ok(out) = Command::new("wmctrl").arg("-lp").output() {
                    let stdout = String::from_utf8_lossy(&out.stdout);
                    for line in stdout.lines() {
                        let mut parts = line.split_whitespace();
                        let wid = match parts.next() {
                            Some(w) => w,
                            None => continue,
                        };
                        let _desktop = parts.next();
                        let pid_str = match parts.next() {
                            Some(p) => p,
                            None => continue,
                        };
                        if let Ok(pid) = pid_str.parse::<u32>() {
                            if pids.contains(&pid) {
                                let _ = Command::new("wmctrl")
                                    .args([
                                        "-i",
                                        "-r",
                                        wid,
                                        "-e",
                                        &format!("0,{},{},{},{}", x, y, w, h),
                                    ])
                                    .output();
                            }
                        }
                    }
                }
            }
            thread::sleep(Duration::from_millis(500));
        }
    }
}
