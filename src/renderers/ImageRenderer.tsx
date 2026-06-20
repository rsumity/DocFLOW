// DocFlow V1 — Image Renderer
import React, { useState, useMemo } from 'react';

interface ImageRendererProps {
  data: Uint8Array;
  fileName: string;
  mimeType?: string;
  onLoad?: () => void;
  onError?: (error: string) => void;
}

export const ImageRenderer: React.FC<ImageRendererProps> = ({
  data,
  fileName,
  mimeType,
  onLoad,
  onError,
}) => {
  const [zoomed, setZoomed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const imgSrc = useMemo(() => {
    if (!data || data.length === 0) return '';
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const mime =
      mimeType ||
      {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
      }[ext] ||
      'image/png';

    const blob = new Blob([data as BlobPart], { type: mime });
    return URL.createObjectURL(blob);
  }, [data, fileName, mimeType]);

  const handleLoad = () => {
    setLoaded(true);
    onLoad?.();
  };

  const handleError = () => {
    onError?.(`Failed to load image: ${fileName}`);
  };

  return (
    <div className="renderer-image">
      {!loaded && (
        <div className="viewer-loading">
          <div className="spinner" />
          <span>Loading image...</span>
        </div>
      )}
      <img
        src={imgSrc}
        alt={fileName}
        onLoad={handleLoad}
        onError={handleError}
        onClick={() => setZoomed(!zoomed)}
        style={{
          display: loaded ? 'block' : 'none',
          maxWidth: zoomed ? 'none' : '100%',
          cursor: zoomed ? 'zoom-out' : 'zoom-in',
          transition: 'max-width 0.3s ease',
        }}
      />

      {zoomed && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'zoom-out',
          }}
          onClick={() => setZoomed(false)}
        >
          <img
            src={imgSrc}
            alt={fileName}
            style={{ maxWidth: '95vw', maxHeight: '95vh', objectFit: 'contain' }}
          />
        </div>
      )}
    </div>
  );
};
