// DocFlow V1 — Main Application
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Workspace, WidgetSizeType } from './lib/types';
import { useWorkspaces } from './hooks/useWorkspaces';
import { checkDuplicateFiles, takePendingWorkspace } from './lib/ipc';
import { Titlebar } from './components/Titlebar';
import { Dashboard } from './components/Dashboard';
import { UnifiedViewer } from './components/UnifiedViewer';
import { ShareSheet } from './components/ShareSheet';
import { WorkspaceShelf, ShelfSection } from './components/WorkspaceShelf';
import { CheckIcon, InfoIcon, XIcon } from './components/Icons';

// Toast notification
interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  resolve: (value: boolean) => void;
}

interface InputDialogState {
  title: string;
  defaultValue: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
}

const App: React.FC = () => {
  const {
    workspaces,
    loading,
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

  // Keep latest workspaces available inside async event listeners without re-subscribing
  const workspacesRef = useRef<Workspace[]>(workspaces);
  workspacesRef.current = workspaces;

  // View state
  const [viewerState, setViewerState] = useState<{
    workspace: Workspace;
    fileIndex: number;
    singleFileId?: string;
  } | null>(null);

  const [shareTarget, setShareTarget] = useState<Workspace | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [shelfOpen, setShelfOpen] = useState(true);
  const [shelfSection, setShelfSection] = useState<ShelfSection>('all');

  // Theme-aware React modal state (replaces innerHTML dialogs)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [inputDialog, setInputDialog] = useState<InputDialogState | null>(null);
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCheckedRef = useRef(false);

  const askConfirm = useCallback(
    (opts: {
      title: string;
      message: string;
      confirmLabel?: string;
      cancelLabel?: string;
      destructive?: boolean;
    }): Promise<boolean> => {
      return new Promise((resolve) => {
        setConfirmDialog({
          title: opts.title,
          message: opts.message,
          confirmLabel: opts.confirmLabel ?? 'Confirm',
          cancelLabel: opts.cancelLabel ?? 'Cancel',
          destructive: opts.destructive,
          resolve,
        });
      });
    },
    []
  );

  const askInput = useCallback(
    (opts: { title: string; defaultValue?: string; confirmLabel?: string }): Promise<string | null> => {
      const defaultVal = opts.defaultValue ?? '';
      setInputValue(defaultVal);
      return new Promise((resolve) => {
        setInputDialog({
          title: opts.title,
          defaultValue: defaultVal,
          confirmLabel: opts.confirmLabel ?? 'Create',
          resolve,
        });
      });
    },
    []
  );

  const closeConfirm = useCallback((result: boolean) => {
    setConfirmDialog((current) => {
      current?.resolve(result);
      return null;
    });
  }, []);

  const closeInput = useCallback((result: string | null) => {
    setInputDialog((current) => {
      current?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (inputDialog && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [inputDialog]);

  // Properly scoped Escape / Enter handling for active dialogs
  useEffect(() => {
    if (!confirmDialog && !inputDialog) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (inputDialog) closeInput(null);
        else if (confirmDialog) closeConfirm(false);
      } else if (e.key === 'Enter' && confirmDialog && !inputDialog) {
        e.preventDefault();
        closeConfirm(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog, inputDialog, closeConfirm, closeInput]);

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
    const name = await askInput({
      title: 'Create New Workspace',
      defaultValue: 'My Workspace',
      confirmLabel: 'Create',
    });
    if (name) {
      const ws = await createWorkspace(name);
      if (ws) addToast(`Created "${ws.name}"`, 'success');
    }
  }, [askInput, createWorkspace, addToast]);

  const handleDeleteWorkspace = useCallback(
    async (id: string) => {
      const ws = workspacesRef.current.find((w) => w.id === id);
      if (!ws) return;
      const confirmed = await askConfirm({
        title: 'Delete Workspace',
        message: `Delete "${ws.name}" and its references? This cannot be undone.`,
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        destructive: true,
      });
      if (confirmed) {
        await deleteWorkspace(id);
        addToast(`Deleted "${ws.name}"`, 'info');
      }
    },
    [askConfirm, deleteWorkspace, addToast]
  );

  const handleRenameWorkspace = useCallback(
    async (id: string, name: string, caption: string, description: string) => {
      await renameWorkspace(id, name, caption, description);
      addToast(`Renamed to "${name}"`, 'success');
    },
    [renameWorkspace, addToast]
  );

  const handleAddFiles = useCallback(
    async (workspaceId: string, filePaths: string[]) => {
      const ws = workspacesRef.current.find((w) => w.id === workspaceId);
      if (!ws) return;

      // Check existing workspace files by filename OR SHA-256 content hash
      let duplicateMap = new Map<string, { matched_name: string; match_type: string }>();
      try {
        const matches = await checkDuplicateFiles(workspaceId, filePaths);
        for (const m of matches) {
          duplicateMap.set(m.path, {
            matched_name: m.matched_name,
            match_type: m.match_type,
          });
        }
      } catch (err) {
        console.warn('[DocFlow] Hash duplicate check fell back to filename:', err);
        for (const fp of filePaths) {
          const name = fp.split(/[\\/]/).pop() ?? fp;
          const hit = ws.files.find((f) => f.original_name.toLowerCase() === name.toLowerCase());
          if (hit) {
            duplicateMap.set(fp, { matched_name: hit.original_name, match_type: 'name' });
          }
        }
      }

      const filesToAdd: string[] = [];
      const seenInBatch = new Set<string>();

      for (const fp of filePaths) {
        const name = fp.split(/[\\/]/).pop() ?? fp;
        const lowerName = name.toLowerCase();
        const existingHit = duplicateMap.get(fp);
        const batchDuplicate = seenInBatch.has(lowerName);

        if (existingHit || batchDuplicate) {
          const reason = batchDuplicate
            ? `"${name}" was selected more than once in this batch. Add another copy?`
            : existingHit?.match_type === 'content'
              ? `"${name}" has the exact same content as "${existingHit.matched_name}" in this workspace. Add another copy?`
              : `"${name}" already exists in this workspace. Add another copy?`;

          const shouldAdd = await askConfirm({
            title: 'Duplicate File',
            message: reason,
            confirmLabel: 'Add Anyway',
            cancelLabel: 'Skip',
          });
          if (!shouldAdd) continue;
        }

        seenInBatch.add(lowerName);
        filesToAdd.push(fp);
      }

      if (filesToAdd.length === 0) {
        addToast('No new files were added.', 'info');
        return;
      }

      try {
        const added = await addFiles(workspaceId, filesToAdd);
        if (added.length > 0) {
          addToast(`Added ${added.length} file${added.length > 1 ? 's' : ''}`, 'success');
        }
      } catch (err) {
        addToast(`Error adding files: ${err}`, 'error');
      }
    },
    [addFiles, addToast, askConfirm]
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
  const handleOpenViewer = useCallback(
    (workspace: Workspace, fileIndex: number = 0) => {
      const latest = workspacesRef.current.find((w) => w.id === workspace.id) || workspace;
      if (latest.files.length === 0) {
        addToast('Add some files first!', 'info');
        return;
      }
      setViewerState({ workspace: latest, fileIndex });
    },
    [addToast]
  );

  // Open a workspace by ID (used by .docflowlink shortcuts & macOS RunEvent::Opened)
  const openWorkspaceById = useCallback(
    (wsId: string) => {
      const ws = workspacesRef.current.find((w) => w.id === wsId);
      if (!ws) {
        addToast('Workspace not found — it may have been deleted', 'error');
        return;
      }
      if (ws.files.length === 0) {
        addToast(`Opened "${ws.name}" — add some files first`, 'info');
        return;
      }
      setViewerState({ workspace: ws, fileIndex: 0 });
      addToast(`Opened "${ws.name}" from shortcut`, 'success');
    },
    [addToast]
  );

  // Open a single file only
  const handleOpenSingleFile = useCallback((workspace: Workspace, fileId: string) => {
    const latest = workspacesRef.current.find((w) => w.id === workspace.id) || workspace;
    const file = latest.files.find((f) => f.id === fileId);
    if (!file) return;
    const index = [...latest.files]
      .sort((a, b) => a.sequence_order - b.sequence_order)
      .findIndex((f) => f.id === fileId);
    setViewerState({ workspace: latest, fileIndex: index >= 0 ? index : 0, singleFileId: fileId });
  }, []);

  const handleCloseViewer = useCallback(() => {
    setViewerState(null);
  }, []);

  const handleShare = useCallback(
    (workspace: Workspace) => {
      if (workspace.files.length === 0) {
        addToast('Add files before sharing', 'info');
        return;
      }
      setShareTarget(workspace);
    },
    [addToast]
  );

  const handleSetWidgetSize = useCallback(
    async (id: string, size: WidgetSizeType) => {
      await setWidgetSize(id, size);
    },
    [setWidgetSize]
  );

  const handleTogglePin = useCallback(
    async (id: string) => {
      await togglePin(id);
    },
    [togglePin]
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      await toggleFavorite(id);
    },
    [toggleFavorite]
  );

  const handleToggleArchive = useCallback(
    async (id: string) => {
      await toggleArchive(id);
      addToast('Workspace moved', 'info');
    },
    [toggleArchive, addToast]
  );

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
  useEffect(() => {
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

  // Drop rounded corners when the window is maximized (macOS behavior)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        const syncMaximized = async () => {
          const maximized = await win.isMaximized();
          document.documentElement.classList.toggle('window-maximized', maximized);
        };
        await syncMaximized();
        unlisten = await win.onResized(syncMaximized);
      } catch {
        // Not in Tauri — keep rounded corners in browser
      }
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  // Warm-launch listener for .docflowlink files (subscribed once)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event');
        unlisten = await listen<string>('open-workspace', (event) => {
          if (!loading) {
            openWorkspaceById(event.payload);
          }
        });
      } catch {
        // Not in Tauri
      }
    })();
    return () => {
      unlisten?.();
    };
  }, [loading, openWorkspaceById]);

  // Cold-launch pickup for any .docflowlink opened before workspaces finished loading
  useEffect(() => {
    if (loading || pendingCheckedRef.current) return;
    pendingCheckedRef.current = true;
    (async () => {
      try {
        const pendingId = await takePendingWorkspace();
        if (pendingId) {
          openWorkspaceById(pendingId);
        }
      } catch {
        // Ignore when not in Tauri
      }
    })();
  }, [loading, openWorkspaceById]);

  if (loading) {
    return (
      <div className="app-shell">
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            background: 'var(--bg-base)',
          }}
        >
          <div className="spinner" style={{ width: 32, height: 32 }} />
          <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
            Loading workspaces...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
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
            if (path) addToast('Shortcut saved to Finder', 'success');
          }}
        />
      </div>

      {viewerState && (
        <UnifiedViewer
          workspace={
            workspaces.find((w) => w.id === viewerState.workspace.id) ||
            viewerState.workspace
          }
          initialFileIndex={viewerState.fileIndex}
          singleFileId={viewerState.singleFileId}
          onClose={handleCloseViewer}
          onReorderFiles={handleReorderFiles}
        />
      )}

      {shareTarget && (
        <ShareSheet
          workspace={shareTarget}
          onClose={() => setShareTarget(null)}
        />
      )}

      {/* Theme-aware Input Modal */}
      {inputDialog && (
        <div className="modal-overlay" onClick={() => closeInput(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="modal-title">{inputDialog.title}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                closeInput(inputValue.trim() || null);
              }}
            >
              <input
                ref={inputRef}
                type="text"
                className="modal-input"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
              />
              <div className="modal-actions">
                <button type="button" className="btn" onClick={() => closeInput(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {inputDialog.confirmLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Theme-aware Confirm Modal */}
      {confirmDialog && (
        <div className="modal-overlay" onClick={() => closeConfirm(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="modal-title">{confirmDialog.title}</h3>
            <p className="modal-message">{confirmDialog.message}</p>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => closeConfirm(false)}>
                {confirmDialog.cancelLabel}
              </button>
              <button
                type="button"
                className={`btn ${confirmDialog.destructive ? 'btn-destructive' : 'btn-primary'}`}
                onClick={() => closeConfirm(true)}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <span className="toast-icon">
              {toast.type === 'success' && <CheckIcon size={14} />}
              {toast.type === 'error' && <XIcon size={14} />}
              {toast.type === 'info' && <InfoIcon size={14} />}
            </span>
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
