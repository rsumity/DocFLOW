// DocFlow V1 — Excel Renderer
import React, { useEffect, useState, useMemo } from 'react';
import * as XLSX from 'xlsx';

interface ExcelRendererProps {
  data: Uint8Array;
  fileName: string;
  onLoad?: () => void;
  onError?: (error: string) => void;
}

interface SheetData {
  name: string;
  headers: string[];
  rows: string[][];
}

export const ExcelRenderer: React.FC<ExcelRendererProps> = ({
  data,
  fileName,
  onLoad,
  onError,
}) => {
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [activeSheet, setActiveSheet] = useState(0);

  useEffect(() => {
    if (!data || data.length === 0) return;

    try {
      const workbook = XLSX.read(data, { type: 'array' });

      const parsedSheets: SheetData[] = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        const jsonData = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });

        if (jsonData.length === 0) {
          return { name, headers: [], rows: [] };
        }

        const headers = (jsonData[0] || []).map((h) => String(h || ''));
        const rows = jsonData.slice(1).map((row) =>
          Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
        );

        // Ensure all rows have the same number of columns
        const maxCols = Math.max(headers.length, ...rows.map((r) => r.length));
        const normalizedHeaders = [...headers, ...Array(maxCols - headers.length).fill('')];
        const normalizedRows = rows.map((r) => [...r, ...Array(maxCols - r.length).fill('')]);

        return { name, headers: normalizedHeaders, rows: normalizedRows };
      });

      setSheets(parsedSheets);
      onLoad?.();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Failed to parse Excel file');
    }
  }, [data]);

  const currentSheet = sheets[activeSheet];

  if (sheets.length === 0) {
    return (
      <div className="viewer-loading">
        <div className="spinner" />
        <span>Parsing spreadsheet...</span>
      </div>
    );
  }

  return (
    <div className="renderer-excel">
      {sheets.length > 1 && (
        <div className="renderer-excel-tabs">
          {sheets.map((sheet, i) => (
            <button
              key={i}
              className={`renderer-excel-tab ${i === activeSheet ? 'active' : ''}`}
              onClick={() => setActiveSheet(i)}
            >
              {sheet.name}
            </button>
          ))}
        </div>
      )}

      {currentSheet && (
        <table>
          <thead>
            <tr>
              <th style={{ width: 40, textAlign: 'center', color: 'var(--text-muted)' }}>#</th>
              {currentSheet.headers.map((header, i) => (
                <th key={i}>{header || `Column ${i + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {currentSheet.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                <td style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)' }}>
                  {rowIdx + 1}
                </td>
                {row.map((cell, cellIdx) => (
                  <td key={cellIdx}>{cell}</td>
                ))}
              </tr>
            ))}
            {currentSheet.rows.length === 0 && (
              <tr>
                <td
                  colSpan={currentSheet.headers.length + 1}
                  style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '24px' }}
                >
                  Empty sheet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
};
