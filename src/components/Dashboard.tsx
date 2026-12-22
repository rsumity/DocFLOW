// DocFlow V1 — Dashboard (draggable cards with persisted order, widget sizes, Finder drop)
import React, { useRef, useState, useEffect, useMemo } from 'react';
import { Workspace, WorkspaceFile, WidgetSizeType } from '../lib/types';
import { WorkspaceCard } from './WorkspaceCard';
import { openFileDialog, isTauri } from '../lib/ipc';
import { PlusIcon, StackIcon } from './Icons';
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
  rectSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const ORDER_STORAGE_KEY = 'docflow-workspace-order';

function loadSavedOrder(): string[] {
  try {
    const raw = localStorage.getItem(ORDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

// Sortable wrapper passes drag handle props only to the card grip so inner buttons remain clickable
const SortableWorkspaceWrapper: React.FC<{
  id: string;
  children: (dragProps: Record<string, any>) => React.ReactNode;
}> = ({ id, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
    zIndex: isDragging ? 50 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners })}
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
  onAddFiles: (workspaceId: string, filePaths: string[]) => void | Promise<void>;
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
  const [orderIds, setOrderIds] = useState<string[]>(loadSavedOrder);

  useEffect(() => {
    try {
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(orderIds));
    } catch {
      // Ignore storage errors
    }
  }, [orderIds]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const handleAddFiles = async (workspaceId: string) => {
    if (isTauri()) {
      try {
        const files = await openFileDialog();
        if (files && files.length > 0) {
          await onAddFiles(workspaceId, files);
        }
      } catch (err) {
        console.warn('[DocFlow] Failed to add files via dialog:', err);
      }
      return;
    }

    // Browser-only fallback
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
    onOpenSingleFile(workspace, file.id);
  };

  // Sort: pinned first, then saved drag order, then newest created_at
  const sortedWorkspaces = useMemo(() => {
    const orderMap = new Map(orderIds.map((id, idx) => [id, idx]));
    return [...workspaces].sort((a, b) => {
      if (a.is_pinned && !b.is_pinned) return -1;
      if (!a.is_pinned && b.is_pinned) return 1;
      const idxA = orderMap.has(a.id) ? orderMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const idxB = orderMap.has(b.id) ? orderMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [workspaces, orderIds]);

  const handleDashboardDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const currentIds = sortedWorkspaces.map((w) => w.id);
    const oldIndex = currentIds.indexOf(String(active.id));
    const newIndex = currentIds.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;

    setOrderIds(arrayMove(currentIds, oldIndex, newIndex));
  };

  if (workspaces.length === 0) {
    return (
      <div className="dashboard">
        <div className="dashboard-empty">
          <div className="dashboard-empty-icon">
            <StackIcon size={34} />
          </div>
          <h2>Welcome to DocFlow</h2>
          <p>
            Create your first workspace to start organizing documents into unified,
            sequential collections. No more clicking through folders.
          </p>
          <button className="btn btn-primary" onClick={onCreateWorkspace}>
            <PlusIcon size={15} />
            Create Workspace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard">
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
                {(dragProps) => (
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
                    dashboardDragProps={dragProps}
                  />
                )}
              </SortableWorkspaceWrapper>
            ))}

            {/* New workspace placeholder */}
            <div
              className="workspace-card widget-medium dashboard-new-card"
              onClick={onCreateWorkspace}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onCreateWorkspace();
                }
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div className="dashboard-new-card-icon">
                  <PlusIcon size={22} />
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
