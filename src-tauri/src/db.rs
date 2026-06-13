use rusqlite::{params, Connection, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub caption: String,
    pub description: String,
    pub color: String,
    pub created_at: String,
    pub updated_at: String,
    pub position_x: f64,
    pub position_y: f64,
    pub width: f64,
    pub height: f64,
    pub widget_size: String,
    pub is_pinned: bool,
    pub is_favorited: bool,
    pub is_archived: bool,
    pub files: Vec<WorkspaceFile>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkspaceFile {
    pub id: String,
    pub workspace_id: String,
    pub file_hash: String,
    pub original_name: String,
    pub file_type: String,
    pub sequence_order: i32,
    pub storage_mode: String,
    pub original_path: String,
    pub file_size: i64,
    pub mime_type: String,
}

pub struct Database {
    pub conn: Mutex<Connection>,
}

pub fn init_db(db_path: &str) -> SqlResult<Database> {
    let conn = Connection::open(db_path)?;

    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    conn.execute_batch("PRAGMA foreign_keys=ON;")?;

    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS workspaces (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            caption TEXT DEFAULT '',
            description TEXT DEFAULT '',
            color TEXT DEFAULT '#6366f1',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            position_x REAL DEFAULT 0,
            position_y REAL DEFAULT 0,
            width REAL DEFAULT 340,
            height REAL DEFAULT 400
        );

        CREATE TABLE IF NOT EXISTS workspace_files (
            id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL,
            file_hash TEXT NOT NULL,
            original_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            sequence_order INTEGER NOT NULL,
            storage_mode TEXT DEFAULT 'copy',
            original_path TEXT DEFAULT '',
            file_size INTEGER DEFAULT 0,
            mime_type TEXT DEFAULT '',
            FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS file_store (
            hash TEXT PRIMARY KEY,
            data BLOB NOT NULL,
            mime_type TEXT DEFAULT ''
        );",
    )?;

    // Migration: add new columns if they don't exist
    let migration_columns = vec![
        ("workspaces", "widget_size", "TEXT DEFAULT 'medium'"),
        ("workspaces", "is_pinned", "INTEGER DEFAULT 0"),
        ("workspaces", "is_favorited", "INTEGER DEFAULT 0"),
        ("workspaces", "is_archived", "INTEGER DEFAULT 0"),
    ];
    for (table, column, col_type) in &migration_columns {
        let sql = format!("ALTER TABLE {} ADD COLUMN {} {}", table, column, col_type);
        let _ = conn.execute_batch(&sql); // Ignore error if column already exists
    }

    Ok(Database {
        conn: Mutex::new(conn),
    })
}

pub fn create_workspace(
    db: &Database,
    id: &str,
    name: &str,
    caption: &str,
    color: &str,
) -> SqlResult<Workspace> {
    let conn = db.conn.lock().unwrap();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO workspaces (id, name, caption, color, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, name, caption, color, &now, &now],
    )?;

    Ok(Workspace {
        id: id.to_string(),
        name: name.to_string(),
        caption: caption.to_string(),
        description: String::new(),
        color: color.to_string(),
        created_at: now.clone(),
        updated_at: now,
        position_x: 0.0,
        position_y: 0.0,
        width: 340.0,
        height: 400.0,
        widget_size: "medium".to_string(),
        is_pinned: false,
        is_favorited: false,
        is_archived: false,
        files: vec![],
    })
}

pub fn list_workspaces(db: &Database) -> SqlResult<Vec<Workspace>> {
    let conn = db.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, name, caption, description, color, created_at, updated_at, position_x, position_y, width, height, widget_size, is_pinned, is_favorited, is_archived FROM workspaces ORDER BY created_at DESC",
    )?;

    let workspaces: Vec<Workspace> = stmt
        .query_map([], |row| {
            Ok(Workspace {
                id: row.get(0)?,
                name: row.get(1)?,
                caption: row.get(2)?,
                description: row.get(3)?,
                color: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                position_x: row.get(7)?,
                position_y: row.get(8)?,
                width: row.get(9)?,
                height: row.get(10)?,
                widget_size: row.get::<_, String>(11).unwrap_or_else(|_| "medium".to_string()),
                is_pinned: row.get::<_, i32>(12).unwrap_or(0) != 0,
                is_favorited: row.get::<_, i32>(13).unwrap_or(0) != 0,
                is_archived: row.get::<_, i32>(14).unwrap_or(0) != 0,
                files: vec![],
            })
        })?
        .collect::<SqlResult<Vec<_>>>()?;

    // Load files for each workspace
    let mut result = Vec::new();
    for mut ws in workspaces {
        let mut file_stmt = conn.prepare(
            "SELECT id, workspace_id, file_hash, original_name, file_type, sequence_order, storage_mode, original_path, file_size, mime_type FROM workspace_files WHERE workspace_id = ?1 ORDER BY sequence_order ASC",
        )?;

        let files: Vec<WorkspaceFile> = file_stmt
            .query_map(params![&ws.id], |row| {
                Ok(WorkspaceFile {
                    id: row.get(0)?,
                    workspace_id: row.get(1)?,
                    file_hash: row.get(2)?,
                    original_name: row.get(3)?,
                    file_type: row.get(4)?,
                    sequence_order: row.get(5)?,
                    storage_mode: row.get(6)?,
                    original_path: row.get(7)?,
                    file_size: row.get(8)?,
                    mime_type: row.get(9)?,
                })
            })?
            .collect::<SqlResult<Vec<_>>>()?;

        ws.files = files;
        result.push(ws);
    }

    Ok(result)
}

pub fn delete_workspace(db: &Database, id: &str) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();

    // Get file hashes that belong only to this workspace (for cleanup)
    let file_hashes: Vec<String> = {
        let mut stmt = conn.prepare(
            "SELECT DISTINCT file_hash FROM workspace_files WHERE workspace_id = ?1",
        )?;
        let hashes = stmt.query_map(params![id], |row| row.get(0))?
            .collect::<SqlResult<Vec<_>>>()?;
        hashes
    };

    // Delete workspace (cascade will delete workspace_files)
    conn.execute("DELETE FROM workspaces WHERE id = ?1", params![id])?;

    // Clean up orphaned file data
    for hash in file_hashes {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM workspace_files WHERE file_hash = ?1",
            params![&hash],
            |row| row.get(0),
        )?;
        if count == 0 {
            conn.execute("DELETE FROM file_store WHERE hash = ?1", params![&hash])?;
        }
    }

    Ok(())
}

pub fn rename_workspace(
    db: &Database,
    id: &str,
    name: &str,
    caption: &str,
    description: &str,
) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE workspaces SET name = ?1, caption = ?2, description = ?3, updated_at = ?4 WHERE id = ?5",
        params![name, caption, description, &now, id],
    )?;

    Ok(())
}

pub fn add_file(
    db: &Database,
    file_id: &str,
    workspace_id: &str,
    file_hash: &str,
    original_name: &str,
    file_type: &str,
    original_path: &str,
    file_size: i64,
    mime_type: &str,
    data: &[u8],
) -> SqlResult<WorkspaceFile> {
    let conn = db.conn.lock().unwrap();

    // Store file data (content-addressed, skip if already exists)
    conn.execute(
        "INSERT OR IGNORE INTO file_store (hash, data, mime_type) VALUES (?1, ?2, ?3)",
        params![file_hash, data, mime_type],
    )?;

    // Get the next sequence order
    let max_order: i32 = conn
        .query_row(
            "SELECT COALESCE(MAX(sequence_order), -1) FROM workspace_files WHERE workspace_id = ?1",
            params![workspace_id],
            |row| row.get(0),
        )
        .unwrap_or(-1);

    let sequence_order = max_order + 1;

    conn.execute(
        "INSERT INTO workspace_files (id, workspace_id, file_hash, original_name, file_type, sequence_order, storage_mode, original_path, file_size, mime_type) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'copy', ?7, ?8, ?9)",
        params![file_id, workspace_id, file_hash, original_name, file_type, sequence_order, original_path, file_size, mime_type],
    )?;

    // Update workspace timestamp
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE workspaces SET updated_at = ?1 WHERE id = ?2",
        params![&now, workspace_id],
    )?;

    Ok(WorkspaceFile {
        id: file_id.to_string(),
        workspace_id: workspace_id.to_string(),
        file_hash: file_hash.to_string(),
        original_name: original_name.to_string(),
        file_type: file_type.to_string(),
        sequence_order,
        storage_mode: "copy".to_string(),
        original_path: original_path.to_string(),
        file_size,
        mime_type: mime_type.to_string(),
    })
}

pub fn remove_file(db: &Database, workspace_id: &str, file_id: &str) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();

    // Get the file hash before deleting
    let file_hash: String = conn.query_row(
        "SELECT file_hash FROM workspace_files WHERE id = ?1 AND workspace_id = ?2",
        params![file_id, workspace_id],
        |row| row.get(0),
    )?;

    conn.execute(
        "DELETE FROM workspace_files WHERE id = ?1 AND workspace_id = ?2",
        params![file_id, workspace_id],
    )?;

    // Clean up orphaned file data
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM workspace_files WHERE file_hash = ?1",
        params![&file_hash],
        |row| row.get(0),
    )?;
    if count == 0 {
        conn.execute("DELETE FROM file_store WHERE hash = ?1", params![&file_hash])?;
    }

    // Update workspace timestamp
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE workspaces SET updated_at = ?1 WHERE id = ?2",
        params![&now, workspace_id],
    )?;

    Ok(())
}

pub fn reorder_files(db: &Database, workspace_id: &str, file_ids: &[String]) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();

    for (index, file_id) in file_ids.iter().enumerate() {
        conn.execute(
            "UPDATE workspace_files SET sequence_order = ?1 WHERE id = ?2 AND workspace_id = ?3",
            params![index as i32, file_id, workspace_id],
        )?;
    }

    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE workspaces SET updated_at = ?1 WHERE id = ?2",
        params![&now, workspace_id],
    )?;

    Ok(())
}

pub fn get_file_data(db: &Database, file_hash: &str) -> SqlResult<(Vec<u8>, String)> {
    let conn = db.conn.lock().unwrap();
    conn.query_row(
        "SELECT data, mime_type FROM file_store WHERE hash = ?1",
        params![file_hash],
        |row| {
            let data: Vec<u8> = row.get(0)?;
            let mime_type: String = row.get(1)?;
            Ok((data, mime_type))
        },
    )
}

pub fn update_widget_position(
    db: &Database,
    id: &str,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE workspaces SET position_x = ?1, position_y = ?2, width = ?3, height = ?4 WHERE id = ?5",
        params![x, y, width, height, id],
    )?;
    Ok(())
}

/// Get a single workspace by ID with its files
pub fn get_workspace(db: &Database, id: &str) -> SqlResult<Workspace> {
    let conn = db.conn.lock().unwrap();

    let mut ws = conn.query_row(
        "SELECT id, name, caption, description, color, created_at, updated_at, position_x, position_y, width, height, widget_size, is_pinned, is_favorited, is_archived FROM workspaces WHERE id = ?1",
        params![id],
        |row| {
            Ok(Workspace {
                id: row.get(0)?,
                name: row.get(1)?,
                caption: row.get(2)?,
                description: row.get(3)?,
                color: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                position_x: row.get(7)?,
                position_y: row.get(8)?,
                width: row.get(9)?,
                height: row.get(10)?,
                widget_size: row.get::<_, String>(11).unwrap_or_else(|_| "medium".to_string()),
                is_pinned: row.get::<_, i32>(12).unwrap_or(0) != 0,
                is_favorited: row.get::<_, i32>(13).unwrap_or(0) != 0,
                is_archived: row.get::<_, i32>(14).unwrap_or(0) != 0,
                files: vec![],
            })
        },
    )?;

    let mut file_stmt = conn.prepare(
        "SELECT id, workspace_id, file_hash, original_name, file_type, sequence_order, storage_mode, original_path, file_size, mime_type FROM workspace_files WHERE workspace_id = ?1 ORDER BY sequence_order ASC",
    )?;

    let files: Vec<WorkspaceFile> = file_stmt
        .query_map(params![&ws.id], |row| {
            Ok(WorkspaceFile {
                id: row.get(0)?,
                workspace_id: row.get(1)?,
                file_hash: row.get(2)?,
                original_name: row.get(3)?,
                file_type: row.get(4)?,
                sequence_order: row.get(5)?,
                storage_mode: row.get(6)?,
                original_path: row.get(7)?,
                file_size: row.get(8)?,
                mime_type: row.get(9)?,
            })
        })?
        .collect::<SqlResult<Vec<_>>>()?;

    ws.files = files;
    Ok(ws)
}

pub fn set_widget_size(db: &Database, id: &str, size: &str) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE workspaces SET widget_size = ?1 WHERE id = ?2",
        params![size, id],
    )?;
    Ok(())
}

pub fn toggle_pin(db: &Database, id: &str, pinned: bool) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE workspaces SET is_pinned = ?1 WHERE id = ?2",
        params![pinned as i32, id],
    )?;
    Ok(())
}

pub fn toggle_favorite(db: &Database, id: &str, favorited: bool) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE workspaces SET is_favorited = ?1 WHERE id = ?2",
        params![favorited as i32, id],
    )?;
    Ok(())
}

pub fn toggle_archive(db: &Database, id: &str, archived: bool) -> SqlResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE workspaces SET is_archived = ?1 WHERE id = ?2",
        params![archived as i32, id],
    )?;
    Ok(())
}
