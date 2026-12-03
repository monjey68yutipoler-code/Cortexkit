import React, { useState } from 'react';
import JSZip from 'jszip';
import { Download, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../utils/smartDetect';

interface ProcessedImage {
  id: string;
  originalName: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  newWidth: number;
  newHeight: number;
  newSize: number;
  outputName: string;
  blob: Blob;
  previewUrl: string;
}

interface ImageStudioToolProps {
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ImageStudioTool: React.FC<ImageStudioToolProps> = ({ onNotify }) => {
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [quality, setQuality] = useState(82);
  const [maxWidth, setMaxWidth] = useState(1920);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [results, setResults] = useState<ProcessedImage[]>([]);

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setProcessing(true);
    const nextResults: ProcessedImage[] = [];

    try {
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith('image/')) continue;

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
          reader.readAsDataURL(file);
        });

        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Imagen inválida'));
          el.src = dataUrl;
        });

        const scale = maxWidth > 0 && img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        if (format === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, format, format === 'image/png' ? undefined : quality / 100)
        );
        if (!blob) continue;

        const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
        const baseName = file.name.replace(/\.[^.]+$/, '');
        nextResults.push({
          id: `${file.name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          originalName: file.name,
          originalSize: file.size,
          originalWidth: img.width,
          originalHeight: img.height,
          newWidth: targetW,
          newHeight: targetH,
          newSize: blob.size,
          outputName: `${baseName}.${ext}`,
          blob,
          previewUrl: URL.createObjectURL(blob),
        });
      }

      if (nextResults.length > 0) {
        setResults((prev) => [...nextResults, ...prev]);
        onNotify(`${nextResults.length} imagen(es) procesadas localmente`, 'success');
      } else {
        onNotify('No se encontraron imágenes válidas', 'error');
      }
    } catch {
      onNotify('Ocurrió un error al procesar las imágenes', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const downloadOne = (item: ProcessedImage) => {
    const a = document.createElement('a');
    a.href = item.previewUrl;
    a.download = item.outputName;
    a.click();
  };

  const downloadZip = async () => {
    if (results.length === 0) return;
    const zip = new JSZip();
    for (const item of results) {
      zip.file(item.outputName, item.blob);
    }
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cortexkit-imagenes-${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Archivo ZIP descargado', 'success');
  };

  const clearAll = () => {
    results.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    setResults([]);
  };

  const totalOrig = results.reduce((acc, r) => acc + r.originalSize, 0);
  const totalNew = results.reduce((acc, r) => acc + r.newSize, 0);
  const totalSavedPct =
    totalOrig > 0 ? Math.round(((totalOrig - totalNew) / totalOrig) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Formato de salida
          </label>
          <select
            value={format}
            onChange={(e) =>
              setFormat(e.target.value as 'image/webp' | 'image/jpeg' | 'image/png')
            }
            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          >
            <option value="image/webp">WebP (máxima compresión web)</option>
            <option value="image/jpeg">JPEG (compatible universal)</option>
            <option value="image/png">PNG (sin pérdida)</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Calidad
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {format === 'image/png' ? '100%' : `${quality}%`}
            </span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            disabled={format === 'image/png'}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Ancho máximo (px · 0 = original)
          </label>
          <input
            type="number"
            min={0}
            max={8000}
            value={maxWidth}
            onChange={(e) => setMaxWidth(Math.max(0, Number(e.target.value)))}
            className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          processFiles(e.dataTransfer.files);
        }}
        className={`block border border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-400'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-600 dark:hover:border-blue-400'
        }`}
      >
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {processing
            ? 'Procesando imágenes en tu navegador...'
            : dragging
            ? 'Suelta tus imágenes aquí'
            : 'Haz clic o arrastra imágenes aquí (PNG, JPG, WebP)'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Procesamiento 100% local · tus archivos no salen de tu dispositivo
        </p>
        <input
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.currentTarget.value = '';
          }}
        />
      </label>

      {results.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              {results.length} archivos · {formatBytes(totalOrig)} → {formatBytes(totalNew)} (
              {totalSavedPct >= 0 ? `-${totalSavedPct}%` : `+${Math.abs(totalSavedPct)}%`})
            </div>
            <div className="flex items-center gap-2">
              {results.length > 1 && (
                <button
                  type="button"
                  onClick={downloadZip}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  Descargar todo (.zip)
                </button>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Limpiar
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {results.map((item) => {
              const savedPct = Math.round(
                ((item.originalSize - item.newSize) / Math.max(1, item.originalSize)) * 100
              );
              return (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.previewUrl}
                      alt={item.outputName}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.outputName}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.newWidth}×{item.newHeight}px · {formatBytes(item.originalSize)} →{' '}
                        {formatBytes(item.newSize)} ·{' '}
                        <span className={savedPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                          {savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadOne(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(item.previewUrl);
                        setResults((prev) => prev.filter((r) => r.id !== item.id));
                      }}
                      aria-label="Quitar imagen"
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
