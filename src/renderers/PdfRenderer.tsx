// DocFlow V1 — PDF Renderer
import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
// Import the worker directly — Vite will handle bundling
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AlertIcon } from '../components/Icons';

// Set worker to local bundled version (not CDN)
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

interface PdfRendererProps {
  data: Uint8Array;
  fileName: string;
  onLoad?: () => void;
  onError?: (error: string) => void;
}

export const PdfRenderer: React.FC<PdfRendererProps> = ({ data, fileName, onLoad, onError }) => {
  const [pages, setPages] = useState<HTMLCanvasElement[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [loadedPages, setLoadedPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!data || data.length === 0) {
      setError('No PDF data received');
      return;
    }

    let cancelled = false;

    const renderPdf = async () => {
      try {
        console.warn(`[DocFlow PDF] Rendering ${fileName}, data size: ${data.length} bytes`);

        // Create a copy of the data to avoid detached buffer issues
        const dataCopy = new Uint8Array(data);

        const loadingTask = pdfjsLib.getDocument({
          data: dataCopy,
          cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + pdfjsLib.version + '/cmaps/',
          cMapPacked: true,
        });

        const pdf = await loadingTask.promise;
        if (cancelled) return;

        console.warn(`[DocFlow PDF] PDF loaded: ${pdf.numPages} pages`);
        setTotalPages(pdf.numPages);
        const renderedPages: HTMLCanvasElement[] = [];

        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancelled) break;

          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 1.5 });

          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d')!;
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          canvas.style.width = '100%';
          canvas.style.height = 'auto';

          await page.render({ canvasContext: context, viewport, canvas } as any).promise;

          renderedPages.push(canvas);
          setLoadedPages(i);
        }

        if (!cancelled) {
          setPages(renderedPages);
          setError(null);
          console.warn(`[DocFlow PDF] All ${pdf.numPages} pages rendered`);
          onLoad?.();
        }
      } catch (err) {
        console.warn('[DocFlow PDF] Render error:', err);
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to render PDF';
          setError(msg);
          onError?.(msg);
        }
      }
    };

    renderPdf();

    return () => {
      cancelled = true;
    };
  }, [data]);

  if (error) {
    return (
      <div className="viewer-loading" style={{ flexDirection: 'column', gap: '8px' }}>
        <span style={{ color: 'var(--color-pdf)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <AlertIcon size={15} />
          PDF Error: {error}
        </span>
        <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>
          {fileName} ({data?.length ? `${(data.length / 1024).toFixed(1)} KB` : 'no data'})
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="renderer-pdf">
      {totalPages > 0 && loadedPages < totalPages && (
        <div className="viewer-loading">
          <div className="spinner" />
          <span>Rendering page {loadedPages} of {totalPages}...</span>
        </div>
      )}
      {pages.map((canvas, i) => (
        <div key={i} className="renderer-pdf-page">
          <div
            ref={(el) => {
              if (el && !el.querySelector('canvas')) {
                el.prepend(canvas);
              }
            }}
          />
          <div className="renderer-pdf-page-number">
            Page {i + 1} of {totalPages}
          </div>
        </div>
      ))}
    </div>
  );
};
