// DocFlow V1 — DOCX Renderer
import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';

interface DocxRendererProps {
  data: Uint8Array;
  fileName: string;
  onLoad?: () => void;
  onError?: (error: string) => void;
}

export const DocxRenderer: React.FC<DocxRendererProps> = ({
  data,
  fileName,
  onLoad,
  onError,
}) => {
  const [html, setHtml] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!data || data.length === 0) return;

    let cancelled = false;

    const renderDocx = async () => {
      try {
        const arrayBuffer = data.buffer.slice(
          data.byteOffset,
          data.byteOffset + data.byteLength
        );

        const result = await mammoth.convertToHtml({ arrayBuffer: arrayBuffer as ArrayBuffer });

        if (!cancelled) {
          setHtml(result.value);
          setLoading(false);
          onLoad?.();
        }
      } catch (err) {
        if (!cancelled) {
          setLoading(false);
          onError?.(err instanceof Error ? err.message : 'Failed to render DOCX');
        }
      }
    };

    renderDocx();

    return () => {
      cancelled = true;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="viewer-loading">
        <div className="spinner" />
        <span>Converting document...</span>
      </div>
    );
  }

  return (
    <div
      className="renderer-docx"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
