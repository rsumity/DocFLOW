mod commands;
mod db;
mod export;
mod file_manager;

use std::fs;
use std::path::Path;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

/// Read workspace_id from a .docflowlink JSON file path
fn extract_workspace_id(path: &Path) -> Option<String> {
    let ext = path.extension()?.to_str()?.to_lowercase();
    if ext != "docflowlink" {
        return None;
    }
    let content = fs::read_to_string(path).ok()?;
    let json: serde_json::Value = serde_json::from_str(&content).ok()?;
    json.get("workspace_id")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
}

/// Store workspace_id for cold-launch pickup AND emit/focus immediately for warm launches
fn queue_and_emit_workspace(app: &tauri::AppHandle, ws_id: String) {
    if let Some(pending) = app.try_state::<commands::PendingWorkspace>() {
        if let Ok(mut guard) = pending.0.lock() {
            *guard = Some(ws_id.clone());
        }
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    let _ = app.emit("open-workspace", ws_id);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // Get the app data directory for storing the database
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to get app data directory");

            // Create the directory if it doesn't exist
            fs::create_dir_all(&app_data_dir)
                .expect("Failed to create app data directory");

            let db_path = app_data_dir.join("docflow.db");
            let db_path_str = db_path
                .to_str()
                .expect("Invalid database path");

            let database = db::init_db(db_path_str)
                .expect("Failed to initialize database");

            app.manage(database);
            app.manage(commands::PendingWorkspace(Mutex::new(None)));

            // Handle CLI launch with a .docflowlink file (non-macOS / terminal open)
            for arg in std::env::args().skip(1) {
                if let Some(ws_id) = extract_workspace_id(Path::new(&arg)) {
                    queue_and_emit_workspace(app.handle(), ws_id);
                    break;
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::create_workspace,
            commands::list_workspaces,
            commands::delete_workspace,
            commands::rename_workspace,
            commands::add_files,
            commands::remove_file,
            commands::reorder_files,
            commands::get_file_data,
            commands::update_widget_position,
            commands::export_workspace,
            commands::import_workspace,
            commands::set_widget_size,
            commands::toggle_pin,
            commands::toggle_favorite,
            commands::toggle_archive,
            commands::create_workspace_shortcut,
            commands::read_workspace_shortcut,
            commands::prepare_drag_shortcut,
            commands::check_duplicate_files,
            commands::take_pending_workspace,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = event {
            for url in urls {
                if let Ok(path) = url.to_file_path() {
                    if let Some(ws_id) = extract_workspace_id(&path) {
                        queue_and_emit_workspace(app_handle, ws_id);
                        break;
                    }
                }
            }
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}
