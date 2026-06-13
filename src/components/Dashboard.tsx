// DocFlow V1 — Dashboard (with shelf, widget sizes, drag)
import React, { useRef, useState } from 'react';
import { Workspace, WorkspaceFile, WidgetSizeType } from '../lib/types';
import { WorkspaceCard } from './WorkspaceCard';
import { openFileDialog } from '../lib/ipc';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Sortable wrapper for workspace cards on the dashboard
const SortableWorkspaceWrapper: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    cursor: 'grab',
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {children}
    </div>
  );
};

interface DashboardProps {
  workspaces: Workspace[];
  onOpenViewer: (workspace: Workspace, fileIndex?: number) => void;
  onOpenSingleFile: (workspace: Workspace, fileId: string) => void;
  onCreateWorkspace: () => void;
  onDeleteWorkspace: (id: string) => void;
  onRenameWorkspace: (id: string, name: string, caption: string, description: string) => void;
  onAddFiles: (workspaceId: string, filePaths: string[]) => void;
  onRemoveFile: (workspaceId: string, fileId: string) => void;
  onReorderFiles: (workspaceId: string, fileIds: string[]) => void;
  onShare: (workspace: Workspace) => void;
  onTogglePin: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onToggleArchive: (id: string) => void;
  onSetWidgetSize: (id: string, size: WidgetSizeType) => void;
  onCreateShortcut: (id: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  workspaces,
  onOpenViewer,
  onOpenSingleFile,
  onCreateWorkspace,
  onDeleteWorkspace,
  onRenameWorkspace,
  onAddFiles,
  onRemoveFile,
  onReorderFiles,
  onShare,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onSetWidgetSize,
  onCreateShortcut,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingWorkspaceIdRef = useRef<string>('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 10 } })
  );

  const handleAddFiles = async (workspaceId: string) => {
    console.warn('[DocFlow] handleAddFiles called for workspace:', workspaceId);
    try {
      const files = await openFileDialog();
      console.warn('[DocFlow] Dialog returned:', files);
      if (files && files.length > 0) {
        onAddFiles(workspaceId, files);
        return;
      }
      if (files === null) return;
    } catch (err) {
      console.warn('[DocFlow] Tauri dialog failed, falling back to HTML input:', err);
    }

    // Fallback: HTML file input
    pendingWorkspaceIdRef.current = workspaceId;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const workspaceId = pendingWorkspaceIdRef.current;
    if (!workspaceId) return;
    const paths: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i] as any;
      paths.push(file.path || file.name);
    }
    if (paths.length > 0) onAddFiles(workspaceId, paths);
  };

  const handleFileDrop = (workspaceId: string, filePaths: string[]) => {
    onAddFiles(workspaceId, filePaths);
  };

  const handleOpenFile = (workspace: Workspace, file: WorkspaceFile) => {
    // Open ONLY this single file
    onOpenSingleFile(workspace, file.id);
  };

  // Sort: pinned first, then by created_at
  const sortedWorkspaces = [...workspaces].sort((a, b) => {
    if (a.is_pinned && !b.is_pinned) return -1;
    if (!a.is_pinned && b.is_pinned) return 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const handleDashboardDragEnd = (event: DragEndEvent) => {
    // Dashboard-level workspace reordering (visual only for now)
    const { active, over } = event;
    if (over && active.id !== over.id) {
      // Could persist reorder here
    }
  };

  if (workspaces.length === 0) {
    return (
      <div className="dashboard">
        <div className="dashboard-empty">
          <div className="dashboard-empty-icon">📚</div>
          <h2>Welcome to DocFlow</h2>
          <p>
            Create your first workspace to start organizing documents into unified,
            sequential collections. No more clicking through folders.
          </p>
          <button className="btn btn-primary" onClick={onCreateWorkspace}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Create Workspace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard">
      {/* Hidden file input fallback */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.gif,.webp,.bmp"
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDashboardDragEnd}
      >
        <SortableContext
          items={sortedWorkspaces.map((w) => w.id)}
          strategy={rectSortingStrategy}
        >
          <div className="dashboard-grid">
            {sortedWorkspaces.map((workspace) => (
              <SortableWorkspaceWrapper key={workspace.id} id={workspace.id}>
                <WorkspaceCard
                  workspace={workspace}
                  onOpen={(ws) => onOpenViewer(ws)}
                  onDelete={onDeleteWorkspace}
                  onRename={onRenameWorkspace}
                  onAddFiles={handleAddFiles}
                  onRemoveFile={onRemoveFile}
                  onReorderFiles={onReorderFiles}
                  onShare={onShare}
                  onOpenFile={handleOpenFile}
                  onTogglePin={onTogglePin}
                  onToggleFavorite={onToggleFavorite}
                  onToggleArchive={onToggleArchive}
                  onSetWidgetSize={onSetWidgetSize}
                  onFileDrop={handleFileDrop}
                  onCreateShortcut={onCreateShortcut}
                />
              </SortableWorkspaceWrapper>
            ))}

            {/* New workspace placeholder */}
            <div
              className="workspace-card widget-medium"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 200,
                cursor: 'pointer',
                border: '2px dashed var(--border-default)',
                background: 'transparent',
              }}
              onClick={onCreateWorkspace}
            >
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: 48, height: 48,
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--accent-surface)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto var(--space-md)',
                }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </div>
                <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                  New Workspace
                </div>
              </div>
            </div>
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
};
