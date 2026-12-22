// DocFlow V1 — useWorkspaces Hook
import { useState, useEffect, useCallback } from 'react';
import { Workspace, WORKSPACE_COLORS, WidgetSizeType } from '../lib/types';
import * as ipc from '../lib/ipc';

export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await ipc.listWorkspaces();
      setWorkspaces(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspaces');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createWorkspace = useCallback(async (name: string, caption: string = '') => {
    const color = WORKSPACE_COLORS[Math.floor(Math.random() * WORKSPACE_COLORS.length)];
    try {
      const ws = await ipc.createWorkspace(name, caption, color);
      setWorkspaces((prev) => [...prev, ws]);
      return ws;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace');
      return null;
    }
  }, []);

  const deleteWorkspace = useCallback(async (id: string) => {
    try {
      await ipc.deleteWorkspace(id);
      setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete workspace');
    }
  }, []);

  const renameWorkspace = useCallback(
    async (id: string, name: string, caption: string, description: string) => {
      try {
        await ipc.renameWorkspace(id, name, caption, description);
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === id ? { ...w, name, caption, description, updated_at: new Date().toISOString() } : w
          )
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to rename workspace');
      }
    },
    []
  );

  const addFiles = useCallback(async (workspaceId: string, filePaths: string[]) => {
    if (filePaths.length === 0) return [];

    try {
      const newFiles = await ipc.addFiles(workspaceId, filePaths);
      if (newFiles.length === 0) {
        throw new Error('No files were added. Check that the files exist and are readable.');
      }
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === workspaceId
            ? { ...w, files: [...w.files, ...newFiles], updated_at: new Date().toISOString() }
            : w
        )
      );
      return newFiles;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add files';
      setError(message);
      throw err;
    }
  }, []);

  const removeFile = useCallback(async (workspaceId: string, fileId: string) => {
    try {
      await ipc.removeFile(workspaceId, fileId);
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === workspaceId
            ? {
                ...w,
                files: w.files
                  .filter((f) => f.id !== fileId)
                  .map((f, i) => ({ ...f, sequence_order: i + 1 })),
                updated_at: new Date().toISOString(),
              }
            : w
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove file');
    }
  }, []);

  const reorderFiles = useCallback(async (workspaceId: string, fileIds: string[]) => {
    try {
      await ipc.reorderFiles(workspaceId, fileIds);
      setWorkspaces((prev) =>
        prev.map((w) => {
          if (w.id !== workspaceId) return w;
          const reordered = fileIds
            .map((id, i) => {
              const file = w.files.find((f) => f.id === id);
              return file ? { ...file, sequence_order: i + 1 } : null;
            })
            .filter(Boolean) as typeof w.files;
          return { ...w, files: reordered, updated_at: new Date().toISOString() };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder files');
    }
  }, []);

  const updateWidgetPosition = useCallback(
    async (id: string, x: number, y: number, width: number, height: number) => {
      try {
        await ipc.updateWidgetPosition(id, x, y, width, height);
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === id ? { ...w, position_x: x, position_y: y, width, height } : w
          )
        );
      } catch {
        // Silent fail for position updates
      }
    },
    []
  );

  // ─── New Widget/Shelf Actions ───

  const setWidgetSize = useCallback(async (id: string, size: WidgetSizeType) => {
    try {
      await ipc.setWidgetSize(id, size);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, widget_size: size } : w))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resize widget');
    }
  }, []);

  const togglePin = useCallback(async (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    if (!ws) return;
    const newVal = !ws.is_pinned;
    try {
      await ipc.togglePin(id, newVal);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, is_pinned: newVal } : w))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle pin');
    }
  }, [workspaces]);

  const toggleFavorite = useCallback(async (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    if (!ws) return;
    const newVal = !ws.is_favorited;
    try {
      await ipc.toggleFavorite(id, newVal);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, is_favorited: newVal } : w))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle favorite');
    }
  }, [workspaces]);

  const toggleArchive = useCallback(async (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    if (!ws) return;
    const newVal = !ws.is_archived;
    try {
      await ipc.toggleArchive(id, newVal);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, is_archived: newVal } : w))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle archive');
    }
  }, [workspaces]);

  const importWorkspaceFromFile = useCallback(async () => {
    try {
      const filePath = await ipc.openImportDialog();
      if (!filePath) return null;
      const ws = await ipc.importWorkspace(filePath);
      setWorkspaces((prev) => [...prev, ws]);
      return ws;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import workspace');
      return null;
    }
  }, []);

  const createShortcut = useCallback(async (workspaceId: string): Promise<string | null> => {
    try {
      const targetDir = await ipc.openFolderDialog();
      if (!targetDir) return null;
      const shortcutPath = await ipc.createWorkspaceShortcut(workspaceId, targetDir);
      return shortcutPath;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create shortcut');
      return null;
    }
  }, []);

  return {
    workspaces,
    loading,
    error,
    refresh,
    createWorkspace,
    deleteWorkspace,
    renameWorkspace,
    addFiles,
    removeFile,
    reorderFiles,
    updateWidgetPosition,
    setWidgetSize,
    togglePin,
    toggleFavorite,
    toggleArchive,
    importWorkspaceFromFile,
    createShortcut,
  };
}
