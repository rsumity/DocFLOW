mod commands;
mod db;
mod export;
mod file_manager;

use std::fs;
use tauri::Manager;
use tauri::Emitter;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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

            // Check if app was launched with a .docflowlink file argument
            let args: Vec<String> = std::env::args().collect();
            if args.len() > 1 {
                let file_arg = &args[1];
                if file_arg.ends_with(".docflowlink") {
                    if let Ok(content) = fs::read_to_string(file_arg) {
                        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                            if let Some(ws_id) = json.get("workspace_id").and_then(|v| v.as_str()) {
                                let ws_id = ws_id.to_string();
                                let handle = app.handle().clone();
                                // Emit event to frontend after a short delay (so UI is ready)
                                std::thread::spawn(move || {
                                    std::thread::sleep(std::time::Duration::from_millis(500));
                                    let _ = handle.emit("open-workspace", ws_id);
                                });
                            }
                        }
                    }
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
