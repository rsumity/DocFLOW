// DocFlow V1 — Core Type Definitions

export type FileType = 'pdf' | 'docx' | 'xlsx' | 'image' | 'unknown';
export type StorageMode = 'copy' | 'link';
export type WidgetSizeType = 'small' | 'medium' | 'large';

export interface WorkspaceFile {
  id: string;
  workspace_id: string;
  file_hash: string;
  original_name: string;
  file_type: FileType;
  sequence_order: number;
  storage_mode: StorageMode;
  original_path: string;
  file_size: number;
  mime_type: string;
}

export interface Workspace {
  id: string;
  name: string;
  caption: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  widget_size: WidgetSizeType;
  is_pinned: boolean;
  is_favorited: boolean;
  is_archived: boolean;
  files: WorkspaceFile[];
}

export interface WidgetSize {
  width: number;
  height: number;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

export interface ViewerState {
  workspace: Workspace | null;
  currentFileIndex: number;
  isPresenting: boolean;
  isSidebarOpen: boolean;
}

export interface ShareOptions {
  includeMetadata: boolean;
  format: 'docflow' | 'zip';
}

export interface RendererProps {
  fileData: Uint8Array;
  fileName: string;
  onLoad?: () => void;
  onError?: (error: string) => void;
}

export const FILE_TYPE_COLORS: Record<FileType, string> = {
  pdf: '#ef4444',
  docx: '#3b82f6',
  xlsx: '#22c55e',
  image: '#a855f7',
  unknown: '#6b7280',
};

export const FILE_TYPE_LABELS: Record<FileType, string> = {
  pdf: 'PDF',
  docx: 'DOC',
  xlsx: 'XLS',
  image: 'IMG',
  unknown: '???',
};

export const WORKSPACE_COLORS = [
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f43f5e', // rose
  '#f97316', // orange
  '#eab308', // yellow
  '#22c55e', // green
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#64748b', // slate
];

export function detectFileType(filename: string): FileType {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'pdf';
  if (['doc', 'docx'].includes(ext)) return 'docx';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'xlsx';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image';
  return 'unknown';
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    csv: 'text/csv',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    svg: 'image/svg+xml',
  };
  return mimeMap[ext] || 'application/octet-stream';
}
