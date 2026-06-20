// DocFlow V1 — Tauri IPC Wrappers
// Wraps Tauri invoke calls for the frontend

import { Workspace, WorkspaceFile } from './types';

// Check if we're running inside Tauri
// Tauri v2 uses __TAURI_INTERNALS__, v1 used __TAURI__
const isTauri = () => '__TAURI_INTERNALS__' in window || '__TAURI__' in window;

// Dynamic import for Tauri API
async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri()) {
    console.warn(`[DocFlow IPC] invoke("${command}")`, args ? Object.keys(args) : '(no args)');
    try {
      const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
      const result = await tauriInvoke<T>(command, args);
      console.warn(`[DocFlow IPC] invoke("${command}") → success`);
      return result;
    } catch (err) {
      console.warn(`[DocFlow IPC] invoke("${command}") → ERROR:`, err);
      throw err;
    }
  }
  // Fallback for browser development - use localStorage
  return fallbackInvoke<T>(command, args);
}

// ─── Workspace Commands ───

export async function createWorkspace(name: string, caption: string, color: string): Promise<Workspace> {
  return invoke<Workspace>('create_workspace', { name, caption, color });
}

export async function listWorkspaces(): Promise<Workspace[]> {
  return invoke<Workspace[]>('list_workspaces');
}

export async function deleteWorkspace(id: string): Promise<void> {
  return invoke<void>('delete_workspace', { id });
}

export async function renameWorkspace(
  id: string,
  name: string,
  caption: string,
  description: string
): Promise<void> {
  return invoke<void>('rename_workspace', { id, name, caption, description });
}

export async function updateWidgetPosition(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<void> {
  return invoke<void>('update_widget_position', { id, x, y, width, height });
}

// ─── File Commands ───

export async function addFiles(workspaceId: string, filePaths: string[]): Promise<WorkspaceFile[]> {
  return invoke<WorkspaceFile[]>('add_files', { workspaceId, filePaths });
}

export async function removeFile(workspaceId: string, fileId: string): Promise<void> {
  return invoke<void>('remove_file', { workspaceId, fileId });
}

export async function reorderFiles(workspaceId: string, fileIds: string[]): Promise<void> {
  return invoke<void>('reorder_files', { workspaceId, fileIds });
}

export async function getFileData(fileHash: string): Promise<string> {
  return invoke<string>('get_file_data', { fileHash });
}

// ─── Export Commands ───

export async function exportWorkspace(workspaceId: string, outputPath: string): Promise<string> {
  return invoke<string>('export_workspace', { workspaceId, outputPath });
}

export async function importWorkspace(filePath: string): Promise<Workspace> {
  return invoke<Workspace>('import_workspace', { filePath });
}

// ─── Shortcut Commands ───

export async function createWorkspaceShortcut(workspaceId: string, targetDir: string): Promise<string> {
  return invoke<string>('create_workspace_shortcut', { workspaceId, targetDir });
}

export async function readWorkspaceShortcut(filePath: string): Promise<string> {
  return invoke<string>('read_workspace_shortcut', { filePath });
}

export async function prepareDragShortcut(workspaceId: string): Promise<string> {
  return invoke<string>('prepare_drag_shortcut', { workspaceId });
}

export async function openFolderDialog(): Promise<string | null> {
  if (isTauri()) {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const result = await open({
        directory: true,
        multiple: false,
        title: 'Choose location for workspace shortcut',
      });
      if (result === null || result === undefined) return null;
      if (typeof result === 'string') return result;
      if (Array.isArray(result) && (result as any[]).length > 0) {
        const f = result[0];
        return typeof f === 'string' ? f : (f as any).path || String(f);
      }
      return null;
    } catch (err) {
      console.warn('[DocFlow] Folder dialog error:', err);
      return null;
    }
  }
  return null;
}

// ─── Widget Commands ───

export async function setWidgetSize(id: string, size: string): Promise<void> {
  return invoke<void>('set_widget_size', { id, size });
}

export async function togglePin(id: string, pinned: boolean): Promise<void> {
  return invoke<void>('toggle_pin', { id, pinned });
}

export async function toggleFavorite(id: string, favorited: boolean): Promise<void> {
  return invoke<void>('toggle_favorite', { id, favorited });
}

export async function toggleArchive(id: string, archived: boolean): Promise<void> {
  return invoke<void>('toggle_archive', { id, archived });
}

// ─── Import Dialog ───

export async function openImportDialog(): Promise<string | null> {
  if (isTauri()) {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const result = await open({
        multiple: false,
        title: 'Import DocFlow Workspace',
        filters: [
          { name: 'DocFlow Package', extensions: ['docflow'] },
          { name: 'ZIP Archive', extensions: ['zip'] },
        ],
      });
      if (result === null || result === undefined) return null;
      if (typeof result === 'string') return result;
      if (Array.isArray(result) && (result as any[]).length > 0) {
        const f = result[0];
        return typeof f === 'string' ? f : (f as any).path || String(f);
      }
      return null;
    } catch (err) {
      console.warn('[DocFlow] Import dialog error:', err);
      return null;
    }
  }
  return null;
}

// ─── Dialog Helpers ───

export async function openFileDialog(): Promise<string[] | null> {
  if (isTauri()) {
    try {
      console.warn('[DocFlow] Importing dialog plugin...');
      const { open } = await import('@tauri-apps/plugin-dialog');
      console.warn('[DocFlow] Opening file dialog...');
      const result = await open({
        multiple: true,
        title: 'Select files to add',
        filters: [
          {
            name: 'Documents',
            extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'],
          },
          {
            name: 'All Files',
            extensions: ['*'],
          },
        ],
      });
      console.warn('[DocFlow] Dialog result type:', typeof result, 'value:', result);

      if (result === null || result === undefined) return null;

      // Tauri v2 dialog returns string | string[] | null
      if (typeof result === 'string') {
        return [result];
      }

      if (Array.isArray(result)) {
        // Each item could be a string or an object with a .path property
        return result.map((f: any) => {
          if (typeof f === 'string') return f;
          if (f && typeof f === 'object' && f.path) return f.path;
          return String(f);
        }).filter(Boolean);
      }

      console.warn('[DocFlow] Unexpected dialog result format:', result);
      return null;
    } catch (err) {
      console.warn('[DocFlow] File dialog error:', err);
      throw err;
    }
  }
  console.warn('[DocFlow] Not in Tauri, returning null');
  return null;
}

export async function saveFileDialog(defaultName: string): Promise<string | null> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const result = await save({
      defaultPath: defaultName,
      filters: [
        { name: 'DocFlow Package', extensions: ['docflow'] },
        { name: 'ZIP Archive', extensions: ['zip'] },
      ],
    });
    return result;
  }
  return null;
}

// ─── Fallback for Browser Development ───

let localWorkspaces: Workspace[] = [];
let fileCounter = 0;

function generateId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
}

function loadLocalData(): void {
  try {
    const saved = localStorage.getItem('docflow_workspaces');
    if (saved) {
      localWorkspaces = JSON.parse(saved);
    }
  } catch {
    localWorkspaces = [];
  }
}

function saveLocalData(): void {
  localStorage.setItem('docflow_workspaces', JSON.stringify(localWorkspaces));
}

async function fallbackInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  loadLocalData();

  switch (command) {
    case 'create_workspace': {
      const ws: Workspace = {
        id: generateId(),
        name: (args?.name as string) || 'New Workspace',
        caption: (args?.caption as string) || '',
        description: '',
        color: (args?.color as string) || '#6366f1',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        position_x: 50 + Math.random() * 200,
        position_y: 50 + Math.random() * 200,
        width: 340,
        height: 400,
        widget_size: 'medium' as const,
        is_pinned: false,
        is_favorited: false,
        is_archived: false,
        files: [],
      };
      localWorkspaces.push(ws);
      saveLocalData();
      return ws as T;
    }

    case 'list_workspaces':
      return localWorkspaces as T;

    case 'delete_workspace': {
      localWorkspaces = localWorkspaces.filter((w) => w.id !== args?.id);
      saveLocalData();
      return undefined as T;
    }

    case 'rename_workspace': {
      const ws = localWorkspaces.find((w) => w.id === args?.id);
      if (ws) {
        ws.name = (args?.name as string) || ws.name;
        ws.caption = (args?.caption as string) || ws.caption;
        ws.description = (args?.description as string) || ws.description;
        ws.updated_at = new Date().toISOString();
        saveLocalData();
      }
      return undefined as T;
    }

    case 'update_widget_position': {
      const ws = localWorkspaces.find((w) => w.id === args?.id);
      if (ws) {
        ws.position_x = (args?.x as number) ?? ws.position_x;
        ws.position_y = (args?.y as number) ?? ws.position_y;
        ws.width = (args?.width as number) ?? ws.width;
        ws.height = (args?.height as number) ?? ws.height;
        saveLocalData();
      }
      return undefined as T;
    }

    case 'add_files': {
      // In browser mode, we create fake file entries
      const ws = localWorkspaces.find((w) => w.id === args?.workspaceId);
      if (ws) {
        const paths = (args?.filePaths as string[]) || [];
        const newFiles: WorkspaceFile[] = paths.map((p, i) => {
          const name = p.split('/').pop() || `file_${++fileCounter}`;
          const ext = name.split('.').pop()?.toLowerCase() || '';
          let fileType: string = 'unknown';
          if (ext === 'pdf') fileType = 'pdf';
          else if (['doc', 'docx'].includes(ext)) fileType = 'docx';
          else if (['xls', 'xlsx', 'csv'].includes(ext)) fileType = 'xlsx';
          else if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) fileType = 'image';

          return {
            id: generateId(),
            workspace_id: ws.id,
            file_hash: generateId(),
            original_name: name,
            file_type: fileType as any,
            sequence_order: ws.files.length + i + 1,
            storage_mode: 'copy' as const,
            original_path: p,
            file_size: Math.floor(Math.random() * 5000000),
            mime_type: '',
          };
        });
        ws.files.push(...newFiles);
        ws.updated_at = new Date().toISOString();
        saveLocalData();
        return newFiles as T;
      }
      return [] as T;
    }

    case 'remove_file': {
      const ws = localWorkspaces.find((w) => w.id === args?.workspaceId);
      if (ws) {
        ws.files = ws.files.filter((f) => f.id !== args?.fileId);
        ws.files.forEach((f, i) => (f.sequence_order = i + 1));
        ws.updated_at = new Date().toISOString();
        saveLocalData();
      }
      return undefined as T;
    }

    case 'reorder_files': {
      const ws = localWorkspaces.find((w) => w.id === args?.workspaceId);
      if (ws) {
        const ids = (args?.fileIds as string[]) || [];
        const newFiles: WorkspaceFile[] = [];
        ids.forEach((id, i) => {
          const f = ws.files.find((file) => file.id === id);
          if (f) {
            f.sequence_order = i + 1;
            newFiles.push(f);
          }
        });
        ws.files = newFiles;
        saveLocalData();
      }
      return undefined as T;
    }

    case 'get_file_data':
      // Return empty base64 in browser mode
      return '' as T;

    case 'export_workspace':
      return 'exported' as T;

    case 'import_workspace':
      return localWorkspaces[0] as T;

    default:
      throw new Error(`Unknown command: ${command}`);
  }
}
