// DocFlow V1 — FileRow Component
import React from 'react';
import { WorkspaceFile, FILE_TYPE_COLORS, FILE_TYPE_LABELS, formatFileSize } from '../lib/types';

interface FileRowProps {
  file: WorkspaceFile;
  onRemove?: (fileId: string) => void;
  onOpenOnly?: (file: WorkspaceFile) => void;
  dragHandleProps?: Record<string, any>;
  isDragging?: boolean;
}

export const FileRow: React.FC<FileRowProps> = ({
  file,
  onRemove,
  onOpenOnly,
  dragHandleProps,
  isDragging,
}) => {
  const color = FILE_TYPE_COLORS[file.file_type] || FILE_TYPE_COLORS.unknown;
  const label = FILE_TYPE_LABELS[file.file_type] || FILE_TYPE_LABELS.unknown;

  return (
    <div
      className={`file-row ${isDragging ? 'dragging' : ''}`}
      style={{ opacity: isDragging ? 0.5 : 1 }}
    >
      {dragHandleProps && (
        <div className="file-row-drag" {...dragHandleProps}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="8" cy="6" r="2" />
            <circle cx="16" cy="6" r="2" />
            <circle cx="8" cy="12" r="2" />
            <circle cx="16" cy="12" r="2" />
            <circle cx="8" cy="18" r="2" />
            <circle cx="16" cy="18" r="2" />
          </svg>
        </div>
      )}

      <div
        className="file-row-sequence"
        style={{ backgroundColor: color }}
      >
        {file.sequence_order}
      </div>

      <div className="file-row-info">
        <div className="file-row-name">{file.original_name}</div>
        <div className="file-row-size">
          {label} · {formatFileSize(file.file_size)}
        </div>
      </div>

      <div className="file-row-actions">
        {onOpenOnly && (
          <button
            className="btn btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOnly(file);
            }}
            title="Open only this file"
          >
            Open
          </button>
        )}
        {onRemove && (
          <button
            className="file-row-remove"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(file.id);
            }}
            title="Remove file"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
};
