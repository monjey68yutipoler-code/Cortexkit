import React, { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { ArrowDown, ArrowUp, Download, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/smartDetect';

interface LoadedPdf {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  bytes: Uint8Array;
}

interface PdfStudioToolProps {
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function parsePageRanges(spec: string, maxPage: number): number[] {
  const result = new Set<number>();
  const parts = spec.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-');
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(maxPage, parseInt(bStr, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
        for (let i = a; i <= b; i++) result.add(i - 1);
      }
    } else {
      const p = parseInt(part, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= maxPage) result.add(p - 1);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export const PdfStudioTool: React.FC<PdfStudioToolProps> = ({ onNotify }) => {
  const [mode, setMode] = useState<'merge' | 'split'>('merge');
  const [pdfs, setPdfs] = useState<LoadedPdf[]>([]);
  const [splitTarget, setSplitTarget] = useState<LoadedPdf | null>(null);
  const [pageRange, setPageRange] = useState('1-2');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleLoadMergeFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    try {
      const loaded: LoadedPdf[] = [];
      for (const file of Array.from(fileList)) {
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) continue;
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const doc = await PDFDocument.load(bytes);
        loaded.push({
          id: `${file.name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          bytes,
        });
      }
      if (loaded.length > 0) {
        setPdfs((prev) => [...prev, ...loaded]);
        onNotify(`${loaded.length} PDF(s) cargados`, 'success');
      } else {
        onNotify('Selecciona archivos PDF válidos', 'error');
      }
    } catch {
      onNotify('No se pudo leer uno de los PDFs (puede estar protegido)', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSplitFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes);
      const count = doc.getPageCount();
      setSplitTarget({
        id: `split_${Date.now()}`,
        name: file.name,
        size: file.size,
        pageCount: count,
        bytes,
      });
      setPageRange(count > 1 ? `1-${Math.min(2, count)}` : '1');
      onNotify(`PDF cargado (${count} páginas)`, 'success');
    } catch {
      onNotify('No se pudo abrir el PDF (puede estar cifrado)', 'error');
    } finally {
      setBusy(false);
    }
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= pdfs.length) return;
    setPdfs((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const mergeAndDownload = async () => {
    if (pdfs.length < 2) {
      onNotify('Agrega al menos 2 PDFs para unirlos', 'error');
      return;
    }
    setBusy(true);
    try {
      const merged = await PDFDocument.create();
      for (const item of pdfs) {
        const src = await PDFDocument.load(item.bytes);
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const outBytes = await merged.save();
      const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cortexkit-unido-${Date.now()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('PDF unido descargado correctamente', 'success');
    } catch {
      onNotify('Error al unir los documentos PDF', 'error');
    } finally {
      setBusy(false);
    }
  };

  const extractRangeDownload = async () => {
    if (!splitTarget) return;
    const indices = parsePageRanges(pageRange, splitTarget.pageCount);
    if (indices.length === 0) {
      onNotify(`Indica páginas válidas entre 1 y ${splitTarget.pageCount}`, 'error');
      return;
    }
    setBusy(true);
    try {
      const src = await PDFDocument.load(splitTarget.bytes);
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, indices);
      pages.forEach((p) => out.addPage(p));
      const outBytes = await out.save();
      const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `extracto-${splitTarget.name}`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(`${indices.length} página(s) extraídas`, 'success');
    } catch {
      onNotify('Error al extraer páginas', 'error');
    } finally {
      setBusy(false);
    }
  };

  const splitAllToZip = async () => {
    if (!splitTarget) return;
    setBusy(true);
    try {
      const src = await PDFDocument.load(splitTarget.bytes);
      const zip = new JSZip();
      const base = splitTarget.name.replace(/\.pdf$/i, '');
      for (let i = 0; i < src.getPageCount(); i++) {
        const single = await PDFDocument.create();
        const [page] = await single.copyPages(src, [i]);
        single.addPage(page);
        const outBytes = await single.save();
        zip.file(`${base}-pag-${i + 1}.pdf`, outBytes);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}-paginas.zip`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Todas las páginas exportadas en ZIP', 'success');
    } catch {
      onNotify('Error al dividir el PDF', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => setMode('merge')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            mode === 'merge'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Unir PDFs
        </button>
        <button
          type="button"
          onClick={() => setMode('split')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
            mode === 'split'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Extraer o dividir páginas
        </button>
      </div>

      {mode === 'merge' ? (
        <div className="space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleLoadMergeFiles(e.dataTransfer.files);
            }}
            className={`block border border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              dragging
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-400'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-600'
            }`}
          >
            <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {busy
                ? 'Cargando PDFs...'
                : dragging
                ? 'Suelta tus PDFs aquí'
                : 'Selecciona o arrastra 2 o más PDFs para unir'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Ordena los documentos y únelos sin subir nada a ningún servidor
            </p>
            <input
              type="file"
              multiple
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleLoadMergeFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {pdfs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {pdfs.length} PDFs ·{' '}
                  {pdfs.reduce((sum, p) => sum + p.pageCount, 0)} páginas totales
                </span>
                <button
                  type="button"
                  disabled={busy || pdfs.length < 2}
                  onClick={mergeAndDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unir y descargar PDF</span>
                </button>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {pdfs.map((item, idx) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {idx + 1}. {item.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.pageCount} pág. · {formatBytes(item.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label="Subir"
                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pdfs.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label="Bajar"
                        className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfs((prev) => prev.filter((p) => p.id !== item.id))}
                        aria-label="Quitar PDF"
                        className="p-1.5 rounded text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleLoadSplitFile(e.dataTransfer.files?.[0]);
            }}
            className={`block border border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              dragging
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-400'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-600'
            }`}
          >
            <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {splitTarget
                ? splitTarget.name
                : dragging
                ? 'Suelta tu PDF aquí'
                : 'Selecciona o arrastra un PDF para dividir o extraer páginas'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {splitTarget
                ? `${splitTarget.pageCount} páginas · ${formatBytes(splitTarget.size)}`
                : 'Extrae rangos como 1-3, 5 o exporta cada página por separado'}
            </p>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleLoadSplitFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {splitTarget && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Rango de páginas a extraer (1 a {splitTarget.pageCount})
                </label>
                <input
                  type="text"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="Ej: 1-3, 5"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={extractRangeDownload}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  Extraer rango (PDF)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={splitAllToZip}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Separar todas (.zip)
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
