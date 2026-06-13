// DocFlow V1 — Viewer Sidebar
import React from 'react';
import { WorkspaceFile, FILE_TYPE_COLORS, FILE_TYPE_LABELS } from '../lib/types';

interface ViewerSidebarProps {
  files: WorkspaceFile[];
  activeIndex: number;
  isOpen: boolean;
  onToggle: () => void;
  onJumpTo: (index: number) => void;
}

export const ViewerSidebar: React.FC<ViewerSidebarProps> = ({
  files,
  activeIndex,
  isOpen,
  onToggle,
  onJumpTo,
}) => {
  const sortedFiles = [...files].sort((a, b) => a.sequence_order - b.sequence_order);

  return (
    <div className={`viewer-sidebar ${isOpen ? '' : 'collapsed'}`}>
      {isOpen && (
        <>
          <div style={{
            padding: 'var(--space-md) var(--space-lg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            marginBottom: 'var(--space-sm)',
          }}>
            <span style={{
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              color: 'var(--text-tertiary)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
            }}>
              Navigator
            </span>
            <button
              className="btn-icon btn btn-sm"
              onClick={onToggle}
              title="Close sidebar"
              style={{ width: 24, height: 24 }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          </div>

          {sortedFiles.map((file, index) => {
            const color = FILE_TYPE_COLORS[file.file_type] || FILE_TYPE_COLORS.unknown;
            const label = FILE_TYPE_LABELS[file.file_type] || FILE_TYPE_LABELS.unknown;
            const isActive = index === activeIndex;

            return (
              <div
                key={file.id}
                className={`viewer-sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => onJumpTo(index)}
              >
                <div
                  className="viewer-sidebar-item-icon"
                  style={{ backgroundColor: color }}
                >
                  {label}
                </div>
                <div className="viewer-sidebar-item-name">
                  {file.original_name}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
};
