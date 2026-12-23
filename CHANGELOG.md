# Changelog

Derived from repository git history and architectural state.

## [Unreleased]

### Architecture & Tooling
- Added repository-root agent and project documentation (`AGENTS.md`, `PROJECT_CONTEXT.md`, `FEATURES.md`, `CHANGELOG.md`) so multiple AI coding agents can work independently from prior chat history.

---

## Commit History Milestones

### `5ec76cb` (2026-12-23) — Navigator Drag-to-Reorder Inside Unified Viewer
- Made `ViewerSidebar` (`src/components/ViewerSidebar.tsx`) sortable using `@dnd-kit` with a 6px `PointerSensor` drag threshold so normal clicks still jump immediately.
- Exposed `setActiveIndex` from `src/hooks/useLazyLoader.ts` and updated `UnifiedViewer` to keep the active highlight pinned to the same document after reordering (disabled in single-file mode).
- Updated `src/App.tsx` to pass the live workspace object and `onReorderFiles` into `UnifiedViewer`, syncing order immediately to the viewer, dashboard card, and SQLite.
- Added drag-handle and dragging-state styles in `src/index.css` (grab cursor scoped to `.is-sortable`).

### `1c71da2` (2026-12-22) — macOS UI Overhaul, Shortcut Opening, Duplicate Checks & ZIP Export
- **macOS Shortcut Opening:** Updated `src-tauri/src/lib.rs` to handle macOS `RunEvent::Opened { urls }` and CLI arguments, added `PendingWorkspace` state + `take_pending_workspace` command in `src-tauri/src/commands.rs` to avoid cold-launch race conditions, and focused/unminimized the main window on warm launches.
- **Duplicate File Detection:** Added Rust `check_duplicate_files` command (matches by case-insensitive filename or SHA-256 content hash) plus same-batch duplicate detection in `src/App.tsx`.
- **Theme-Aware Modals:** Replaced `innerHTML`-based `askInput`/`askConfirm` helpers in `src/App.tsx` with React modals using CSS design tokens and context-appropriate labels (`Cancel`/`Delete`, `Skip`/`Add Anyway`, `Cancel`/`Create`).
- **True Files-Only `.zip` Export:** Updated `src-tauri/src/export.rs`, `src-tauri/src/commands.rs`, `src/lib/ipc.ts`, and `src/components/ShareSheet.tsx` to pass `format` and `includeMetadata`; `.zip` writes original filenames with no manifest/caption, and `.docflow` deduplicates blob entries and honors `includeMetadata`.
- **Icons & macOS Theme:** Created `src/components/Icons.tsx` and replaced emojis across UI components with outline SVGs. Added `src/lib/theme.tsx` and `src/theme.css` with automatic `prefers-color-scheme` detection, live OS theme tracking, manual override, and macOS system blue/neutral palettes.
- **Window Rounding:** Configured `transparent: true` and `shadow: true` in `src-tauri/tauri.conf.json`, wrapped app in `.app-shell` (`--radius-window: 12px`), and toggled `window-maximized` on resize.
- **Core UX Fixes:** Wired inline workspace rename in `WorkspaceCard.tsx`; restored dashboard card drag-to-reorder with `localStorage` persistence; pre-prepared `.docflowlink` temp paths before `onDragStart`; added distant buffer unloading in `useLazyLoader.ts` for workspaces with `> 5` files; improved `add_files` error propagation in `useWorkspaces.ts` and `ipc.ts`.

### `81563a0` (2026-06-25) — Theme Toggle SVG Icon
- Replaced the emoji theme toggle in `src/components/Titlebar.tsx` with inline SVG icons.

### `72e60f8` (2026-06-20) — Workspace Shortcut Drag Prep & Renderer Type Fixes
- Added `prepare_drag_shortcut` command (`src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src/lib/ipc.ts`) and drag handle in `src/components/WorkspaceCard.tsx`.
- Fixed TypeScript strict-mode build issues in `src/renderers/DocxRenderer.tsx`, `src/renderers/ImageRenderer.tsx`, and `src/renderers/PdfRenderer.tsx`.
- Updated `bundle.identifier` in `src-tauri/tauri.conf.json` (removed trailing `.app` suffix).

### `6e201ef` (2026-06-13) — Initial Commit
- **Decision: Tauri v2 + React/TS + SQLite** chosen over Electron/SwiftUI for a lightweight native macOS shell with fast web UI iteration.
- Core workspace & file CRUD, SHA-256 content-addressed `file_store` in SQLite, PDF/DOCX/XLSX/Image renderers with local PDF.js worker, Unified Viewer (continuous scroll, sidebar, single-file mode, presentation mode), Desktop Widget sizes/pin/favorite/archive, collapsible Shelf sidebar, `.docflow` export/import, and `.docflowlink` shortcut file associations.
- Configured Tauri v2 capabilities in `src-tauri/capabilities/default.json` and `__TAURI_INTERNALS__` detection in `src/lib/ipc.ts`.
