// DocFlow V1 — Share Sheet
import React, { useState } from 'react';
import { Workspace } from '../lib/types';
import { exportWorkspace, saveFileDialog } from '../lib/ipc';
import { CheckIcon, FolderIcon, PackageIcon } from './Icons';

interface ShareSheetProps {
  workspace: Workspace;
  onClose: () => void;
}

export const ShareSheet: React.FC<ShareSheetProps> = ({ workspace, onClose }) => {
  const [format, setFormat] = useState<'docflow' | 'zip'>('docflow');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const ext = format === 'docflow' ? 'docflow' : 'zip';
      const defaultName = `${workspace.name.replace(/[^a-zA-Z0-9]/g, '_')}.${ext}`;
      const outputPath = await saveFileDialog(defaultName);

      if (outputPath) {
        await exportWorkspace(
          workspace.id,
          outputPath,
          format,
          format === 'docflow' ? includeMetadata : false
        );
        setSuccess(true);
        setTimeout(() => onClose(), 1500);
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const sortedFiles = [...workspace.files].sort((a, b) => a.sequence_order - b.sequence_order);

  return (
    <div className="share-sheet-overlay" onClick={onClose}>
      <div className="share-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="share-sheet-header">
          <h3>Share Workspace</h3>
          <button className="btn-icon btn" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="share-sheet-body">
          {/* Workspace info */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-md)',
            marginBottom: 'var(--space-xl)',
            padding: 'var(--space-md)',
            background: 'var(--bg-glass)',
            borderRadius: 'var(--radius-md)',
          }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--radius-md)',
              background: workspace.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              fontWeight: 700,
              color: 'white',
            }}>
              {workspace.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--font-size-md)' }}>{workspace.name}</div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                {workspace.files.length} file{workspace.files.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>

          {/* Files list */}
          <div style={{ marginBottom: 'var(--space-xl)' }}>
            <div style={{
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              color: 'var(--text-tertiary)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              marginBottom: 'var(--space-sm)',
            }}>
              Files to share
            </div>
            <div style={{
              maxHeight: 200,
              overflowY: 'auto',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
            }}>
              {sortedFiles.map((file) => (
                <div
                  key={file.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-sm)',
                    padding: 'var(--space-sm) var(--space-md)',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: 'var(--font-size-sm)',
                  }}
                >
                  <span style={{ color: 'var(--text-tertiary)' }}>{file.sequence_order}.</span>
                  <span style={{ flex: 1 }} className="truncate">{file.original_name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Format selection */}
          <div style={{ marginBottom: 'var(--space-lg)' }}>
            <div style={{
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              color: 'var(--text-tertiary)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              marginBottom: 'var(--space-sm)',
            }}>
              Export format
            </div>
            <div className="toggle-group">
              <button
                className={`toggle-option ${format === 'docflow' ? 'active' : ''}`}
                onClick={() => setFormat('docflow')}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <PackageIcon size={13} />
                .docflow (with metadata)
              </button>
              <button
                className={`toggle-option ${format === 'zip' ? 'active' : ''}`}
                onClick={() => setFormat('zip')}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <FolderIcon size={13} />
                .zip (files only)
              </button>
            </div>
          </div>

          {/* Options */}
          {format === 'docflow' && (
            <label style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-sm)',
              fontSize: 'var(--font-size-sm)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              marginBottom: 'var(--space-md)',
            }}>
              <input
                type="checkbox"
                checked={includeMetadata}
                onChange={(e) => setIncludeMetadata(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Include workspace caption &amp; description
            </label>
          )}

          {/* Success message */}
          {success && (
            <div style={{
              padding: 'var(--space-md)',
              background: 'rgba(34, 197, 94, 0.1)',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              borderRadius: 'var(--radius-md)',
              color: '#22c55e',
              fontSize: 'var(--font-size-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}>
              <CheckIcon size={14} />
              Workspace exported successfully!
            </div>
          )}
        </div>

        <div className="share-sheet-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={handleExport}
            disabled={exporting || workspace.files.length === 0}
          >
            {exporting ? (
              <>
                <div className="spinner" style={{ width: 14, height: 14 }} />
                Exporting...
              </>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
                Export
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
