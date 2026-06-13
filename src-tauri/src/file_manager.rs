use sha2::{Digest, Sha256};
use std::fs;
use std::io;
use std::path::Path;

/// Compute SHA-256 hash of a file and return as hex string
pub fn compute_file_hash(path: &str) -> io::Result<String> {
    let data = fs::read(path)?;
    let mut hasher = Sha256::new();
    hasher.update(&data);
    let result = hasher.finalize();
    Ok(hex::encode(result))
}

/// Detect file type from filename extension
pub fn detect_file_type(filename: &str) -> String {
    let ext = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "pdf" => "pdf".to_string(),
        "docx" | "doc" => "docx".to_string(),
        "xlsx" | "xls" => "xlsx".to_string(),
        "png" | "jpg" | "jpeg" | "gif" | "bmp" | "webp" | "svg" | "ico" | "tiff" => {
            "image".to_string()
        }
        "pptx" | "ppt" => "pptx".to_string(),
        "txt" | "md" | "rtf" => "text".to_string(),
        "csv" => "csv".to_string(),
        "json" => "json".to_string(),
        "xml" => "xml".to_string(),
        "html" | "htm" => "html".to_string(),
        "zip" | "tar" | "gz" | "rar" | "7z" => "archive".to_string(),
        _ => "unknown".to_string(),
    }
}

/// Get MIME type from filename extension
pub fn get_mime_type(filename: &str) -> String {
    let ext = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "pdf" => "application/pdf".to_string(),
        "docx" => {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document".to_string()
        }
        "doc" => "application/msword".to_string(),
        "xlsx" => {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".to_string()
        }
        "xls" => "application/vnd.ms-excel".to_string(),
        "pptx" => {
            "application/vnd.openxmlformats-officedocument.presentationml.presentation".to_string()
        }
        "ppt" => "application/vnd.ms-powerpoint".to_string(),
        "png" => "image/png".to_string(),
        "jpg" | "jpeg" => "image/jpeg".to_string(),
        "gif" => "image/gif".to_string(),
        "bmp" => "image/bmp".to_string(),
        "webp" => "image/webp".to_string(),
        "svg" => "image/svg+xml".to_string(),
        "ico" => "image/x-icon".to_string(),
        "tiff" => "image/tiff".to_string(),
        "txt" => "text/plain".to_string(),
        "md" => "text/markdown".to_string(),
        "rtf" => "application/rtf".to_string(),
        "csv" => "text/csv".to_string(),
        "json" => "application/json".to_string(),
        "xml" => "application/xml".to_string(),
        "html" | "htm" => "text/html".to_string(),
        "zip" => "application/zip".to_string(),
        "tar" => "application/x-tar".to_string(),
        "gz" => "application/gzip".to_string(),
        _ => "application/octet-stream".to_string(),
    }
}

/// Read file bytes from disk
pub fn read_file_bytes(path: &str) -> io::Result<Vec<u8>> {
    fs::read(path)
}
