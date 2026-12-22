// DocFlow V1 — Workspace Card (SVG icons, inline rename, widget sizes, pin/fav/archive, Finder drop & shortcut)
import React, { useState, useCallback, useRef, useEffect } from 'react';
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
import {
  Workspace,
  WorkspaceFile,
  WidgetSizeType,
  FILE_TYPE_COLORS,
  FILE_TYPE_LABELS,
  formatFileSize,
} from '../lib/types';
import {
  ArchiveIcon,
  EditIcon,
  EyeIcon,
  GripIcon,
  LinkIcon,
  PinIcon,
  PlusIcon,
  ShareIcon,
  SizeIcon,
  SizeLargeIcon,
  SizeMediumIcon,
  SizeSmallIcon,
  StarIcon,
  TrashIcon,
  XIcon,
} from './Icons';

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
      <button
        className="file-row-grip"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        title="Drag to reorder"
        aria-label={`Reorder ${file.original_name}`}
      >
        <GripIcon size={12} />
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
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        title="Remove file"
        aria-label={`Remove ${file.original_name}`}
      >
        <XIcon size={11} />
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
  dashboardDragProps?: Record<string, any>;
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
  dashboardDragProps,
}) => {
  const [isDropHover, setIsDropHover] = useState(false);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(workspace.name);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const dragShortcutPathRef = useRef<string | null>(null);

  useEffect(() => {
    setDraftName(workspace.name);
  }, [workspace.name]);

  useEffect(() => {
    if (isRenaming && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [isRenaming]);

  // Pre-generate temp .docflowlink path so onDragStart can call setData synchronously
  const ensureDragShortcutPrepared = useCallback(() => {
    prepareDragShortcut(workspace.id)
      .then((path) => {
        dragShortcutPathRef.current = path;
      })
      .catch((err) => {
        console.warn('[DocFlow] Shortcut pre-prep failed:', err);
      });
  }, [workspace.id]);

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
        paths.push(file.path || file.name);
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

  // Synchronous drag-out using pre-prepared .docflowlink file path
  const handleDragStartShortcut = useCallback((e: React.DragEvent) => {
    const tempPath = dragShortcutPathRef.current;
    if (tempPath) {
      const fileUrl = encodeURI(`file://${tempPath}`);
      e.dataTransfer.setData('text/uri-list', fileUrl);
      e.dataTransfer.setData('DownloadURL', `application/x-docflow-link:${workspace.name}.docflowlink:${fileUrl}`);
      e.dataTransfer.setData('text/plain', tempPath);
      e.dataTransfer.effectAllowed = 'copyLink';
    } else {
      ensureDragShortcutPrepared();
    }
  }, [workspace.name, ensureDragShortcutPrepared]);

  const commitRename = () => {
    const trimmed = draftName.trim();
    setIsRenaming(false);
    if (trimmed && trimmed !== workspace.name) {
      onRename(workspace.id, trimmed, workspace.caption, workspace.description);
    } else {
      setDraftName(workspace.name);
    }
  };

  const sizeClass = `widget-${workspace.widget_size || 'medium'}`;
  const isSmall = workspace.widget_size === 'small';
  const isLarge = workspace.widget_size === 'large';

  const renderSizeOptionIcon = (size: WidgetSizeType) => {
    if (size === 'small') return <SizeSmallIcon size={13} />;
    if (size === 'medium') return <SizeMediumIcon size={13} />;
    return <SizeLargeIcon size={13} />;
  };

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
          <PlusIcon size={28} />
          <span>Drop files here</span>
        </div>
      )}

      {/* Card header */}
      <div className="workspace-card-header">
        <div className="workspace-card-title-row">
          <button
            type="button"
            className="card-drag-handle"
            {...(dashboardDragProps || {})}
            title="Drag to reorder workspace"
            aria-label={`Reorder ${workspace.name}`}
          >
            <GripIcon size={13} />
          </button>
          <span className="workspace-card-color" style={{ backgroundColor: workspace.color }} />
          {isRenaming ? (
            <input
              ref={renameInputRef}
              className="workspace-name-input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftName(workspace.name);
                  setIsRenaming(false);
                }
              }}
            />
          ) : (
            <span
              className="workspace-card-name"
              onDoubleClick={() => setIsRenaming(true)}
              title="Double-click to rename"
            >
              {workspace.name}
            </span>
          )}
          {workspace.is_pinned && (
            <span className="pin-indicator" title="Pinned">
              <PinIcon size={12} filled />
            </span>
          )}
          {workspace.is_favorited && (
            <span className="fav-indicator" title="Favorite">
              <StarIcon size={12} filled />
            </span>
          )}
        </div>

        <div className="workspace-card-actions">
          {/* Size selector */}
          <div className="size-selector">
            <button
              className="btn-icon"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setShowSizeMenu(!showSizeMenu)}
              title="Widget size"
              aria-label="Widget size"
            >
              <SizeIcon size={13} />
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
                    {renderSizeOptionIcon(size)}
                    <span>{size.charAt(0).toUpperCase() + size.slice(1)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className="btn-icon"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpen(workspace)}
            title="Open workspace viewer"
            aria-label={`Open ${workspace.name}`}
          >
            <EyeIcon size={14} />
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

          <div
            className="add-file-zone"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAddFiles(workspace.id);
            }}
          >
            <PlusIcon size={14} />
            Add files
          </div>
        </div>
      )}

      {/* Card footer with actions */}
      <div className="workspace-card-footer">
        <button
          className={`btn-icon ${workspace.is_pinned ? 'is-active' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onTogglePin?.(workspace.id)}
          title={workspace.is_pinned ? 'Unpin' : 'Pin to top'}
          aria-label={workspace.is_pinned ? 'Unpin workspace' : 'Pin workspace'}
        >
          <PinIcon size={13} filled={workspace.is_pinned} />
        </button>
        <button
          className={`btn-icon ${workspace.is_favorited ? 'is-favorite' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onToggleFavorite?.(workspace.id)}
          title={workspace.is_favorited ? 'Remove from favorites' : 'Add to favorites'}
          aria-label={workspace.is_favorited ? 'Remove from favorites' : 'Add to favorites'}
        >
          <StarIcon size={13} filled={workspace.is_favorited} />
        </button>
        <button
          className="btn-icon"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onShare(workspace)}
          title="Share or export workspace"
          aria-label={`Share ${workspace.name}`}
        >
          <ShareIcon size={13} />
        </button>
        <div style={{ flex: 1 }} />
        <button
          className="btn-icon"
          draggable
          onMouseEnter={ensureDragShortcutPrepared}
          onPointerDown={(e) => {
            e.stopPropagation();
            ensureDragShortcutPrepared();
          }}
          onDragStart={handleDragStartShortcut}
          onClick={() => onCreateShortcut?.(workspace.id)}
          title="Save shortcut to Finder (or drag out)"
          aria-label={`Save shortcut for ${workspace.name}`}
        >
          <LinkIcon size={13} />
        </button>
        <button
          className="btn-icon"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onToggleArchive?.(workspace.id)}
          title={workspace.is_archived ? 'Unarchive' : 'Move to archive'}
          aria-label={workspace.is_archived ? 'Unarchive workspace' : 'Archive workspace'}
        >
          <ArchiveIcon size={13} />
        </button>
        <button
          className="btn-icon btn-danger"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onDelete(workspace.id)}
          title="Delete workspace"
          aria-label={`Delete ${workspace.name}`}
        >
          <TrashIcon size={13} />
        </button>
      </div>

      {/* Context menu */}
      {showContextMenu && (
        <>
          <div className="context-menu-overlay" onClick={() => setShowContextMenu(false)} />
          <div className="context-menu">
            <button onClick={() => { onOpen(workspace); setShowContextMenu(false); }}>
              <EyeIcon size={13} /> Open Workspace
            </button>
            <button onClick={() => { setIsRenaming(true); setShowContextMenu(false); }}>
              <EditIcon size={13} /> Rename
            </button>
            <button onClick={() => { onAddFiles(workspace.id); setShowContextMenu(false); }}>
              <PlusIcon size={13} /> Add Files
            </button>
            <hr />
            <button onClick={() => { onTogglePin?.(workspace.id); setShowContextMenu(false); }}>
              <PinIcon size={13} filled={workspace.is_pinned} />
              {workspace.is_pinned ? 'Unpin' : 'Pin to Desktop'}
            </button>
            <button onClick={() => { onToggleFavorite?.(workspace.id); setShowContextMenu(false); }}>
              <StarIcon size={13} filled={workspace.is_favorited} />
              {workspace.is_favorited ? 'Remove from Favorites' : 'Add to Favorites'}
            </button>
            <hr />
            <button onClick={() => { onShare(workspace); setShowContextMenu(false); }}>
              <ShareIcon size={13} /> Share / Export
            </button>
            <button onClick={() => { onCreateShortcut?.(workspace.id); setShowContextMenu(false); }}>
              <LinkIcon size={13} /> Save Shortcut to Finder
            </button>
            <button onClick={() => { onToggleArchive?.(workspace.id); setShowContextMenu(false); }}>
              <ArchiveIcon size={13} />
              {workspace.is_archived ? 'Unarchive' : 'Move to Archive'}
            </button>
            <hr />
            <button className="danger" onClick={() => { onDelete(workspace.id); setShowContextMenu(false); }}>
              <TrashIcon size={13} /> Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
};
