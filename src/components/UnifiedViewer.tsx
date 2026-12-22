// DocFlow V1 — Unified Viewer (Virtual Document Engine)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Workspace, WorkspaceFile, FILE_TYPE_COLORS, FILE_TYPE_LABELS } from '../lib/types';
import { ViewerSidebar } from './ViewerSidebar';
import { PdfRenderer } from '../renderers/PdfRenderer';
import { ImageRenderer } from '../renderers/ImageRenderer';
import { ExcelRenderer } from '../renderers/ExcelRenderer';
import { DocxRenderer } from '../renderers/DocxRenderer';
import { useLazyLoader } from '../hooks/useLazyLoader';
import { AlertIcon } from './Icons';

interface UnifiedViewerProps {
  workspace: Workspace;
  initialFileIndex?: number;
  singleFileId?: string; // If set, show only this file
  onClose: () => void;
  onReorderFiles?: (workspaceId: string, fileIds: string[]) => void;
}

export const UnifiedViewer: React.FC<UnifiedViewerProps> = ({
  workspace,
  initialFileIndex = 0,
  singleFileId,
  onClose,
  onReorderFiles,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(!singleFileId);
  const [isPresenting, setIsPresenting] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // In single-file mode, filter to just that file
  const filesToShow = singleFileId
    ? workspace.files.filter((f) => f.id === singleFileId)
    : workspace.files;

  const {
    sortedFiles,
    loadedFiles,
    activeIndex,
    setActiveIndex,
    registerSection,
    jumpTo,
    goNext,
    goPrev,
    handleScroll,
    loadFile,
  } = useLazyLoader(filesToShow);

  const handleReorder = useCallback(
    (fileIds: string[]) => {
      if (!onReorderFiles) return;
      const currentFileId = sortedFiles[activeIndex]?.id;
      onReorderFiles(workspace.id, fileIds);
      if (currentFileId) {
        const nextIdx = fileIds.indexOf(currentFileId);
        if (nextIdx !== -1 && nextIdx !== activeIndex) {
          setActiveIndex(nextIdx);
        }
      }
    },
    [onReorderFiles, sortedFiles, activeIndex, workspace.id, setActiveIndex]
  );

  // Jump to initial file
  useEffect(() => {
    if (initialFileIndex > 0) {
      setTimeout(() => jumpTo(initialFileIndex), 100);
    }
  }, [initialFileIndex]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPresenting) {
          setIsPresenting(false);
        } else {
          onClose();
        }
        return;
      }

      if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }

      // Presentation mode navigation
      if (isPresenting) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          goNext();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          goPrev();
        }
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, goNext, goPrev, isPresenting]);

  // Track scroll position
  const onScroll = useCallback(() => {
    if (scrollContainerRef.current) {
      handleScroll(scrollContainerRef.current.scrollTop);
    }
  }, [handleScroll]);

  // Render a single file
  const renderFile = (file: WorkspaceFile, index: number) => {
    const loaded = loadedFiles.get(file.id);

    if (!loaded || loaded.loading) {
      return (
        <div className="viewer-loading">
          <div className="spinner" />
          <span>Loading {file.original_name}...</span>
        </div>
      );
    }

    if (loaded.error) {
      return (
        <div className="viewer-loading" style={{ color: 'var(--color-pdf)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertIcon size={15} />
            {loaded.error}
          </span>
          <button className="btn btn-sm" onClick={() => loadFile(file)}>Retry</button>
        </div>
      );
    }

    if (!loaded.data) {
      return (
        <div className="viewer-loading">
          <span style={{ color: 'var(--text-tertiary)' }}>No data available for {file.original_name}</span>
        </div>
      );
    }

    switch (file.file_type) {
      case 'pdf':
        return <PdfRenderer data={loaded.data} fileName={file.original_name} />;
      case 'image':
        return <ImageRenderer data={loaded.data} fileName={file.original_name} mimeType={file.mime_type} />;
      case 'xlsx':
        return <ExcelRenderer data={loaded.data} fileName={file.original_name} />;
      case 'docx':
        return <DocxRenderer data={loaded.data} fileName={file.original_name} />;
      default:
        return (
          <div className="viewer-loading">
            <span style={{ color: 'var(--text-tertiary)' }}>
              Preview not available for this file type ({file.original_name})
            </span>
          </div>
        );
    }
  };

  return (
    <div className="viewer-overlay">
      {/* Header */}
      <div className="viewer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          {!sidebarOpen && (
            <button
              className="btn-icon btn btn-sm"
              onClick={() => setSidebarOpen(true)}
              title="Open sidebar"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          )}
          <div className="viewer-header-title">
            {singleFileId ? sortedFiles[0]?.original_name || workspace.name : workspace.name}
          </div>
          {!singleFileId && (
            <span style={{
              fontSize: 'var(--font-size-xs)',
              color: 'var(--text-tertiary)',
              marginLeft: 'var(--space-sm)',
            }}>
              {activeIndex + 1} / {sortedFiles.length}
            </span>
          )}
        </div>

        <div className="viewer-header-actions">
          <button
            className={`btn btn-sm ${isPresenting ? 'btn-primary' : ''}`}
            onClick={() => setIsPresenting(!isPresenting)}
            title="Presentation mode (use arrow keys)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
            {isPresenting ? 'Exit Present' : 'Present'}
          </button>
          <button className="btn btn-sm" onClick={onClose} title="Close viewer (Esc)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            Close
          </button>
        </div>
      </div>

      {/* Layout */}
      <div className="viewer-layout">
        <ViewerSidebar
          files={sortedFiles}
          activeIndex={activeIndex}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(false)}
          onJumpTo={jumpTo}
          onReorder={singleFileId ? undefined : handleReorder}
        />

        <div
          ref={scrollContainerRef}
          className="viewer-content"
          onScroll={onScroll}
        >
          {sortedFiles.map((file, index) => {
            const color = FILE_TYPE_COLORS[file.file_type] || FILE_TYPE_COLORS.unknown;
            const label = FILE_TYPE_LABELS[file.file_type] || FILE_TYPE_LABELS.unknown;

            return (
              <div
                key={file.id}
                ref={(el) => registerSection(index, el)}
                className="viewer-document-section"
                data-file-index={index}
              >
                {/* Section divider (not for first file) */}
                {index > 0 && (
                  <div className="viewer-section-divider">
                    <span className="viewer-section-label">
                      <span
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: color,
                          marginRight: 8,
                          verticalAlign: 'middle',
                        }}
                      />
                      {label} — {file.original_name}
                    </span>
                  </div>
                )}

                {/* File header for first file */}
                {index === 0 && (
                  <div style={{
                    marginBottom: 'var(--space-lg)',
                    paddingBottom: 'var(--space-md)',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}>
                    <span className="viewer-section-label">
                      <span
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: color,
                          marginRight: 8,
                          verticalAlign: 'middle',
                        }}
                      />
                      {label} — {file.original_name}
                    </span>
                  </div>
                )}

                {/* Rendered content */}
                {renderFile(file, index)}
              </div>
            );
          })}

          {/* End spacer */}
          <div style={{ height: '40vh' }} />
        </div>
      </div>

      {/* Presentation mode indicator */}
      {isPresenting && (
        <div className="presentation-indicator">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
            <line x1="8" y1="21" x2="16" y2="21" />
            <line x1="12" y1="17" x2="12" y2="21" />
          </svg>
          Presenting · {activeIndex + 1} / {sortedFiles.length} ·
          <span style={{ color: 'var(--text-muted)' }}>← → to navigate · Esc to exit</span>
        </div>
      )}
    </div>
  );
};
