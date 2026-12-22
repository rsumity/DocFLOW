// DocFlow V1 — Viewer Sidebar (Navigator with drag-to-reorder)
import React from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { WorkspaceFile, FILE_TYPE_COLORS, FILE_TYPE_LABELS } from '../lib/types';
import { GripIcon } from './Icons';

interface SortableNavItemProps {
  file: WorkspaceFile;
  index: number;
  isActive: boolean;
  canReorder: boolean;
  onJumpTo: (index: number) => void;
}

const SortableNavItem: React.FC<SortableNavItemProps> = ({
  file,
  index,
  isActive,
  canReorder,
  onJumpTo,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: file.id,
    disabled: !canReorder,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const color = FILE_TYPE_COLORS[file.file_type] || FILE_TYPE_COLORS.unknown;
  const label = FILE_TYPE_LABELS[file.file_type] || FILE_TYPE_LABELS.unknown;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`viewer-sidebar-item ${isActive ? 'active' : ''} ${canReorder ? 'is-sortable' : ''} ${isDragging ? 'is-dragging' : ''}`}
      onClick={() => onJumpTo(index)}
      {...(canReorder ? attributes : {})}
      {...(canReorder ? listeners : {})}
    >
      {canReorder && (
        <span className="viewer-sidebar-item-grip" aria-hidden="true">
          <GripIcon size={12} />
        </span>
      )}
      <div
        className="viewer-sidebar-item-icon"
        style={{ backgroundColor: color }}
      >
        {label}
      </div>
      <div className="viewer-sidebar-item-name" title={file.original_name}>
        {file.original_name}
      </div>
    </div>
  );
};

interface ViewerSidebarProps {
  files: WorkspaceFile[];
  activeIndex: number;
  isOpen: boolean;
  onToggle: () => void;
  onJumpTo: (index: number) => void;
  onReorder?: (fileIds: string[]) => void;
}

export const ViewerSidebar: React.FC<ViewerSidebarProps> = ({
  files,
  activeIndex,
  isOpen,
  onToggle,
  onJumpTo,
  onReorder,
}) => {
  const sortedFiles = [...files].sort((a, b) => a.sequence_order - b.sequence_order);
  const canReorder = Boolean(onReorder) && sortedFiles.length > 1;

  // Require 6px movement before starting a drag so normal clicks jump immediately
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (!onReorder) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = sortedFiles.findIndex((f) => f.id === active.id);
    const newIndex = sortedFiles.findIndex((f) => f.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(sortedFiles, oldIndex, newIndex);
    onReorder(reordered.map((f) => f.id));
  };

  return (
    <div className={`viewer-sidebar ${isOpen ? '' : 'collapsed'}`}>
      {isOpen && (
        <>
          <div
            style={{
              padding: 'var(--space-md) var(--space-lg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
              marginBottom: 'var(--space-sm)',
            }}
          >
            <span
              style={{
                fontSize: 'var(--font-size-xs)',
                fontWeight: 600,
                color: 'var(--text-tertiary)',
                textTransform: 'uppercase',
                letterSpacing: '1px',
              }}
            >
              Navigator
            </span>
            <button
              className="btn-icon btn btn-sm"
              onClick={onToggle}
              title="Close sidebar"
              style={{ width: 24, height: 24 }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={sortedFiles.map((f) => f.id)}
              strategy={verticalListSortingStrategy}
            >
              {sortedFiles.map((file, index) => (
                <SortableNavItem
                  key={file.id}
                  file={file}
                  index={index}
                  isActive={index === activeIndex}
                  canReorder={canReorder}
                  onJumpTo={onJumpTo}
                />
              ))}
            </SortableContext>
          </DndContext>
        </>
      )}
    </div>
  );
};
