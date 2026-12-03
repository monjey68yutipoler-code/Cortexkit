import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy, Download } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface TableConverterToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type DelimiterMode = 'auto' | ',' | ';' | '\t';
type OutputFormat = 'table' | 'markdown' | 'json' | 'csv';

interface ParsedTable {
  headers: string[];
  rows: string[][];
  detectedFormat: 'json' | 'tsv' | 'csv';
  error?: string;
}

function detectDelimiter(sample: string): ',' | ';' | '\t' {
  const firstLine = sample.split(/\r?\n/)[0] || '';
  const counts = {
    '\t': (firstLine.match(/\t/g) || []).length,
    ';': (firstLine.match(/;/g) || []).length,
    ',': (firstLine.match(/,/g) || []).length,
  };
  if (counts['\t'] >= counts[';'] && counts['\t'] >= counts[','] && counts['\t'] > 0) {
    return '\t';
  }
  if (counts[';'] > counts[',']) {
    return ';';
  }
  return ',';
}

function parseDelimited(input: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c !== ''));
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function parseInputData(raw: string, delimiterMode: DelimiterMode): ParsedTable {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { headers: [], rows: [], detectedFormat: 'csv' };
  }

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed) ? parsed : [parsed];
      if (list.length === 0) {
        return { headers: [], rows: [], detectedFormat: 'json' };
      }
      const headerSet = new Set<string>();
      for (const entry of list) {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          Object.keys(entry as Record<string, unknown>).forEach((k) => headerSet.add(k));
        }
      }
      if (headerSet.size === 0) {
        return {
          headers: ['valor'],
          rows: list.map((item) => [typeof item === 'string' ? item : JSON.stringify(item)]),
          detectedFormat: 'json',
        };
      }
      const headers = Array.from(headerSet);
      const rows = list.map((entry) => {
        const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        return headers.map((h) => {
          const val = obj[h];
          if (val === null || val === undefined) return '';
          if (typeof val === 'object') return JSON.stringify(val);
          return String(val);
        });
      });
      return { headers, rows, detectedFormat: 'json' };
    } catch {
      return {
        headers: [],
        rows: [],
        detectedFormat: 'json',
        error: 'El JSON no es válido. Revisa comillas o llaves.',
      };
    }
  }

  const delimiter = delimiterMode === 'auto' ? detectDelimiter(trimmed) : delimiterMode;
  const matrix = parseDelimited(trimmed, delimiter);
  if (matrix.length === 0) {
    return { headers: [], rows: [], detectedFormat: delimiter === '\t' ? 'tsv' : 'csv' };
  }

  const maxCols = matrix.reduce((max, r) => Math.max(max, r.length), 0);
  const headers = Array.from({ length: maxCols }, (_, idx) => matrix[0][idx] || `Columna ${idx + 1}`);
  const rows = matrix.slice(1).map((r) =>
    Array.from({ length: maxCols }, (_, idx) => r[idx] ?? ''),
  );

  return {
    headers,
    rows,
    detectedFormat: delimiter === '\t' ? 'tsv' : 'csv',
  };
}

const SAMPLE_CSV = `Herramienta,Uso principal,Costo
CortexKit,Segundo cerebro y utilidades,Gratis
Markdown,Notas rápidas y docs,Gratis
JSON,Intercambio de datos,Estándar`;

export const TableConverterTool: React.FC<TableConverterToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [rawInput, setRawInput] = useState(SAMPLE_CSV);
  const [delimiterMode, setDelimiterMode] = useState<DelimiterMode>('auto');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('table');

  const parsed = useMemo(
    () => parseInputData(rawInput, delimiterMode),
    [rawInput, delimiterMode],
  );

  const outputs = useMemo(() => {
    if (parsed.headers.length === 0) {
      return { markdown: '', json: '', csv: '' };
    }

    const mdHeader = `| ${parsed.headers.map(escapeMarkdownCell).join(' | ')} |`;
    const mdSep = `| ${parsed.headers.map(() => '---').join(' | ')} |`;
    const mdRows = parsed.rows.map(
      (r) => `| ${r.map(escapeMarkdownCell).join(' | ')} |`,
    );
    const markdown = [mdHeader, mdSep, ...mdRows].join('\n');

    const jsonObjects = parsed.rows.map((r) => {
      const obj: Record<string, string> = {};
      parsed.headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? '';
      });
      return obj;
    });
    const json = JSON.stringify(jsonObjects, null, 2);

    const csvLines = [
      parsed.headers.map(escapeCsvCell).join(','),
      ...parsed.rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const csv = csvLines.join('\n');

    return { markdown, json, csv };
  }, [parsed]);

  const activeTextOutput =
    outputFormat === 'json'
      ? outputs.json
      : outputFormat === 'csv'
        ? outputs.csv
        : outputs.markdown;

  const handleCopy = async () => {
    if (!activeTextOutput) return;
    await navigator.clipboard.writeText(activeTextOutput);
    const label =
      outputFormat === 'json'
        ? 'JSON'
        : outputFormat === 'csv'
          ? 'CSV'
          : 'Tabla Markdown';
    onNotify(`${label} copiado al portapapeles`, 'success');
  };

  const handleDownload = () => {
    if (!activeTextOutput) return;
    const ext = outputFormat === 'json' ? 'json' : outputFormat === 'csv' ? 'csv' : 'md';
    const mime =
      outputFormat === 'json'
        ? 'application/json'
        : outputFormat === 'csv'
          ? 'text/csv;charset=utf-8'
          : 'text/markdown;charset=utf-8';
    const blob = new Blob([activeTextOutput], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cortexkit-tabla.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Archivo .${ext} descargado`, 'success');
  };

  const handleSave = async () => {
    if (parsed.headers.length === 0) return;
    const isJson = outputFormat === 'json';
    await onSaveToBrain({
      kind: isJson ? 'snippet' : 'note',
      title: `Tabla (${parsed.rows.length} filas · ${parsed.headers.length} cols)`,
      content: isJson ? outputs.json : outputs.markdown,
      language: isJson ? 'json' : 'markdown',
      sourceTool: 'Tablas CSV/JSON',
      tags: ['tabla', isJson ? 'json' : 'markdown'],
    });
    onNotify('Tabla guardada en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Pega datos de Excel, Google Sheets, CSV o un arreglo JSON
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Detectado:{' '}
              <span className="font-mono uppercase">{parsed.detectedFormat}</span>
              {parsed.headers.length > 0 && (
                <>
                  {' '}
                  · <span className="font-mono tabular-nums">{parsed.headers.length}</span> columnas ·{' '}
                  <span className="font-mono tabular-nums">{parsed.rows.length}</span> filas
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400">Separador:</label>
            <select
              value={delimiterMode}
              onChange={(e) => setDelimiterMode(e.target.value as DelimiterMode)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="auto">Automático</option>
              <option value=",">Coma (,)</option>
              <option value=";">Punto y coma (;)</option>
              <option value="&#9;">Tabulador (Excel)</option>
            </select>
          </div>
        </div>

        <textarea
          rows={6}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder="Pega filas copiadas de Excel/Sheets, texto CSV o JSON..."
          className="w-full px-3 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
        />

        {parsed.error && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{parsed.error}</p>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
            {[
              { id: 'table' as const, label: 'Tabla visual' },
              { id: 'markdown' as const, label: 'Markdown' },
              { id: 'json' as const, label: 'JSON' },
              { id: 'csv' as const, label: 'CSV limpio' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOutputFormat(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  outputFormat === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={parsed.headers.length === 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </button>
            <button
              type="button"
              disabled={parsed.headers.length === 0}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar</span>
            </button>
            <button
              type="button"
              disabled={parsed.headers.length === 0}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar en Cerebro</span>
            </button>
          </div>
        </div>

        {parsed.headers.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Pega una tabla o JSON válido arriba para ver la conversión.
          </div>
        ) : outputFormat === 'table' ? (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-mono tabular-nums text-[11px] text-slate-400 w-10">
                    #
                  </th>
                  {parsed.headers.map((header, idx) => (
                    <th
                      key={idx}
                      className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {parsed.rows.map((row, rowIdx) => (
                  <tr
                    key={rowIdx}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
                      {rowIdx + 1}
                    </td>
                    {row.map((cell, colIdx) => (
                      <td
                        key={colIdx}
                        className="px-3 py-2 text-slate-700 dark:text-slate-300 tabular-nums"
                      >
                        {cell || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre className="max-h-96 overflow-auto p-4 font-mono text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 whitespace-pre">
            {activeTextOutput}
          </pre>
        )}
      </div>
    </div>
  );
};
