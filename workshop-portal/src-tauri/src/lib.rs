mod catalog;
mod crypto;
mod job;
mod process;
mod window_dock;

use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

use process::{
    cleanup_all_ephemeral_dirs, cleanup_ephemeral_dir, create_secure_session_dir,
    ephemeral_session_dir, find_antigravity_executable, is_another_instance_running,
    is_session_process_alive, spawn_isolated_antigravity, SessionManager,
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DecryptionProgressEvent {
    percent: u8,
    stage: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SessionEndedEvent {
    reason: String,
}

#[tauri::command]
fn get_session_status(state: State<SessionManager>) -> bool {
    state.active.load(Ordering::SeqCst)
}

#[tauri::command]
async fn unlock_workspace(
    app: AppHandle,
    state: State<'_, SessionManager>,
    decryption_key: String,
) -> Result<(), String> {
    if state.active.load(Ordering::SeqCst) {
        return Ok(());
    }

    let key_bytes = crypto::parse_decryption_key(&decryption_key).map_err(|e| e.to_string())?;
    let resource_dir = app.path().resource_dir().ok();
    let pak_path = crypto::resolve_runtime_pak(resource_dir.as_deref()).ok();
    let session_dir = ephemeral_session_dir();

    // Ensure clean slate before extraction
    state.cancel_extract_flag.store(false, Ordering::SeqCst);
    cleanup_ephemeral_dir(&session_dir);
    create_secure_session_dir(&session_dir).map_err(|e| e.to_string())?;

    if let Ok(mut guard) = state.session_dir.lock() {
        *guard = Some(session_dir.clone());
    }

    let app_handle = app.clone();
    let cancel_flag = state.cancel_extract_flag.clone();
    let session_dir_for_extract = session_dir.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crypto::decrypt_and_extract_auto(
            pak_path.as_deref(),
            &key_bytes,
            &session_dir_for_extract,
            &cancel_flag,
            |pct, stage| {
                let _ = app_handle.emit(
                    "decryption-progress",
                    DecryptionProgressEvent {
                        percent: pct,
                        stage: stage.to_string(),
                    },
                );
            },
        )
    })
    .await
    .map_err(|e| format!("Decryption worker panicked: {}", e))?
    .map_err(|e| {
        cleanup_ephemeral_dir(&session_dir);
        if let Ok(mut guard) = state.session_dir.lock() {
            *guard = None;
        }
        e.to_string()
    })?;

    let _exe_path = find_antigravity_executable(&session_dir).map_err(|e| {
        cleanup_ephemeral_dir(&session_dir);
        if let Ok(mut guard) = state.session_dir.lock() {
            *guard = None;
        }
        e.to_string()
    })?;

    state.stop_dock_flag.store(false, Ordering::SeqCst);
    state.active.store(true, Ordering::SeqCst);

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.maximize();
    }

    Ok(())
}

#[tauri::command]
fn launch_antigravity(app: AppHandle, state: State<'_, SessionManager>) -> Result<(), String> {
    if !state.active.load(Ordering::SeqCst) {
        return Err("Workspace is locked".to_string());
    }

    let session_dir = state
        .session_dir
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "Ephemeral session directory not initialized".to_string())?;

    if let Ok(Some(existing_pid)) = state.child_pid.lock().map(|g| *g) {
        if is_session_process_alive(existing_pid, &session_dir) {
            if window_dock::restore_docked_window(&app, &state) {
                return Ok(());
            }
            // Process is alive without a docked window -> re-attach docking
            if let Some(window) = app.get_webview_window("main") {
                state.stop_dock_flag.store(false, Ordering::SeqCst);
                window_dock::start_window_docking(
                    app.clone(),
                    window,
                    existing_pid,
                    state.stop_dock_flag.clone(),
                );
            }
            return Ok(());
        }
    }

    let exe_path = find_antigravity_executable(&session_dir).map_err(|e| e.to_string())?;
    let mut child = spawn_isolated_antigravity(&exe_path, &session_dir).map_err(|e| e.to_string())?;

    let pid = child.id();
    state.assign_pid_to_job(pid);
    state.stop_dock_flag.store(false, Ordering::SeqCst);
    if let Ok(mut guard) = state.child_pid.lock() {
        *guard = Some(pid);
    }

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.maximize();
        window_dock::start_window_docking(
            app.clone(),
            window,
            pid,
            state.stop_dock_flag.clone(),
        );
    }

    // Monitor Antigravity; if the user closes it while unlocked, wait briefly for any
    // in-sandbox "Restart to update" relaunch before returning to the desktop view.
    let app_for_wait = app.clone();
    let session_dir_for_wait = session_dir.clone();
    thread::spawn(move || {
        let mut current_pid = pid;
        loop {
            let _ = child.try_wait();
            if !is_session_process_alive(current_pid, &session_dir_for_wait) {
                // Grace period for updater relaunch inside session_dir
                let mut relaunched_pid = None;
                for _ in 0..8 {
                    thread::sleep(Duration::from_millis(500));
                    let mgr = app_for_wait.state::<SessionManager>();
                    if !mgr.active.load(Ordering::SeqCst) {
                        return;
                    }
                    if let Some(new_pid) = process::find_session_antigravity_pid(&session_dir_for_wait) {
                        relaunched_pid = Some(new_pid);
                        break;
                    }
                }
                if let Some(new_pid) = relaunched_pid {
                    current_pid = new_pid;
                    let mgr = app_for_wait.state::<SessionManager>();
                    mgr.stop_dock_flag.store(true, Ordering::SeqCst);
                    thread::sleep(Duration::from_millis(100));
                    mgr.stop_dock_flag.store(false, Ordering::SeqCst);
                    if let Ok(mut guard) = mgr.child_pid.lock() {
                        *guard = Some(new_pid);
                    }
                    if let Some(window) = app_for_wait.get_webview_window("main") {
                        window_dock::start_window_docking(
                            app_for_wait.clone(),
                            window,
                            new_pid,
                            mgr.stop_dock_flag.clone(),
                        );
                    }
                    continue;
                }
                break;
            }
            let mgr = app_for_wait.state::<SessionManager>();
            if !mgr.active.load(Ordering::SeqCst) {
                return;
            }
            thread::sleep(Duration::from_millis(1000));
        }
        let mgr = app_for_wait.state::<SessionManager>();
        if mgr.active.load(Ordering::SeqCst) {
            mgr.stop_dock_flag.store(true, Ordering::SeqCst);
            if let Ok(mut guard) = mgr.docked_hwnd.lock() {
                *guard = None;
            }
            if let Ok(mut guard) = mgr.child_pid.lock() {
                *guard = None;
            }
            let _ = app_for_wait.emit("antigravity-exited", ());
        }
    });

    Ok(())
}

#[tauri::command]
fn toggle_antigravity(app: AppHandle, state: State<'_, SessionManager>) -> Result<String, String> {
    if !state.active.load(Ordering::SeqCst) {
        return Err("Workspace is locked".to_string());
    }
    let result = window_dock::toggle_docked_window(&app, &state);
    Ok(result.to_string())
}

#[tauri::command]
fn get_platform_id() -> String {
    catalog::current_platform_id()
}

#[tauri::command]
async fn fetch_lab_catalog(url: Option<String>) -> Result<catalog::Catalog, String> {
    tauri::async_runtime::spawn_blocking(move || catalog::fetch_catalog_json(url.as_deref()))
        .await
        .map_err(|e| format!("Catalog fetch panicked: {}", e))
}

#[tauri::command]
async fn download_github_to_workspace(
    state: State<'_, SessionManager>,
    url: String,
    name: Option<String>,
    branch: Option<String>,
    extract: bool,
) -> Result<String, String> {
    let session_dir = state
        .session_dir
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "Session is not active".to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let mgr = SessionManager::new();
        if let Ok(mut g) = mgr.session_dir.lock() {
            *g = Some(session_dir);
        }
        // Prevent Drop from wiping the live session_dir when this temp wrapper exits
        let result = catalog::download_to_workspace(&mgr, &url, name.as_deref(), branch.as_deref(), extract);
        if let Ok(mut g) = mgr.session_dir.lock() {
            *g = None;
        }
        result
    })
    .await
    .map_err(|e| format!("Download worker panicked: {}", e))?
}

#[tauri::command]
fn list_workspace_files(state: State<'_, SessionManager>) -> Result<Vec<catalog::WorkspaceFileItem>, String> {
    catalog::list_workspace_items(&state)
}

#[tauri::command]
fn open_workspace_folder(state: State<'_, SessionManager>) -> Result<(), String> {
    catalog::open_workspace_dir(&state)
}

#[tauri::command]
fn launch_scoped_terminal(state: State<SessionManager>) -> Result<u32, String> {
    if !state.active.load(Ordering::SeqCst) {
        return Err("Workspace is locked".to_string());
    }
    let session_dir = state
        .session_dir
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "Ephemeral session directory not initialized".to_string())?;
    let pid = process::spawn_scoped_terminal(&session_dir).map_err(|e| e.to_string())?;
    state.track_extra_pid(pid);
    Ok(pid)
}

#[tauri::command]
fn launch_isolated_browser(
    state: State<SessionManager>,
    url: Option<String>,
) -> Result<u32, String> {
    if !state.active.load(Ordering::SeqCst) {
        return Err("Workspace is locked".to_string());
    }
    let session_dir = state
        .session_dir
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "Ephemeral session directory not initialized".to_string())?;
    let pid = process::spawn_isolated_browser(&session_dir, url.as_deref())
        .map_err(|e| e.to_string())?;
    state.track_extra_pid(pid);
    Ok(pid)
}

#[tauri::command]
fn lock_and_wipe(
    app: AppHandle,
    state: State<SessionManager>,
    reason: Option<String>,
) -> Result<(), String> {
    state.cancel_extract_flag.store(true, Ordering::SeqCst);
    state.terminate_and_wipe();
    let _ = app.emit(
        "session-ended",
        SessionEndedEvent {
            reason: reason.unwrap_or_else(|| "Session Locked by Instructor".to_string()),
        },
    );
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(SessionManager::new())
        .setup(|_app| {
            // Startup Hygiene: wipe any leftover ephemeral directories from a previous crash/power-loss,
            // only if no other WorkshopPortal instance is running.
            if !is_another_instance_running() {
                cleanup_all_ephemeral_dirs();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                let state = window.state::<SessionManager>();
                state.cancel_extract_flag.store(true, Ordering::SeqCst);
                state.terminate_and_wipe();
                // Brief pause to let OS release handles before process exit
                thread::sleep(Duration::from_millis(80));
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_session_status,
            unlock_workspace,
            launch_antigravity,
            toggle_antigravity,
            launch_scoped_terminal,
            launch_isolated_browser,
            get_platform_id,
            fetch_lab_catalog,
            download_github_to_workspace,
            list_workspace_files,
            open_workspace_folder,
            lock_and_wipe
        ])
        .run(tauri::generate_context!())
        .expect("error while running WorkshopPortal");
}
