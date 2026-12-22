use crate::db::{Database, Workspace, WorkspaceFile};
use crate::export;
use crate::file_manager;
use base64::Engine;
use tauri::State;

/// Custom error type for Tauri commands
#[derive(Debug)]
pub struct CommandError(String);

impl std::fmt::Display for CommandError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl From<rusqlite::Error> for CommandError {
    fn from(e: rusqlite::Error) -> Self {
        CommandError(format!("Database error: {}", e))
    }
}

impl From<std::io::Error> for CommandError {
    fn from(e: std::io::Error) -> Self {
        CommandError(format!("IO error: {}", e))
    }
}

impl From<String> for CommandError {
    fn from(e: String) -> Self {
        CommandError(e)
    }
}

// Implement serde::Serialize for CommandError so Tauri can return it
impl serde::Serialize for CommandError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.0)
    }
}

#[tauri::command]
pub fn create_workspace(
    db: State<'_, Database>,
    name: String,
    caption: String,
    color: String,
) -> Result<Workspace, CommandError> {
    let id = uuid::Uuid::new_v4().to_string();
    let color = if color.is_empty() {
        "#6366f1".to_string()
    } else {
        color
    };
    let workspace = crate::db::create_workspace(&db, &id, &name, &caption, &color)?;
    Ok(workspace)
}

#[tauri::command]
pub fn list_workspaces(db: State<'_, Database>) -> Result<Vec<Workspace>, CommandError> {
    let workspaces = crate::db::list_workspaces(&db)?;
    Ok(workspaces)
}

#[tauri::command]
pub fn delete_workspace(db: State<'_, Database>, id: String) -> Result<(), CommandError> {
    crate::db::delete_workspace(&db, &id)?;
    Ok(())
}

#[tauri::command]
pub fn rename_workspace(
    db: State<'_, Database>,
    id: String,
    name: String,
    caption: String,
    description: String,
) -> Result<(), CommandError> {
    crate::db::rename_workspace(&db, &id, &name, &caption, &description)?;
    Ok(())
}

#[tauri::command]
pub fn add_files(
    db: State<'_, Database>,
    workspace_id: String,
    file_paths: Vec<String>,
) -> Result<Vec<WorkspaceFile>, CommandError> {
    let mut results = Vec::new();

    for path in &file_paths {
        let filename = std::path::Path::new(path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("unknown")
            .to_string();

        let file_hash = file_manager::compute_file_hash(path)?;
        let file_type = file_manager::detect_file_type(&filename);
        let mime_type = file_manager::get_mime_type(&filename);
        let data = file_manager::read_file_bytes(path)?;
        let file_size = data.len() as i64;
        let file_id = uuid::Uuid::new_v4().to_string();

        let workspace_file = crate::db::add_file(
            &db,
            &file_id,
            &workspace_id,
            &file_hash,
            &filename,
            &file_type,
            path,
            file_size,
            &mime_type,
            &data,
        )?;

        results.push(workspace_file);
    }

    Ok(results)
}

#[tauri::command]
pub fn remove_file(
    db: State<'_, Database>,
    workspace_id: String,
    file_id: String,
) -> Result<(), CommandError> {
    crate::db::remove_file(&db, &workspace_id, &file_id)?;
    Ok(())
}

#[tauri::command]
pub fn reorder_files(
    db: State<'_, Database>,
    workspace_id: String,
    file_ids: Vec<String>,
) -> Result<(), CommandError> {
    crate::db::reorder_files(&db, &workspace_id, &file_ids)?;
    Ok(())
}

#[tauri::command]
pub fn get_file_data(
    db: State<'_, Database>,
    file_hash: String,
) -> Result<String, CommandError> {
    let (data, _mime) = crate::db::get_file_data(&db, &file_hash)?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(&data);
    Ok(encoded)
}

#[tauri::command]
pub fn update_widget_position(
    db: State<'_, Database>,
    id: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), CommandError> {
    crate::db::update_widget_position(&db, &id, x, y, width, height)?;
    Ok(())
}

/// Holds a workspace ID opened via Finder / CLI before the webview is ready
pub struct PendingWorkspace(pub std::sync::Mutex<Option<String>>);

#[tauri::command]
pub fn export_workspace(
    db: State<'_, Database>,
    workspace_id: String,
    output_path: String,
    format: Option<String>,
    include_metadata: Option<bool>,
) -> Result<String, CommandError> {
    let result = export::export_workspace(
        &db,
        &workspace_id,
        &output_path,
        format.as_deref(),
        include_metadata,
    )?;
    Ok(result)
}

#[tauri::command]
pub fn import_workspace(
    db: State<'_, Database>,
    file_path: String,
) -> Result<Workspace, CommandError> {
    let workspace = export::import_workspace(&db, &file_path)?;
    Ok(workspace)
}

#[tauri::command]
pub fn set_widget_size(
    db: State<'_, Database>,
    id: String,
    size: String,
) -> Result<(), CommandError> {
    crate::db::set_widget_size(&db, &id, &size)?;
    Ok(())
}

#[tauri::command]
pub fn toggle_pin(
    db: State<'_, Database>,
    id: String,
    pinned: bool,
) -> Result<(), CommandError> {
    crate::db::toggle_pin(&db, &id, pinned)?;
    Ok(())
}

#[tauri::command]
pub fn toggle_favorite(
    db: State<'_, Database>,
    id: String,
    favorited: bool,
) -> Result<(), CommandError> {
    crate::db::toggle_favorite(&db, &id, favorited)?;
    Ok(())
}

#[tauri::command]
pub fn toggle_archive(
    db: State<'_, Database>,
    id: String,
    archived: bool,
) -> Result<(), CommandError> {
    crate::db::toggle_archive(&db, &id, archived)?;
    Ok(())
}

#[tauri::command]
pub fn create_workspace_shortcut(
    db: State<'_, Database>,
    workspace_id: String,
    target_dir: String,
) -> Result<String, CommandError> {
    // Get workspace info
    let ws = crate::db::get_workspace(&db, &workspace_id)?;

    // Create the shortcut JSON content
    let shortcut = serde_json::json!({
        "docflow_link": true,
        "version": 1,
        "workspace_id": ws.id,
        "name": ws.name,
        "caption": ws.caption,
        "color": ws.color,
        "file_count": ws.files.len(),
    });

    // Write to .docflowlink file
    let filename = format!("{}.docflowlink", ws.name.replace('/', "-").replace('\\', "-"));
    let target_path = std::path::Path::new(&target_dir).join(&filename);

    std::fs::write(&target_path, serde_json::to_string_pretty(&shortcut).unwrap())
        .map_err(|e| CommandError(format!("Failed to create shortcut: {}", e)))?;

    Ok(target_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_workspace_shortcut(
    file_path: String,
) -> Result<String, CommandError> {
    let content = std::fs::read_to_string(&file_path)
        .map_err(|e| CommandError(format!("Failed to read shortcut: {}", e)))?;
    let json: serde_json::Value = serde_json::from_str(&content)
        .map_err(|e| CommandError(format!("Invalid shortcut file: {}", e)))?;
    let workspace_id = json.get("workspace_id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| CommandError("Missing workspace_id in shortcut".to_string()))?;
    Ok(workspace_id.to_string())
}

/// Creates a temp .docflowlink file and returns its path for drag-out
#[tauri::command]
pub fn prepare_drag_shortcut(
    db: State<'_, Database>,
    workspace_id: String,
) -> Result<String, CommandError> {
    let ws = crate::db::get_workspace(&db, &workspace_id)?;

    let shortcut = serde_json::json!({
        "docflow_link": true,
        "version": 1,
        "workspace_id": ws.id,
        "name": ws.name,
        "caption": ws.caption,
        "color": ws.color,
        "file_count": ws.files.len(),
    });

    let filename = format!("{}.docflowlink", ws.name.replace('/', "-").replace('\\', "-"));
    let temp_dir = std::env::temp_dir().join("docflow_drag");
    std::fs::create_dir_all(&temp_dir)
        .map_err(|e| CommandError(format!("Failed to create temp dir: {}", e)))?;
    let temp_path = temp_dir.join(&filename);

    std::fs::write(&temp_path, serde_json::to_string_pretty(&shortcut).unwrap())
        .map_err(|e| CommandError(format!("Failed to write temp shortcut: {}", e)))?;

    Ok(temp_path.to_string_lossy().to_string())
}

#[derive(Debug, serde::Serialize)]
pub struct DuplicateMatch {
    pub path: String,
    pub name: String,
    pub matched_name: String,
    pub match_type: String, // "name" | "content" | "both"
}

/// Checks candidate file paths against an existing workspace by filename OR SHA-256 content hash
#[tauri::command]
pub fn check_duplicate_files(
    db: State<'_, Database>,
    workspace_id: String,
    file_paths: Vec<String>,
) -> Result<Vec<DuplicateMatch>, CommandError> {
    let ws = crate::db::get_workspace(&db, &workspace_id)?;
    let mut matches = Vec::new();

    for path in &file_paths {
        let name = std::path::Path::new(path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(path)
            .to_string();

        let hash_opt = file_manager::compute_file_hash(path).ok();

        let name_hit = ws
            .files
            .iter()
            .find(|f| f.original_name.eq_ignore_ascii_case(&name));
        let hash_hit = hash_opt
            .as_ref()
            .and_then(|h| ws.files.iter().find(|f| f.file_hash == *h));

        if name_hit.is_some() || hash_hit.is_some() {
            let match_type = match (name_hit.is_some(), hash_hit.is_some()) {
                (true, true) => "both",
                (true, false) => "name",
                (false, true) => "content",
                _ => unreachable!(),
            };
            let matched_name = hash_hit
                .or(name_hit)
                .map(|f| f.original_name.clone())
                .unwrap_or_else(|| name.clone());

            matches.push(DuplicateMatch {
                path: path.clone(),
                name,
                matched_name,
                match_type: match_type.to_string(),
            });
        }
    }

    Ok(matches)
}

/// Returns and clears any workspace ID queued during cold launch from a .docflowlink file
#[tauri::command]
pub fn take_pending_workspace(
    pending: State<'_, PendingWorkspace>,
) -> Result<Option<String>, CommandError> {
    let mut guard = pending.0.lock().unwrap();
    Ok(guard.take())
}


