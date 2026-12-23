# DocFlow — Features & Known Issues

Status derived directly from the current codebase. Items marked *(runtime test pending)* compile cleanly (`npm run build` / `cargo check`) but have not yet been manually verified in the rebuilt macOS `.app`.

## Implemented Features

### Workspaces & File Management
- Create, rename (double-click card title or context menu → Rename), and delete workspaces via theme-aware React modals (proper Cancel/Delete and Create labels).
- Add files via native macOS file picker (`@tauri-apps/plugin-dialog`) with error propagation.
- Duplicate file detection before adding: checks existing workspace files by **case-insensitive filename OR SHA-256 content hash** (`check_duplicate_files`) and detects duplicates selected twice in the same batch; prompts user with **Skip** / **Add Anyway**.
- Remove files and reorder files both on the dashboard **WorkspaceCard** and inside the open **UnifiedViewer Navigator** (`@dnd-kit`), synced live to SQLite.
- Content-addressed deduplicated storage in SQLite (`file_store` keyed by SHA-256) with automatic orphan cleanup on file/workspace deletion.
- Keyboard shortcuts: `Cmd/Ctrl + N` (new workspace), `Cmd/Ctrl + I` (import workspace).

### Unified Viewer & Renderers
- Single-file view when clicking a file row (`singleFileId` mode, hides sidebar, displays filename in header).
- Full workspace continuous scroll view when clicking Open / eye icon or selecting a workspace from the Shelf.
- Sortable Navigator sidebar (`ViewerSidebar`) with active-section tracking, jump-to-section, and `Shift + Left/Right` navigation (keeps active highlight on the same file when reordering).
- Presentation mode (`Present` button; navigate with arrow keys, `Esc` to exit).
- Windowed lazy loader (`useLazyLoader`): loads current, previous, and next files; unloads distant byte buffers outside `[activeIndex - 2, activeIndex + 2]` when `files.length > 5`.
- Client-side renderers: PDF (local bundled `pdf.worker.min.mjs`), XLSX/XLS/CSV (multi-sheet tabs), DOCX (Mammoth HTML), Images (click-to-zoom fullscreen overlay).

### Desktop Widgets & Shelf
- Small / Medium / Large widget size presets persisted in SQLite (`set_widget_size`).
- Drag-to-reorder workspace cards via card grip handle (`Dashboard.tsx`), persisted in `localStorage` (`docflow-workspace-order`).
- Pin workspaces (`is_pinned`; pinned sort first), Favorites (`is_favorited`), and Archive (`is_archived`).
- Collapsible `WorkspaceShelf` sidebar with **Desktop**, **Favorites**, **Recent** (top 5 by `updated_at`), and **Archive** sections plus Import button.
- Custom context menu on workspace cards (Open Workspace, Rename, Add Files, Pin, Favorite, Share/Export, Save Shortcut to Finder, Archive, Delete).

### Sharing, Export/Import & Shortcuts
- Export `.docflow` package (`manifest.json` + deduplicated `files/{hash}` blobs), preserving file order and honoring the `includeMetadata` toggle for caption/description.
- Export files-only `.zip` archive using original filenames (with collision disambiguation like `name (2).pdf`), with no `manifest.json` or metadata.
- Import `.docflow` / `.zip` packages containing `manifest.json` via Shelf button or `Cmd/Ctrl + I`.
- Create `.docflowlink` workspace shortcut files via folder picker (`create_workspace_shortcut`).
- Handle `.docflowlink` opening via macOS `RunEvent::Opened { urls }` and CLI args, with `PendingWorkspace` cold-launch queueing and warm-launch focus/emit *(runtime test pending on rebuilt `.app`)*.

### UI & Theming
- Frameless, transparent, shadowed macOS-style window with rounded corners (`.app-shell`, drops rounding when maximized).
- Automatic system Dark/Light mode detection (`prefers-color-scheme`) with live OS-change tracking and manual toggle override (`src/lib/theme.tsx`).
- macOS-native neutral grays and system blue accent (`#007aff` light / `#0a84ff` dark).
- Outline SVG icon system (`src/components/Icons.tsx`) replacing emojis across the entire `src/` UI.
- Theme-aware React dialogs and toast notifications.

## Incomplete / Deferred Features
- **Linked file mode (`storage_mode = 'link'`):** DB column exists, but `db::add_file` hardcodes `'copy'`; no UI or backend support for linked references.
- **Missing file detection (`[Locate]`, `[Replace]`, `[Remove]`):** Not implemented.
- **Free corner-drag widget resizing / free canvas positioning:** `position_x`, `position_y`, `width`, `height` DB columns and `update_widget_position` IPC command exist, but are never called by any UI component.
- **Separate "Move to Shelf" vs "On Desktop" state:** Shelf sections are filtered views of all workspaces rather than a distinct location flag.
- **Direct OS / WhatsApp / AirDrop share sheet:** Only exports `.docflow` or `.zip` files to disk.
- **Extended file type renderers:** `src-tauri/src/file_manager.rs` detects `pptx`, `text`, `csv`, `json`, `xml`, `html`, and `archive`, but `src/lib/types.ts` only defines `'pdf' | 'docx' | 'xlsx' | 'image' | 'unknown'` and `UnifiedViewer.tsx` only renders `pdf`, `docx`, `xlsx`, and `image`.
- **SwiftUI frontend:** Not built; frontend is React + TypeScript inside Tauri WebView.
- **Production `.dmg` / updated `.app` bundle & updater:** `src-tauri/target/release/bundle/` has no current release built from the latest commits, and no auto-updater plugin is configured.

## Known Bugs & Technical Debt
1. **PDF cMaps require internet:** `src/renderers/PdfRenderer.tsx` sets `cMapUrl` to `cdn.jsdelivr.net`, so PDFs using non-bundled CJK/special character maps may fail offline.
2. **Finder drag-in & drag-out need macOS runtime verification:**
   - Dragging files from Finder onto `WorkspaceCard` uses DOM `onDrop` and `file.path`, which may be unavailable in Tauri v2 WebKit without native `onDragDropEvent`.
   - Dragging the shortcut link button out to Finder uses pre-prepared `file://` URI data via `text/uri-list` / `DownloadURL`, which WebKit may restrict depending on macOS version.
3. **`.docflowlink` Finder double-click needs rebuilt `.app`:** macOS dispatches `RunEvent::Opened` to the installed/bundled `.app`, not a dev server; verify after running `tauri build`.
4. **Object URL leak in `ImageRenderer.tsx`:** `URL.createObjectURL(blob)` is created inside `useMemo` without calling `URL.revokeObjectURL` on cleanup.
5. **Silent render errors for non-PDF files:** `UnifiedViewer.tsx` does not pass `onError` handlers to `PdfRenderer`, `ImageRenderer`, `ExcelRenderer`, or `DocxRenderer` (only `PdfRenderer` displays its own local error banner).
6. **Unsanitized DOCX HTML:** `DocxRenderer.tsx` passes Mammoth's output directly to `dangerouslySetInnerHTML`.
7. **Incomplete browser-only fallback in `src/lib/ipc.ts`:** `fallbackInvoke` throws `Unknown command` for widget/shelf/shortcut commands (`set_widget_size`, `toggle_pin`, `toggle_favorite`, `toggle_archive`, `create_workspace_shortcut`, `read_workspace_shortcut`, `prepare_drag_shortcut`, `update_widget_position`).
8. **Unused code / minor inconsistencies:**
   - `src/components/FileRow.tsx` is unused.
   - `react-icons` in `package.json` is unused (replaced by `src/components/Icons.tsx`).
   - Default fallback workspace color is still `#6366f1` in `src-tauri/src/commands.rs`, `src/lib/ipc.ts`, and `WORKSPACE_COLORS` in `src/lib/types.ts`.
   - `src-tauri/src/export.rs` `import_workspace` inserts files in `manifest.files` array order without sorting by `sequence_order` first.
   - Large files are stored as SQLite BLOBs and transferred base64-encoded over IPC (`get_file_data`), which increases memory overhead on very large files.
   - `src-tauri/src/commands.rs` `create_workspace_shortcut` writes `.docflowlink` JSON referencing the local `workspace_id`, so shortcuts are machine-local (not portable packages like `.docflow`).
   - Debug `console.warn` logs remain in `src/lib/ipc.ts` and `src/renderers/PdfRenderer.tsx`.
   - `src-tauri/Cargo.toml` / `package.json` have version mismatch (`0.1.0` vs `0.0.0`).
