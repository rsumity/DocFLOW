# AGENTS.md — DocFlow Engineering Guide

Instructions for all AI coding agents (OpenAI Codex, Google Antigravity, etc.) working in this repository.

## Project Summary
DocFlow is a local-first **macOS desktop app** built with **Tauri v2 (Rust + SQLite)**, **React 19**, **TypeScript 6**, and **Vite 8**. It lets users bundle mixed local files (PDF, DOCX, XLSX, images) into ordered workspaces, view them as a single continuous document (or one file at a time), organize workspaces via a collapsible shelf, and share/export them as `.docflow` packages, files-only `.zip` archives, or `.docflowlink` shortcuts.

See `PROJECT_CONTEXT.md` for architecture, folder structure, database schema, and IPC command details.

## Commands
Run from repository root:
- `npm ci` — Install locked frontend dependencies
- `npm run dev` — Start Vite dev server only (`http://localhost:5173`; runs in limited browser fallback mode without Rust backend)
- `npm run build` — Run TypeScript project build + Vite production bundle (`tsc -b && vite build`)
- `npm run lint` — Run ESLint (`eslint .`)
- `npm run preview` — Preview built `dist/` bundle
- `cargo check --manifest-path src-tauri/Cargo.toml` — Fast Rust compile check
- `npx tauri dev` (or `cargo tauri dev`) — Run full desktop app (Vite + Rust/Tauri shell)
- `npx tauri build` (or `cargo tauri build`) — Build release `.app` / `.dmg` bundle

> Note: On macOS, Finder double-clicks for `.docflowlink` files launch the bundled `.app`, not a Vite dev server. Rebuild the `.app` bundle when testing macOS `RunEvent::Opened` file associations.

## Workflow
### Before modifying code
1. Read `PROJECT_CONTEXT.md` (and relevant sections of `FEATURES.md`).
2. Inspect the relevant source files and existing implementations before creating new helpers or components.
3. Understand dependencies and existing behavior (especially `src/lib/ipc.ts` before changing frontend/backend communication).
4. Explain the proposed changes for complex tasks before editing.

### After modifying code
1. Run the relevant checks:
   - Frontend changes → `npm run build` (and `npm run lint` when touching logic/hooks).
   - Rust changes → `cargo check --manifest-path src-tauri/Cargo.toml`.
2. Review the `git diff` to ensure changes are minimal, scoped, and did not accidentally remove working handlers.
3. Update `FEATURES.md` and `CHANGELOG.md` when completing notable features, fixing bugs, or discovering regressions.
4. Report modified files, verification results, and any remaining issues or untested runtime behavior.

> Never assume that a successful frontend build proves the native Tauri application works correctly.

## Critical Rules & Restrictions
1. Preserve the existing React and Rust architecture.
2. Do not replace Tauri native functionality with browser-only implementations.
3. Understand `src/lib/ipc.ts` before modifying frontend/backend communication.
4. Preserve existing workspace and document data structures unless an idempotent migration in `db::init_db` is explicitly planned (existing user DBs already exist on disk).
5. Do not remove document rendering functionality (`PdfRenderer`, `DocxRenderer`, `ExcelRenderer`, `ImageRenderer`) when changing the viewer.
6. Maintain compatibility with macOS desktop behavior (including `RunEvent::Opened`, drag listeners, and rounded corners via `decorations: false` + `transparent: true` + `.app-shell`).
7. Avoid unnecessary dependencies.
8. Never expose, overwrite, or commit credentials, tokens, or secrets. Do not invent backend servers, auth, or cloud sync — the app is strictly local-first.
9. Avoid unrelated refactoring; keep edits scoped to the requested task and preserve existing working handlers (drag listeners, modal cleanup, macOS `RunEvent::Opened`).
10. Inspect existing implementations before creating duplicate functionality.
11. Do not modify `src-tauri/target/` or `dist/` manually; regenerate via build commands.
12. Do not run `git push --force` or discard uncommitted user changes without explicit confirmation.
13. Check `src-tauri/tauri.conf.json` before changing `identifier`, `fileAssociations`, or `transparent`/`decorations`.
14. Note on git remote: `origin` is configured as `https://github.com/rsumity/DocFlow.git`.

## Coding Conventions
- **TypeScript / React (`src/`):**
  - Strict mode enabled in `tsconfig.app.json` (`strict: true`, `noUnusedLocals: false`, `noUnusedParameters: false`, `noFallthroughCasesInSwitch: true`).
  - Functional React components with hooks; state lives in `src/hooks/useWorkspaces.ts` and `src/App.tsx`.
  - All Tauri backend calls go through `src/lib/ipc.ts` (never call `invoke` directly inside components).
  - Use Tauri v2 detection via `'__TAURI_INTERNALS__' in window || '__TAURI__' in window` (`isTauri()` in `src/lib/ipc.ts`).
  - Use outline SVG icon components from `src/components/Icons.tsx` — **do not introduce emoji buttons or text glyphs** in UI controls.
  - Style with CSS custom properties from `src/index.css` and `src/theme.css` (macOS-native neutral grays + system blue `#007aff` light / `#0a84ff` dark). Avoid hardcoded dark/light colors or purple/indigo accents.
  - Do not use browser `prompt()` / `confirm()` / `alert()` — use the React modal state (`askInput` / `askConfirm`) in `src/App.tsx` (avoid `innerHTML` string templates).
  - Drag-and-drop uses `@dnd-kit/core` + `@dnd-kit/sortable`. Always stop propagation (`onPointerDown` / `onClick`) on buttons/inputs nested inside sortable containers.
- **Rust / Tauri (`src-tauri/src/`):**
  - Keep database logic in `db.rs`, ZIP import/export in `export.rs`, hashing/file helpers in `file_manager.rs`, IPC commands in `commands.rs`, and app/event setup in `lib.rs`.
  - Register every new `#[tauri::command]` in `tauri::generate_handler![...]` inside `src-tauri/src/lib.rs`.
  - Return `Result<T, CommandError>` from commands (never panic on recoverable user/file errors).
  - SQLite booleans are stored as `INTEGER` (`0`/`1`) and converted explicitly (`row.get::<_, i32>(...) != 0`).
  - Update `src-tauri/capabilities/default.json` when adding new frontend-accessible Tauri window/fs/dialog APIs.
