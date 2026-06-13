// DocFlow V1 — Titlebar Component
import React from 'react';

interface TitlebarProps {
  onNewWorkspace: () => void;
}

export const Titlebar: React.FC<TitlebarProps> = ({ onNewWorkspace }) => {
  const handleClose = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      getCurrentWindow().close();
    } catch {
      window.close();
    }
  };

  const handleMinimize = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      getCurrentWindow().minimize();
    } catch {}
  };

  const handleMaximize = async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      const isMax = await win.isMaximized();
      isMax ? win.unmaximize() : win.maximize();
    } catch {}
  };

  return (
    <div className="titlebar" data-tauri-drag-region>
      <div className="titlebar-traffic-lights">
        <button
          className="traffic-light traffic-light--close"
          onClick={handleClose}
          title="Close"
          aria-label="Close window"
        />
        <button
          className="traffic-light traffic-light--minimize"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize window"
        />
        <button
          className="traffic-light traffic-light--maximize"
          onClick={handleMaximize}
          title="Maximize"
          aria-label="Maximize window"
        />
      </div>

      <span className="titlebar-title" data-tauri-drag-region>
        DocFlow
      </span>

      <div className="titlebar-actions">
        <button className="btn btn-primary btn-sm" onClick={onNewWorkspace}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New Workspace
        </button>
      </div>
    </div>
  );
};
