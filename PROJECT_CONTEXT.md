# DocFlow — Project Context

## Purpose
DocFlow is a local-first **macOS desktop workspace app** that replaces deep folder browsing with ordered, captioned bundles ("workspaces") of mixed documents (PDF, DOCX, XLSX, images). Users can open a single file directly or view the entire workspace as one continuous document with lazy loading, reorder files from either the dashboard card or the viewer Navigator, organize workspaces in a collapsible Shelf, and export/share bundles or create `.docflowlink` Finder shortcuts.

## Tech Stack
- **Desktop Shell:** Tauri v2 (`tauri = "2"`), Rust edition 2021 (MSRV `1.77.2`)
- **Tauri Plugins:** `tauri-plugin-dialog`, `tauri-plugin-fs`, `tauri-plugin-opener`, `tauri-plugin-shell`
- **Frontend:** React `19.2.6`, TypeScript `~6.0.2`, Vite `8.0.12`
- **Drag & Drop:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Document Rendering (client-side):**
  - PDF: `pdfjs-dist` (`^6.0.227`, worker bundled locally via Vite `?url` import)
  - XLSX / XLS / CSV: `xlsx` (`^0.18.5`, SheetJS)
  - DOCX / DOC: `mammoth` (`^1.12.0`)
  - Images: native `<img>` via Blob object URLs
- **Icons & Styling:** Custom inline SVG icon set (`src/components/Icons.tsx`, note: `react-icons` is listed in `package.json` but unused), plain CSS with custom properties (`src/index.css`, `src/theme.css`).
- **Database:** Local SQLite via `rusqlite` (`0.31`, `bundled` feature, WAL mode, foreign keys enabled).
- **Other Rust Crates:** `serde`, `serde_json`, `sha2`, `hex`, `zip` (`0.6`), `uuid` (`v4`), `base64` (`0.21`), `chrono`, `log`.

## Architecture
```text
React UI (src/)
  ├── App.tsx (state orchestration, theme-aware modals, deep-link listener, toasts)
  ├── Hooks: useWorkspaces (CRUD/order/flags), useLazyLoader (windowed file loading)
  ├── Components: Titlebar, WorkspaceShelf, Dashboard, WorkspaceCard,
  │               UnifiedViewer, ViewerSidebar, ShareSheet, Icons
  ├── Renderers: PdfRenderer, ExcelRenderer, DocxRenderer, ImageRenderer
  └── IPC Layer: src/lib/ipc.ts (Tauri invoke wrappers + partial localStorage fallback)
          │
          │  Tauri IPC (@tauri-apps/api/core invoke + events)
          ▼
Rust Core (src-tauri/src/)
  ├── lib.rs          (app setup, DB init, PendingWorkspace, RunEvent::Opened, command handler)
  ├── commands.rs     (20 #[tauri::command] handlers + CommandError + DuplicateMatch)
  ├── db.rs           (SQLite schema, idempotent column migrations, CRUD, orphan blob cleanup)
  ├── file_manager.rs (SHA-256 hashing, file reading, extension/MIME detection)
  └── export.rs       (.docflow package + files-only .zip export, .docflow import)
```

### Window & macOS Behavior
- Config: `src-tauri/tauri.conf.json` (`productName: "DocFlow"`, `identifier: "com.docflow.desktop"`, `version: "0.1.0"`, `1200x800`, `decorations: false`, `transparent: true`, `shadow: true`, `csp: null`).
- Rounded corners are rendered via `.app-shell` (`--radius-window: 12px`) and removed when maximized (`html.window-maximized` synced via `win.onResized`).
- File associations registered for `.docflowlink` (`application/x-docflow-link`) and `.docflow` (`application/x-docflow`).
- Deep-link opening flow:
  - macOS Finder double-click → `tauri::RunEvent::Opened { urls }` in `src-tauri/src/lib.rs` (CLI `std::env::args()` also checked on startup).
  - Extracts `workspace_id` from `.docflowlink` JSON, saves it to `PendingWorkspace` (for race-free cold launch via `take_pending_workspace`), focuses/unminimizes the `main` window, and emits `"open-workspace"` (for warm launch).

## Folder Structure
```text
.
├── index.html                  # App entry HTML
├── package.json                # Frontend deps and npm scripts
├── tsconfig*.json              # TS project configs (strict mode)
├── vite.config.ts              # Vite + React plugin config
├── eslint.config.js            # ESLint flat config
├── src/
│   ├── main.tsx                # Mounts React root wrapped in ThemeProvider
│   ├── App.tsx                 # Root layout, modals, toasts, keyboard shortcuts, deep links
│   ├── index.css               # Design tokens, dark defaults, layout/component styles
│   ├── theme.css               # Light/dark macOS-native palette overrides
│   ├── components/
│   │   ├── Titlebar.tsx        # Custom traffic lights, drag region, New Workspace, theme toggle
│   │   ├── WorkspaceShelf.tsx  # Collapsible sidebar (Desktop/Favorites/Recent/Archive, Import)
│   │   ├── Dashboard.tsx       # Sortable grid of workspace cards (order stored in localStorage)
│   │   ├── WorkspaceCard.tsx   # Card UI: inline rename, sizes, drag-out shortcut, file list
│   │   ├── UnifiedViewer.tsx   # Continuous scroll viewer, single-file mode, presentation mode
│   │   ├── ViewerSidebar.tsx   # Sortable Navigator sidebar inside UnifiedViewer
│   │   ├── ShareSheet.tsx      # Export modal (.docflow or files-only .zip)
│   │   ├── Icons.tsx           # Outline SVG icon components
│   │   └── FileRow.tsx         # Unused legacy component
│   ├── hooks/
│   │   ├── useWorkspaces.ts    # Workspace/file CRUD and UI state sync
│   │   └── useLazyLoader.ts    # File fetching, base64 decoding, +/- 2 buffer pruning
│   ├── lib/
│   │   ├── ipc.ts              # Typed Tauri invoke/dialog wrappers + browser fallback
│   │   ├── theme.tsx           # System dark/light detection + manual override context
│   │   └── types.ts            # Shared TypeScript interfaces and file helpers
│   └── renderers/
│       ├── PdfRenderer.tsx     # Local worker PDF canvas renderer
│       ├── ExcelRenderer.tsx   # Multi-sheet table renderer (SheetJS)
│       ├── DocxRenderer.tsx    # DOCX -> HTML renderer (Mammoth)
│       └── ImageRenderer.tsx   # Image preview with fullscreen zoom overlay
└── src-tauri/
    ├── Cargo.toml              # Rust dependencies
    ├── tauri.conf.json         # Tauri window, bundle, and file association config
    ├── capabilities/default.json # Window, dialog, fs, shell, opener permissions
    └── src/
        ├── main.rs             # Entrypoint calling app_lib::run()
        ├── lib.rs              # Builder, setup, RunEvent::Opened, command registration
        ├── commands.rs         # IPC command definitions
        ├── db.rs               # SQLite schema & queries
        ├── export.rs           # ZIP/package export and import
        └── file_manager.rs     # SHA-256, bytes reader, MIME/type detection
```

## Database (SQLite)
Stored at `<app_data_dir>/docflow.db` (WAL mode, `PRAGMA foreign_keys = ON`).

- **`workspaces`**
  - `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `caption TEXT DEFAULT ''`, `description TEXT DEFAULT ''`, `color TEXT DEFAULT '#6366f1'`, `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`, `position_x REAL DEFAULT 0`, `position_y REAL DEFAULT 0`, `width REAL DEFAULT 340`, `height REAL DEFAULT 400`
  - Added via idempotent `ALTER TABLE` migrations in `db::init_db`: `widget_size TEXT DEFAULT 'medium'`, `is_pinned INTEGER DEFAULT 0`, `is_favorited INTEGER DEFAULT 0`, `is_archived INTEGER DEFAULT 0`
- **`workspace_files`**
  - `id TEXT PRIMARY KEY`, `workspace_id TEXT NOT NULL` (FK `ON DELETE CASCADE`), `file_hash TEXT NOT NULL`, `original_name TEXT NOT NULL`, `file_type TEXT NOT NULL`, `sequence_order INTEGER NOT NULL`, `storage_mode TEXT DEFAULT 'copy'`, `original_path TEXT DEFAULT ''`, `file_size INTEGER DEFAULT 0`, `mime_type TEXT DEFAULT ''`
- **`file_store`**
  - `hash TEXT PRIMARY KEY`, `data BLOB NOT NULL`, `mime_type TEXT DEFAULT ''`
  - Content-addressed by SHA-256 hex digest; orphaned blobs are deleted when workspaces/files referencing them are removed.

### Browser `localStorage` Keys
- `docflow-theme` — manual `'light'` / `'dark'` override (absent when following OS appearance)
- `docflow-workspace-order` — JSON array of workspace IDs for dashboard card order
- `docflow_workspaces` — browser-only fallback store when not running inside Tauri

## Tauri IPC Commands (20 registered in `src-tauri/src/lib.rs`)
- **Workspaces:** `create_workspace`, `list_workspaces`, `delete_workspace`, `rename_workspace`, `update_widget_position`, `set_widget_size`, `toggle_pin`, `toggle_favorite`, `toggle_archive`
- **Files:** `add_files`, `remove_file`, `reorder_files`, `get_file_data`, `check_duplicate_files`
- **Export / Import:** `export_workspace` (`format`: `'docflow' | 'zip'`, `include_metadata`: `bool`), `import_workspace`
- **Shortcuts:** `create_workspace_shortcut`, `read_workspace_shortcut`, `prepare_drag_shortcut`, `take_pending_workspace`

File payloads are returned from `get_file_data` as base64-encoded strings.

## External Integrations & Authentication
- **Authentication / Backend Server / Cloud Sync / Telemetry:** None. DocFlow is entirely local-only with no API keys or user accounts.
- **External Network URLs Referenced in Code:**
  1. Google Fonts `Inter` stylesheet in `src/index.css` (`fonts.googleapis.com`).
  2. PDF.js `cMapUrl` in `src/renderers/PdfRenderer.tsx` (`https://cdn.jsdelivr.net/npm/pdfjs-dist@<version>/cmaps/`).
