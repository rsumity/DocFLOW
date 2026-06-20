// DocFlow V1 — Workspace Card (with widget sizes, pin, fav, archive, drag-drop)
import React, { useState, useCallback, useRef } from 'react';
import { prepareDragShortcut } from '../lib/ipc';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Workspace, WorkspaceFile, WidgetSizeType, FILE_TYPE_COLORS, FILE_TYPE_LABELS, formatFileSize } from '../lib/types';

// Sortable file row wrapper
const SortableFileRow: React.FC<{
  file: WorkspaceFile;
  onRemove: () => void;
  onClick: () => void;
  compact?: boolean;
}> = ({ file, onRemove, onClick, compact }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: file.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const color = FILE_TYPE_COLORS[file.file_type] || FILE_TYPE_COLORS.unknown;
  const label = FILE_TYPE_LABELS[file.file_type] || FILE_TYPE_LABELS.unknown;

  return (
    <div ref={setNodeRef} style={style} className="file-row" onClick={onClick}>
      <button className="file-row-grip" {...attributes} {...listeners} title="Drag to reorder">
        ⠿
      </button>
      <span className="file-row-badge" style={{ backgroundColor: color }}>
        {label}
      </span>
      <span className="file-row-name">{file.original_name}</span>
      {!compact && (
        <span className="file-row-size">{formatFileSize(file.file_size)}</span>
      )}
      <button
        className="file-row-remove"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        title="Remove file"
      >
        ×
      </button>
    </div>
  );
};

interface WorkspaceCardProps {
  workspace: Workspace;
  onOpen: (workspace: Workspace) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string, caption: string, description: string) => void;
  onAddFiles: (workspaceId: string) => void;
  onRemoveFile: (workspaceId: string, fileId: string) => void;
  onReorderFiles: (workspaceId: string, fileIds: string[]) => void;
  onShare: (workspace: Workspace) => void;
  onOpenFile: (workspace: Workspace, file: WorkspaceFile) => void;
  onTogglePin?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onToggleArchive?: (id: string) => void;
  onSetWidgetSize?: (id: string, size: WidgetSizeType) => void;
  onFileDrop?: (workspaceId: string, filePaths: string[]) => void;
  onCreateShortcut?: (id: string) => void;
}

export const WorkspaceCard: React.FC<WorkspaceCardProps> = ({
  workspace,
  onOpen,
  onDelete,
  onRename,
  onAddFiles,
  onRemoveFile,
  onReorderFiles,
  onShare,
  onOpenFile,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onSetWidgetSize,
  onFileDrop,
  onCreateShortcut,
}) => {
  const [isDropHover, setIsDropHover] = useState(false);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);

  const sortedFiles = [...workspace.files].sort(
    (a, b) => a.sequence_order - b.sequence_order
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = sortedFiles.findIndex((f) => f.id === active.id);
      const newIndex = sortedFiles.findIndex((f) => f.id === over.id);
      const newOrder = arrayMove(sortedFiles, oldIndex, newIndex);
      onReorderFiles(workspace.id, newOrder.map((f) => f.id));
    }
  };

  // Finder file drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropHover(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDropHover(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropHover(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i] as any;
        if (file.path) {
          paths.push(file.path);
        } else {
          paths.push(file.name);
        }
      }
      if (paths.length > 0 && onFileDrop) {
        onFileDrop(workspace.id, paths);
      }
    }
  }, [workspace.id, onFileDrop]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowContextMenu(true);
  };

  // Native drag-out to Finder: creates a .docflowlink temp file
  const handleDragStartCard = useCallback(async (e: React.DragEvent) => {
    try {
      const tempPath = await prepareDragShortcut(workspace.id);
      // Set file URI for native drop targets (Finder)
      e.dataTransfer.setData('text/uri-list', `file://${tempPath}`);
      e.dataTransfer.setData('text/plain', workspace.name);
      e.dataTransfer.effectAllowed = 'copyLink';
    } catch (err) {
      console.warn('[DocFlow] Drag prep failed:', err);
    }
  }, [workspace.id, workspace.name]);

  // Widget size class
  const sizeClass = `widget-${workspace.widget_size || 'medium'}`;
  const isSmall = workspace.widget_size === 'small';
  const isLarge = workspace.widget_size === 'large';

  return (
    <div
      className={`workspace-card ${sizeClass} ${isDropHover ? 'drop-hover' : ''} ${workspace.is_pinned ? 'pinned' : ''}`}
      style={{ '--card-accent': workspace.color } as React.CSSProperties}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={handleContextMenu}
    >
      {/* Drop overlay */}
      {isDropHover && (
        <div className="card-drop-overlay">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Drop files here</span>
        </div>
      )}

      {/* Card header */}
      <div className="workspace-card-header">
        <div className="workspace-card-title-row">
          <span
            className="card-drag-handle"
            draggable
            onDragStart={handleDragStartCard}
            title="Drag to Desktop/Finder to create shortcut"
          >⠿</span>
          <span className="workspace-card-color" style={{ backgroundColor: workspace.color }} />
          <span className="workspace-card-name">{workspace.name}</span>
          {workspace.is_pinned && <span className="pin-indicator" title="Pinned">📌</span>}
          {workspace.is_favorited && <span className="fav-indicator" title="Favorite">⭐</span>}
        </div>

        <div className="workspace-card-actions">
          {/* Size selector */}
          <div className="size-selector">
            <button
              className="btn-icon"
              onClick={() => setShowSizeMenu(!showSizeMenu)}
              title="Widget size"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="2" width="20" height="20" rx="2" />
                <line x1="12" y1="2" x2="12" y2="22" />
                <line x1="2" y1="12" x2="22" y2="12" />
              </svg>
            </button>
            {showSizeMenu && (
              <div className="size-menu">
                {(['small', 'medium', 'large'] as WidgetSizeType[]).map((size) => (
                  <button
                    key={size}
                    className={`size-menu-item ${workspace.widget_size === size ? 'active' : ''}`}
                    onClick={() => {
                      onSetWidgetSize?.(workspace.id, size);
                      setShowSizeMenu(false);
                    }}
                  >
                    {size === 'small' && '▫'}
                    {size === 'medium' && '▪'}
                    {size === 'large' && '⬛'}
                    {' '}{size.charAt(0).toUpperCase() + size.slice(1)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button className="btn-icon" onClick={() => onOpen(workspace)} title="Open viewer">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
      </div>

      {/* Caption */}
      {workspace.caption && !isSmall && (
        <div className="workspace-card-caption">{workspace.caption}</div>
      )}

      {/* File count for small widget */}
      {isSmall && (
        <div className="workspace-card-compact-info">
          <span>{workspace.files.length} file{workspace.files.length !== 1 ? 's' : ''}</span>
          <button className="btn btn-xs" onClick={() => onOpen(workspace)}>Open</button>
        </div>
      )}

      {/* File list for medium/large */}
      {!isSmall && (
        <div className={`workspace-card-body ${isLarge ? 'expanded' : ''}`}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={sortedFiles.map((f) => f.id)}
              strategy={verticalListSortingStrategy}
            >
              {sortedFiles.map((file) => (
                <SortableFileRow
                  key={file.id}
                  file={file}
                  compact={!isLarge}
                  onRemove={() => onRemoveFile(workspace.id, file.id)}
                  onClick={() => onOpenFile(workspace, file)}
                />
              ))}
            </SortableContext>
          </DndContext>

          <div className="add-file-zone" onClick={() => onAddFiles(workspace.id)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add files
          </div>
        </div>
      )}

      {/* Card footer with actions */}
      <div className="workspace-card-footer">
        <button className="btn-icon" onClick={() => onTogglePin?.(workspace.id)} title={workspace.is_pinned ? 'Unpin' : 'Pin'}>
          📌
        </button>
        <button className="btn-icon" onClick={() => onToggleFavorite?.(workspace.id)} title={workspace.is_favorited ? 'Unfavorite' : 'Favorite'}>
          {workspace.is_favorited ? '⭐' : '☆'}
        </button>
        <button className="btn-icon" onClick={() => onShare(workspace)} title="Share">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
            <polyline points="16 6 12 2 8 6" />
            <line x1="12" y1="2" x2="12" y2="15" />
          </svg>
        </button>
        <div style={{ flex: 1 }} />
        <button className="btn-icon" onClick={() => onCreateShortcut?.(workspace.id)} title="Save Shortcut to Finder">
          📎
        </button>
        <button className="btn-icon" onClick={() => onToggleArchive?.(workspace.id)} title={workspace.is_archived ? 'Unarchive' : 'Archive'}>
          📦
        </button>
        <button className="btn-icon btn-danger" onClick={() => onDelete(workspace.id)} title="Delete">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
          </svg>
        </button>
      </div>

      {/* Context menu */}
      {showContextMenu && (
        <>
          <div className="context-menu-overlay" onClick={() => setShowContextMenu(false)} />
          <div className="context-menu">
            <button onClick={() => { onOpen(workspace); setShowContextMenu(false); }}>Open</button>
            <button onClick={() => { onAddFiles(workspace.id); setShowContextMenu(false); }}>Add Files</button>
            <hr />
            <button onClick={() => { onTogglePin?.(workspace.id); setShowContextMenu(false); }}>
              {workspace.is_pinned ? 'Unpin' : 'Pin to Desktop'}
            </button>
            <button onClick={() => { onToggleFavorite?.(workspace.id); setShowContextMenu(false); }}>
              {workspace.is_favorited ? 'Remove from Favorites' : 'Add to Favorites'}
            </button>
            <hr />
            <button onClick={() => { onShare(workspace); setShowContextMenu(false); }}>Share</button>
            <button onClick={() => { onCreateShortcut?.(workspace.id); setShowContextMenu(false); }}>Save Shortcut to Finder</button>
            <button onClick={() => { onToggleArchive?.(workspace.id); setShowContextMenu(false); }}>
              {workspace.is_archived ? 'Unarchive' : 'Move to Archive'}
            </button>
            <hr />
            <button className="danger" onClick={() => { onDelete(workspace.id); setShowContextMenu(false); }}>Delete</button>
          </div>
        </>
      )}
    </div>
  );
};
