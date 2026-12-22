// DocFlow V1 — useLazyLoader Hook
import { useState, useEffect, useRef, useCallback } from 'react';
import { WorkspaceFile } from '../lib/types';
import { getFileData } from '../lib/ipc';

interface LoadedFile {
  file: WorkspaceFile;
  data: Uint8Array | null;
  loading: boolean;
  error: string | null;
}

export function useLazyLoader(files: WorkspaceFile[]) {
  const [loadedFiles, setLoadedFiles] = useState<Map<string, LoadedFile>>(new Map());
  const [activeIndex, setActiveIndex] = useState(0);
  const loadingRef = useRef<Set<string>>(new Set());
  const sectionRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const sortedFiles = [...files].sort((a, b) => a.sequence_order - b.sequence_order);

  // Load a file's data
  const loadFile = useCallback(async (file: WorkspaceFile) => {
    if (loadingRef.current.has(file.id)) return;
    if (loadedFiles.get(file.id)?.data) return;

    loadingRef.current.add(file.id);

    setLoadedFiles((prev) => {
      const next = new Map(prev);
      next.set(file.id, { file, data: null, loading: true, error: null });
      return next;
    });

    try {
      const base64Data = await getFileData(file.file_hash);
      let data: Uint8Array;

      if (base64Data && base64Data.length > 0) {
        // Decode base64
        const binaryStr = atob(base64Data);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        data = bytes;
      } else {
        // Generate placeholder data for demo/browser mode
        data = generatePlaceholderData(file);
      }

      setLoadedFiles((prev) => {
        const next = new Map(prev);
        next.set(file.id, { file, data, loading: false, error: null });
        return next;
      });
    } catch (err) {
      setLoadedFiles((prev) => {
        const next = new Map(prev);
        next.set(file.id, {
          file,
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load file',
        });
        return next;
      });
    } finally {
      loadingRef.current.delete(file.id);
    }
  }, [loadedFiles]);

  // Load current file + adjacent files, and unload distant buffers on large stacks
  useEffect(() => {
    if (sortedFiles.length === 0) return;

    const currentFile = sortedFiles[activeIndex];
    if (currentFile) loadFile(currentFile);

    const nextFile = sortedFiles[activeIndex + 1];
    if (nextFile) loadFile(nextFile);

    const prevFile = sortedFiles[activeIndex - 1];
    if (prevFile) loadFile(prevFile);

    if (sortedFiles.length > 5) {
      const keepIds = new Set(
        sortedFiles
          .slice(Math.max(0, activeIndex - 2), Math.min(sortedFiles.length, activeIndex + 3))
          .map((f) => f.id)
      );
      setLoadedFiles((prev) => {
        let changed = false;
        const next = new Map(prev);
        next.forEach((entry, id) => {
          if (!keepIds.has(id) && entry.data) {
            next.delete(id);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [activeIndex, sortedFiles.length]);

  // Initial load of first few files
  useEffect(() => {
    sortedFiles.slice(0, 3).forEach(loadFile);
  }, [files]);

  // Register a section ref
  const registerSection = useCallback((index: number, el: HTMLDivElement | null) => {
    if (el) {
      sectionRefs.current.set(index, el);
    } else {
      sectionRefs.current.delete(index);
    }
  }, []);

  // Jump to a specific file section
  const jumpTo = useCallback((index: number) => {
    setActiveIndex(index);
    const el = sectionRefs.current.get(index);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    // Ensure the file at the target index is loaded
    const targetFile = sortedFiles[index];
    if (targetFile) loadFile(targetFile);
  }, [sortedFiles, loadFile]);

  // Navigate to next/previous
  const goNext = useCallback(() => {
    if (activeIndex < sortedFiles.length - 1) {
      jumpTo(activeIndex + 1);
    }
  }, [activeIndex, sortedFiles.length, jumpTo]);

  const goPrev = useCallback(() => {
    if (activeIndex > 0) {
      jumpTo(activeIndex - 1);
    }
  }, [activeIndex, jumpTo]);

  // Update active index based on scroll position
  const handleScroll = useCallback((scrollTop: number) => {
    let closestIndex = 0;
    let closestDistance = Infinity;

    sectionRefs.current.forEach((el, index) => {
      const distance = Math.abs(el.offsetTop - scrollTop - 100);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    if (closestIndex !== activeIndex) {
      setActiveIndex(closestIndex);
    }
  }, [activeIndex]);

  return {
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
  };
}

// Generate demo placeholder data for browser mode
function generatePlaceholderData(file: WorkspaceFile): Uint8Array {
  // Return a minimal valid file or text indicator based on type
  const text = `[Demo content for ${file.original_name}]`;
  return new TextEncoder().encode(text);
}
