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

fn unique_zip_filename(name: &str, used: &mut std::collections::HashSet<String>) -> String {
    let safe_name = name.replace(['/', '\\'], "_");
    if used.insert(safe_name.clone()) {
        return safe_name;
    }

    let path = std::path::Path::new(&safe_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_default();

    let mut counter = 2;
    loop {
        let candidate = format!("{} ({}){}", stem, counter, ext);
        if used.insert(candidate.clone()) {
            return candidate;
        }
        counter += 1;
    }
}

pub fn export_workspace(
    database: &Database,
    workspace_id: &str,
    output_path: &str,
    format: Option<&str>,
    include_metadata: Option<bool>,
) -> Result<String, String> {
    let workspace = db::get_workspace(database, workspace_id)
        .map_err(|e| format!("Failed to get workspace: {}", e))?;

    let export_format = format
        .map(|f| f.to_lowercase())
        .unwrap_or_else(|| {
            if output_path.to_lowercase().ends_with(".zip") {
                "zip".to_string()
            } else {
                "docflow".to_string()
            }
        });
    let keep_metadata = include_metadata.unwrap_or(true);

    let file = File::create(output_path).map_err(|e| format!("Failed to create file: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let options = FileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    if export_format == "zip" {
        // Files-only archive: original filenames, no manifest, no caption/metadata
        let mut used_names = std::collections::HashSet::new();
        for file_meta in &workspace.files {
            let (data, _mime) = db::get_file_data(database, &file_meta.file_hash)
                .map_err(|e| format!("Failed to get file data: {}", e))?;

            let entry_name = unique_zip_filename(&file_meta.original_name, &mut used_names);
            zip.start_file(&entry_name, options)
                .map_err(|e| format!("ZIP error: {}", e))?;
            zip.write_all(&data)
                .map_err(|e| format!("Write error: {}", e))?;
        }
    } else {
        // .docflow package: manifest.json + deduplicated content-addressed blobs
        let manifest = Manifest {
            version: "1.0".to_string(),
            workspace: ManifestWorkspace {
                name: workspace.name.clone(),
                caption: if keep_metadata {
                    workspace.caption.clone()
                } else {
                    String::new()
                },
                description: if keep_metadata {
                    workspace.description.clone()
                } else {
                    String::new()
                },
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

        // Add each unique file blob once (workspaces may intentionally contain duplicate references)
        let mut written_hashes = std::collections::HashSet::new();
        for file_meta in &workspace.files {
            if !written_hashes.insert(file_meta.file_hash.clone()) {
                continue;
            }
            let (data, _mime) = db::get_file_data(database, &file_meta.file_hash)
                .map_err(|e| format!("Failed to get file data: {}", e))?;

            let file_path_in_zip = format!("files/{}", file_meta.file_hash);
            zip.start_file(&file_path_in_zip, options)
                .map_err(|e| format!("ZIP error: {}", e))?;
            zip.write_all(&data)
                .map_err(|e| format!("Write error: {}", e))?;
        }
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
