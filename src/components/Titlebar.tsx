import React from 'react';
import { useTheme } from '../lib/theme';
import { MoonIcon, PlusIcon, SunIcon } from './Icons';

interface TitlebarProps {
  onNewWorkspace: () => void;
}

export const Titlebar: React.FC<TitlebarProps> = ({ onNewWorkspace }) => {
  const { theme, toggleTheme } = useTheme();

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
          <PlusIcon size={13} />
          New Workspace
        </button>
        <button
          className="btn btn-icon btn-ghost"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
        </button>
      </div>
    </div>
  );
};
