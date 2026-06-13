// DocFlow V1 — Workspace Shelf (sidebar)
import React, { useState } from 'react';
import { Workspace } from '../lib/types';

type ShelfSection = 'all' | 'favorites' | 'recent' | 'archive';

interface WorkspaceShelfProps {
  workspaces: Workspace[];
  isOpen: boolean;
  activeSection: ShelfSection;
  onSectionChange: (section: ShelfSection) => void;
  onToggle: () => void;
  onSelectWorkspace: (workspace: Workspace) => void;
  onImport: () => void;
}

export const WorkspaceShelf: React.FC<WorkspaceShelfProps> = ({
  workspaces,
  isOpen,
  activeSection,
  onSectionChange,
  onToggle,
  onSelectWorkspace,
  onImport,
}) => {
  const sections: { key: ShelfSection; label: string; icon: string; count: number }[] = [
    {
      key: 'all',
      label: 'Desktop',
      icon: '🖥',
      count: workspaces.filter((w) => !w.is_archived).length,
    },
    {
      key: 'favorites',
      label: 'Favorites',
      icon: '⭐',
      count: workspaces.filter((w) => w.is_favorited && !w.is_archived).length,
    },
    {
      key: 'recent',
      label: 'Recent',
      icon: '🕐',
      count: Math.min(workspaces.filter((w) => !w.is_archived).length, 5),
    },
    {
      key: 'archive',
      label: 'Archive',
      icon: '📦',
      count: workspaces.filter((w) => w.is_archived).length,
    },
  ];

  const getFilteredWorkspaces = (): Workspace[] => {
    switch (activeSection) {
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

  const filteredWorkspaces = getFilteredWorkspaces();

  return (
    <div className={`shelf ${isOpen ? 'shelf-open' : 'shelf-closed'}`}>
      {/* Toggle button */}
      <button className="shelf-toggle" onClick={onToggle} title={isOpen ? 'Close shelf' : 'Open shelf'}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {isOpen ? (
            <polyline points="15 18 9 12 15 6" />
          ) : (
            <polyline points="9 18 15 12 9 6" />
          )}
        </svg>
      </button>

      {isOpen && (
        <div className="shelf-content">
          {/* Section tabs */}
          <div className="shelf-sections">
            {sections.map((section) => (
              <button
                key={section.key}
                className={`shelf-section-btn ${activeSection === section.key ? 'active' : ''}`}
                onClick={() => onSectionChange(section.key)}
              >
                <span className="shelf-section-icon">{section.icon}</span>
                <span className="shelf-section-label">{section.label}</span>
                <span className="shelf-section-count">{section.count}</span>
              </button>
            ))}
          </div>

          {/* Workspace list */}
          <div className="shelf-workspace-list">
            {filteredWorkspaces.length === 0 && (
              <div className="shelf-empty">
                {activeSection === 'favorites' && 'No favorites yet. Star a workspace to add it here.'}
                {activeSection === 'archive' && 'No archived workspaces.'}
                {activeSection === 'recent' && 'No recent workspaces.'}
                {activeSection === 'all' && 'No workspaces yet.'}
              </div>
            )}
            {filteredWorkspaces.map((ws) => (
              <button
                key={ws.id}
                className="shelf-workspace-item"
                onClick={() => onSelectWorkspace(ws)}
              >
                <span
                  className="shelf-workspace-dot"
                  style={{ backgroundColor: ws.color }}
                />
                <span className="shelf-workspace-name">{ws.name}</span>
                <span className="shelf-workspace-meta">
                  {ws.files.length} file{ws.files.length !== 1 ? 's' : ''}
                </span>
                {ws.is_pinned && <span className="shelf-pin-badge" title="Pinned">📌</span>}
                {ws.is_favorited && <span className="shelf-fav-badge" title="Favorite">⭐</span>}
              </button>
            ))}
          </div>

          {/* Import button */}
          <button className="shelf-import-btn" onClick={onImport}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Import Workspace
          </button>
        </div>
      )}
    </div>
  );
};

export type { ShelfSection };
