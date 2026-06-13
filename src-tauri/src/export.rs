use crate::db::{self, Database, Workspace};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{Read, Write};
use zip::write::FileOptions;
use zip::ZipWriter;

#[derive(Debug, Serialize, Deserialize)]
struct ManifestFile {
    id: String,
    file_hash: String,
    original_name: String,
    file_type: String,
    sequence_order: i32,
    file_size: i64,
    mime_type: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct Manifest {
    version: String,
    workspace: ManifestWorkspace,
    files: Vec<ManifestFile>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ManifestWorkspace {
    name: String,
    caption: String,
    description: String,
    color: String,
}

pub fn export_workspace(
    database: &Database,
    workspace_id: &str,
    output_path: &str,
) -> Result<String, String> {
    let workspace = db::get_workspace(database, workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    let file = File::create(output_path).map_err(|e| format!("Failed to create file: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let options = FileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    // Create manifest
    let manifest = Manifest {
        version: "1.0".to_string(),
        workspace: ManifestWorkspace {
            name: workspace.name.clone(),
            caption: workspace.caption.clone(),
            description: workspace.description.clone(),
            color: workspace.color.clone(),
        },
        files: workspace
            .files
            .iter()
            .map(|f| ManifestFile {
                id: f.id.clone(),
                file_hash: f.file_hash.clone(),
                original_name: f.original_name.clone(),
                file_type: f.file_type.clone(),
                sequence_order: f.sequence_order,
                file_size: f.file_size,
                mime_type: f.mime_type.clone(),
            })
            .collect(),
    };

    let manifest_json =
        serde_json::to_string_pretty(&manifest).map_err(|e| format!("JSON error: {}", e))?;

    zip.start_file("manifest.json", options)
        .map_err(|e| format!("ZIP error: {}", e))?;
    zip.write_all(manifest_json.as_bytes())
        .map_err(|e| format!("Write error: {}", e))?;

    // Add files
    for file_meta in &workspace.files {
        let (data, _mime) = db::get_file_data(database, &file_meta.file_hash)
            .map_err(|e| format!("Failed to get file data: {}", e))?;

        let file_path_in_zip = format!("files/{}", file_meta.file_hash);
        zip.start_file(&file_path_in_zip, options)
            .map_err(|e| format!("ZIP error: {}", e))?;
        zip.write_all(&data)
            .map_err(|e| format!("Write error: {}", e))?;
    }

    zip.finish().map_err(|e| format!("ZIP finish error: {}", e))?;

    Ok(output_path.to_string())
}

pub fn import_workspace(
    database: &Database,
    file_path: &str,
) -> Result<Workspace, String> {
    let file = File::open(file_path).map_err(|e| format!("Failed to open file: {}", e))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("Failed to read ZIP: {}", e))?;

    // Read manifest
    let manifest: Manifest = {
        let mut manifest_file = archive
            .by_name("manifest.json")
            .map_err(|e| format!("Missing manifest.json: {}", e))?;
        let mut contents = String::new();
        manifest_file
            .read_to_string(&mut contents)
            .map_err(|e| format!("Read error: {}", e))?;
        serde_json::from_str(&contents).map_err(|e| format!("Invalid manifest: {}", e))?
    };

    // Create workspace
    let workspace_id = uuid::Uuid::new_v4().to_string();
    let _workspace = db::create_workspace(
        database,
        &workspace_id,
        &manifest.workspace.name,
        &manifest.workspace.caption,
        &manifest.workspace.color,
    )
    .map_err(|e| format!("Failed to create workspace: {}", e))?;

    // Update description if present
    if !manifest.workspace.description.is_empty() {
        db::rename_workspace(
            database,
            &workspace_id,
            &manifest.workspace.name,
            &manifest.workspace.caption,
            &manifest.workspace.description,
        )
        .map_err(|e| format!("Failed to update description: {}", e))?;
    }

    // Import files
    for file_meta in &manifest.files {
        let zip_path = format!("files/{}", file_meta.file_hash);
        let mut zip_file = archive
            .by_name(&zip_path)
            .map_err(|e| format!("Missing file in archive: {}", e))?;

        let mut data = Vec::new();
        zip_file
            .read_to_end(&mut data)
            .map_err(|e| format!("Read error: {}", e))?;

        let new_file_id = uuid::Uuid::new_v4().to_string();
        db::add_file(
            database,
            &new_file_id,
            &workspace_id,
            &file_meta.file_hash,
            &file_meta.original_name,
            &file_meta.file_type,
            "",
            file_meta.file_size,
            &file_meta.mime_type,
            &data,
        )
        .map_err(|e| format!("Failed to add file: {}", e))?;
    }

    // Return workspace with files
    db::get_workspace(database, &workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))
}
