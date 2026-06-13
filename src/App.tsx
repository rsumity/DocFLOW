// DocFlow V1 — Main Application
import React, { useState, useCallback } from 'react';
import { Workspace, WidgetSizeType } from './lib/types';
import { useWorkspaces } from './hooks/useWorkspaces';
import { Titlebar } from './components/Titlebar';
import { Dashboard } from './components/Dashboard';
import { UnifiedViewer } from './components/UnifiedViewer';
import { ShareSheet } from './components/ShareSheet';
import { WorkspaceShelf, ShelfSection } from './components/WorkspaceShelf';

// Tauri-safe dialog helpers
async function askInput(title: string, defaultValue: string = ''): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed; inset: 0; z-index: 9999;
      background: rgba(0,0,0,0.6); display: flex;
      align-items: center; justify-content: center;
    `;
    overlay.innerHTML = `
      <div style="
        background: #1a1a24; border: 1px solid rgba(255,255,255,0.1);
        border-radius: 14px; padding: 24px; width: 380px;
        box-shadow: 0 16px 48px rgba(0,0,0,0.6);
        font-family: 'Inter', -apple-system, sans-serif;
      ">
        <div style="font-size: 15px; font-weight: 600; color: #f1f1f4; margin-bottom: 16px;">${title}</div>
        <input id="docflow-input" type="text" value="${defaultValue}" style="
          width: 100%; box-sizing: border-box; padding: 10px 12px;
          background: rgba(255,255,255,0.06); border: 1px solid rgba(99,102,241,0.4);
          border-radius: 8px; color: #f1f1f4; font-size: 14px; outline: none;
          font-family: 'Inter', -apple-system, sans-serif;
        " autofocus />
        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px;">
          <button id="docflow-cancel" style="
            padding: 8px 16px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);
            background: rgba(255,255,255,0.04); color: #f1f1f4; cursor: pointer;
            font-family: 'Inter', -apple-system, sans-serif; font-size: 13px;
          ">Cancel</button>
          <button id="docflow-ok" style="
            padding: 8px 16px; border-radius: 8px; border: none;
            background: #6366f1; color: white; cursor: pointer;
            font-family: 'Inter', -apple-system, sans-serif; font-size: 13px; font-weight: 500;
          ">Create</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const input = overlay.querySelector('#docflow-input') as HTMLInputElement;
    const okBtn = overlay.querySelector('#docflow-ok') as HTMLButtonElement;
    const cancelBtn = overlay.querySelector('#docflow-cancel') as HTMLButtonElement;
    input.focus();
    input.select();
    const finish = (value: string | null) => {
      document.body.removeChild(overlay);
      resolve(value);
    };
    okBtn.addEventListener('click', () => finish(input.value.trim() || null));
    cancelBtn.addEventListener('click', () => finish(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(input.value.trim() || null);
      if (e.key === 'Escape') finish(null);
    });
  });
}

async function askConfirm(title: string, message: string): Promise<boolean> {
  try {
    const { ask } = await import('@tauri-apps/plugin-dialog');
    return await ask(message, { title, kind: 'warning' });
  } catch {
    return false;
  }
}

// Toast notification
interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

const App: React.FC = () => {
  const {
    workspaces,
    loading,
    error,
    createWorkspace,
    deleteWorkspace,
    renameWorkspace,
    addFiles,
    removeFile,
    reorderFiles,
    setWidgetSize,
    togglePin,
    toggleFavorite,
    toggleArchive,
    importWorkspaceFromFile,
    createShortcut,
  } = useWorkspaces();

  // View state
  const [viewerState, setViewerState] = useState<{
    workspace: Workspace;
    fileIndex: number;
    singleFileId?: string; // If set, only show this one file
  } | null>(null);

  const [shareTarget, setShareTarget] = useState<Workspace | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [shelfOpen, setShelfOpen] = useState(true);
  const [shelfSection, setShelfSection] = useState<ShelfSection>('all');

  // Toast helpers
  const addToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  // Handlers
  const handleCreateWorkspace = useCallback(async () => {
    const name = await askInput('Create New Workspace', 'My Workspace');
    if (name) {
      const ws = await createWorkspace(name);
      if (ws) addToast(`Created "${ws.name}"`, 'success');
    }
  }, [createWorkspace, addToast]);

  const handleDeleteWorkspace = useCallback(async (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    if (ws) {
      const confirmed = await askConfirm('Delete Workspace', `Delete "${ws.name}"? This cannot be undone.`);
      if (confirmed) {
        await deleteWorkspace(id);
        addToast(`Deleted "${ws.name}"`, 'info');
      }
    }
  }, [workspaces, deleteWorkspace, addToast]);

  const handleRenameWorkspace = useCallback(
    async (id: string, name: string, caption: string, description: string) => {
      await renameWorkspace(id, name, caption, description);
    },
    [renameWorkspace]
  );

  const handleAddFiles = useCallback(
    async (workspaceId: string, filePaths: string[]) => {
      try {
        const files = await addFiles(workspaceId, filePaths);
        if (files.length > 0) {
          addToast(`Added ${files.length} file${files.length > 1 ? 's' : ''}`, 'success');
        }
      } catch (err) {
        addToast(`Error adding files: ${err}`, 'error');
      }
    },
    [addFiles, addToast]
  );

  const handleRemoveFile = useCallback(
    async (workspaceId: string, fileId: string) => {
      await removeFile(workspaceId, fileId);
    },
    [removeFile]
  );

  const handleReorderFiles = useCallback(
    async (workspaceId: string, fileIds: string[]) => {
      await reorderFiles(workspaceId, fileIds);
    },
    [reorderFiles]
  );

  // Open entire workspace (all files)
  const handleOpenViewer = useCallback((workspace: Workspace, fileIndex: number = 0) => {
    const latest = workspaces.find((w) => w.id === workspace.id) || workspace;
    if (latest.files.length === 0) {
      addToast('Add some files first!', 'info');
      return;
    }
    setViewerState({ workspace: latest, fileIndex });
  }, [workspaces, addToast]);

  // Open a single file only
  const handleOpenSingleFile = useCallback((workspace: Workspace, fileId: string) => {
    const latest = workspaces.find((w) => w.id === workspace.id) || workspace;
    const file = latest.files.find((f) => f.id === fileId);
    if (!file) return;
    const index = [...latest.files]
      .sort((a, b) => a.sequence_order - b.sequence_order)
      .findIndex((f) => f.id === fileId);
    setViewerState({ workspace: latest, fileIndex: index >= 0 ? index : 0, singleFileId: fileId });
  }, [workspaces]);

  const handleCloseViewer = useCallback(() => {
    setViewerState(null);
  }, []);

  const handleShare = useCallback((workspace: Workspace) => {
    if (workspace.files.length === 0) {
      addToast('Add files before sharing', 'info');
      return;
    }
    setShareTarget(workspace);
  }, [addToast]);

  const handleSetWidgetSize = useCallback(async (id: string, size: WidgetSizeType) => {
    await setWidgetSize(id, size);
  }, [setWidgetSize]);

  const handleTogglePin = useCallback(async (id: string) => {
    await togglePin(id);
  }, [togglePin]);

  const handleToggleFavorite = useCallback(async (id: string) => {
    await toggleFavorite(id);
  }, [toggleFavorite]);

  const handleToggleArchive = useCallback(async (id: string) => {
    await toggleArchive(id);
    addToast('Workspace moved', 'info');
  }, [toggleArchive, addToast]);

  const handleImport = useCallback(async () => {
    const ws = await importWorkspaceFromFile();
    if (ws) {
      addToast(`Imported "${ws.name}"`, 'success');
    }
  }, [importWorkspaceFromFile, addToast]);

  // Filter workspaces based on shelf section
  const getVisibleWorkspaces = (): Workspace[] => {
    switch (shelfSection) {
      case 'favorites':
        return workspaces.filter((w) => w.is_favorited && !w.is_archived);
      case 'recent':
        return [...workspaces]
          .filter((w) => !w.is_archived)
          .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
          .slice(0, 5);
      case 'archive':
        return workspaces.filter((w) => w.is_archived);
      default:
        return workspaces.filter((w) => !w.is_archived);
    }
  };

  // Keyboard shortcuts
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
        e.preventDefault();
        handleCreateWorkspace();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
        e.preventDefault();
        handleImport();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleCreateWorkspace, handleImport]);

  // Listen for deep-link workspace open events (from .docflowlink files)
  React.useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event');
        unlisten = await listen<string>('open-workspace', (event) => {
          const wsId = event.payload;
          const ws = workspaces.find((w) => w.id === wsId);
          if (ws) {
            handleOpenViewer(ws);
            addToast(`Opened "${ws.name}" from shortcut`, 'success');
          } else {
            addToast('Workspace not found — it may have been deleted', 'error');
          }
        });
      } catch {
        // Not in Tauri
      }
    })();
    return () => { unlisten?.(); };
  }, [workspaces, handleOpenViewer, addToast]);

  if (loading) {
    return (
      <div style={{
        height: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: '16px',
        background: 'var(--bg-base)',
      }}>
        <div className="spinner" style={{ width: 32, height: 32 }} />
        <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
          Loading workspaces...
        </span>
      </div>
    );
  }

  return (
    <>
      <Titlebar onNewWorkspace={handleCreateWorkspace} />

      <div className="app-layout">
        <WorkspaceShelf
          workspaces={workspaces}
          isOpen={shelfOpen}
          activeSection={shelfSection}
          onSectionChange={setShelfSection}
          onToggle={() => setShelfOpen(!shelfOpen)}
          onSelectWorkspace={(ws) => handleOpenViewer(ws)}
          onImport={handleImport}
        />

        <Dashboard
          workspaces={getVisibleWorkspaces()}
          onOpenViewer={handleOpenViewer}
          onOpenSingleFile={handleOpenSingleFile}
          onCreateWorkspace={handleCreateWorkspace}
          onDeleteWorkspace={handleDeleteWorkspace}
          onRenameWorkspace={handleRenameWorkspace}
          onAddFiles={handleAddFiles}
          onRemoveFile={handleRemoveFile}
          onReorderFiles={handleReorderFiles}
          onShare={handleShare}
          onTogglePin={handleTogglePin}
          onToggleFavorite={handleToggleFavorite}
          onToggleArchive={handleToggleArchive}
          onSetWidgetSize={handleSetWidgetSize}
          onCreateShortcut={async (id: string) => {
            const path = await createShortcut(id);
            if (path) addToast(`Shortcut created!`, 'success');
          }}
        />
      </div>

      {viewerState && (
        <UnifiedViewer
          workspace={viewerState.workspace}
          initialFileIndex={viewerState.fileIndex}
          singleFileId={viewerState.singleFileId}
          onClose={handleCloseViewer}
        />
      )}

      {shareTarget && (
        <ShareSheet
          workspace={shareTarget}
          onClose={() => setShareTarget(null)}
        />
      )}

      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            {toast.type === 'success' && '✓ '}
            {toast.type === 'error' && '✕ '}
            {toast.type === 'info' && 'ℹ '}
            {toast.message}
          </div>
        ))}
      </div>
    </>
  );
};

export default App;
