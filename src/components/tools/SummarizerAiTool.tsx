import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Download,
  FileText,
  Film,
  Globe,
  Loader2,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';
import { formatBytes } from '../../utils/smartDetect';
import { MarkdownLite } from '../MarkdownLite';

interface SummarizerAiToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type SourceTab = 'pdf' | 'video' | 'web' | 'text';
type SummaryStyle = 'executive' | 'bullets' | 'study' | 'actions';
type OutputLanguage = 'es' | 'en' | 'auto';

const MAX_FILE_BYTES = 14 * 1024 * 1024;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

export const SummarizerAiTool: React.FC<SummarizerAiToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [sourceTab, setSourceTab] = useState<SourceTab>('pdf');
  const [style, setStyle] = useState<SummaryStyle>('executive');
  const [language, setLanguage] = useState<OutputLanguage>('es');
  const [customFocus, setCustomFocus] = useState('');

  // Inputs
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [videoMode, setVideoMode] = useState<'youtube' | 'file'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [webUrl, setWebUrl] = useState('');
  const [rawText, setRawText] = useState('');

  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [showRawMd, setShowRawMd] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  const isStaticHost = useMemo(
    () =>
      import.meta.env.VITE_STATIC_HOST === 'true' ||
      window.location.hostname.endsWith('.github.io'),
    []
  );

  const handleSelectPdf = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onNotify('Selecciona un archivo PDF válido.', 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      onNotify('El PDF supera el límite de 14 MB.', 'error');
      return;
    }
    setPdfFile(file);
    setErrorMsg(null);
  };

  const handleSelectMedia = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      onNotify('Selecciona un archivo de video o audio compatible.', 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      onNotify('El archivo supera el límite de 14 MB.', 'error');
      return;
    }
    setMediaFile(file);
    setErrorMsg(null);
  };

  const canSubmit = useMemo(() => {
    if (loading) return false;
    if (sourceTab === 'pdf') return Boolean(pdfFile);
    if (sourceTab === 'video') {
      return videoMode === 'youtube' ? youtubeUrl.trim().length > 8 : Boolean(mediaFile);
    }
    if (sourceTab === 'web') return webUrl.trim().length > 6;
    return rawText.trim().length >= 20;
  }, [loading, sourceTab, pdfFile, videoMode, youtubeUrl, mediaFile, webUrl, rawText]);

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (isStaticHost) {
      setErrorMsg(
        'Esta vista está publicada en hosting estático (GitHub Pages). Para resumir PDFs y videos con IA ejecuta CortexKit en un servidor Node (Render, Vercel o Cloud Run).'
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      let payload: Record<string, string> = {
        style,
        language,
        customFocus: customFocus.trim(),
      };

      if (sourceTab === 'pdf' && pdfFile) {
        const base64Data = await fileToBase64(pdfFile);
        payload = {
          ...payload,
          mode: 'pdf',
          mimeType: 'application/pdf',
          fileName: pdfFile.name,
          base64Data,
        };
      } else if (sourceTab === 'video') {
        if (videoMode === 'youtube') {
          payload = {
            ...payload,
            mode: 'video-url',
            url: youtubeUrl.trim(),
          };
        } else if (mediaFile) {
          const base64Data = await fileToBase64(mediaFile);
          payload = {
            ...payload,
            mode: 'media-file',
            mimeType: mediaFile.type || 'video/mp4',
            fileName: mediaFile.name,
            base64Data,
          };
        }
      } else if (sourceTab === 'web') {
        payload = {
          ...payload,
          mode: 'web-url',
          url: webUrl.trim(),
        };
      } else {
        payload = {
          ...payload,
          mode: 'text',
          text: rawText.trim(),
        };
      }

      const resp = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const message =
          typeof data?.error === 'string' && data.error
            ? data.error
            : 'No se pudo generar el resumen en este momento.';
        setErrorMsg(message);
        onNotify(message, 'error');
        return;
      }

      if (typeof data?.summary === 'string' && data.summary.trim()) {
        setSummary(data.summary.trim());
        onNotify('Resumen generado con éxito', 'success');
      } else {
        setErrorMsg('La respuesta llegó vacía. Intenta de nuevo.');
      }
    } catch {
      const msg = 'No se pudo conectar con el servicio de resumen.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(summary);
    onNotify('Resumen copiado al portapapeles', 'success');
  };

  const handleDownload = () => {
    if (!summary) return;
    const blob = new Blob([summary], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumen-cortexkit-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Resumen descargado en Markdown', 'success');
  };

  const handleSave = async () => {
    if (!summary) return;
    const sourceLabel =
      sourceTab === 'pdf' && pdfFile
        ? pdfFile.name
        : sourceTab === 'video'
          ? videoMode === 'youtube'
            ? youtubeUrl.trim()
            : mediaFile?.name || 'Video'
          : sourceTab === 'web'
            ? webUrl.trim()
            : rawText.trim().split(/\r?\n/)[0].slice(0, 60) || 'Texto';

    const urlToAttach =
      sourceTab === 'video' && videoMode === 'youtube'
        ? youtubeUrl.trim()
        : sourceTab === 'web'
          ? webUrl.trim()
          : '';

    await onSaveToBrain({
      kind: 'note',
      title: `Resumen: ${sourceLabel}`.slice(0, 120),
      content: urlToAttach ? `${summary}\n\nFuente: ${urlToAttach}` : summary,
      sourceTool: 'Resumidor IA',
      tags: ['resumen', sourceTab],
    });
    onNotify('Resumen guardado en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      {isStaticHost && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 text-xs text-amber-900 dark:text-amber-200">
          El Resumidor IA necesita ejecutarse con servidor Node (por ejemplo en Render, Vercel o
          Cloud Run). En GitHub Pages estático las demás herramientas locales siguen funcionando al
          100%.
        </div>
      )}

      <form
        onSubmit={handleSummarize}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        {/* Source Type Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
            {[
              { id: 'pdf' as const, label: 'PDF', icon: FileText },
              { id: 'video' as const, label: 'Video / Audio', icon: Film },
              { id: 'web' as const, label: 'Artículo Web', icon: Globe },
              { id: 'text' as const, label: 'Texto largo', icon: Type },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSourceTab(tab.id);
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    sourceTab === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            Procesamiento seguro en servidor
          </span>
        </div>

        {/* Source Input Area */}
        {sourceTab === 'pdf' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleSelectPdf(e.dataTransfer.files?.[0]);
            }}
            onClick={() => pdfInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-300 dark:border-slate-700 hover:border-blue-500 bg-slate-50 dark:bg-slate-950/60'
            }`}
          >
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => handleSelectPdf(e.target.files?.[0])}
            />
            <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400" />
            {pdfFile ? (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {pdfFile.name}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatBytes(pdfFile.size)} · Haz clic para cambiar de PDF
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Arrastra un PDF aquí o haz clic para seleccionarlo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ideal para apuntes, reportes, contratos o libros (máx. 14 MB)
                </p>
              </div>
            )}
          </div>
        )}

        {sourceTab === 'video' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVideoMode('youtube')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  videoMode === 'youtube'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                Enlace de YouTube
              </button>
              <button
                type="button"
                onClick={() => setVideoMode('file')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  videoMode === 'file'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                Subir video o audio (máx. 14 MB)
              </button>
            </div>

            {videoMode === 'youtube' ? (
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  URL pública de YouTube
                </label>
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3.5 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
            ) : (
              <div
                onClick={() => mediaInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-xl p-6 text-center cursor-pointer bg-slate-50 dark:bg-slate-950/60"
              >
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp4,.webm,.mov,.mp3,.wav,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => handleSelectMedia(e.target.files?.[0])}
                />
                <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                {mediaFile ? (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {mediaFile.name}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatBytes(mediaFile.size)} · Haz clic para cambiar archivo
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Sube un clip de video o nota de voz (MP4, WebM, MP3, WAV, M4A)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ideal para clases grabadas, reuniones cortas o audios (máx. 14 MB)
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {sourceTab === 'web' && (
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              URL de artículo, documentación o noticia pública
            </label>
            <input
              type="url"
              value={webUrl}
              onChange={(e) => setWebUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </div>
        )}

        {sourceTab === 'text' && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-500 dark:text-slate-400">
                Pega apuntes, transcripciones o artículos largos
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {rawText.length} / 60,000
              </span>
            </div>
            <textarea
              rows={6}
              maxLength={60000}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Pega aquí el texto (mínimo 20 caracteres)..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </div>
        )}

        {/* Style & Language Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Tipo de resumen
            </label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as SummaryStyle)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="executive">Resumen ejecutivo (completo)</option>
              <option value="bullets">Puntos clave directos</option>
              <option value="study">Modo estudio (conceptos + preguntas)</option>
              <option value="actions">Plan de acción (checklist)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Idioma de salida
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as OutputLanguage)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="es">Español</option>
              <option value="en">Inglés</option>
              <option value="auto">Mismo idioma del contenido</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Enfoque opcional
            </label>
            <input
              type="text"
              maxLength={300}
              value={customFocus}
              onChange={(e) => setCustomFocus(e.target.value)}
              placeholder="Ej: fechas, precios, fórmulas..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Analizando y resumiendo...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generar resumen</span>
              </>
            )}
          </button>
        </div>
      </form>

      {summary && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Resumen generado
              </span>
              <button
                type="button"
                onClick={() => setShowRawMd((prev) => !prev)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {showRawMd ? 'Ver formateado' : 'Ver Markdown'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar .md</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Guardar en Cerebro</span>
              </button>
            </div>
          </div>

          <div className="p-5">
            {showRawMd ? (
              <pre className="p-3 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {summary}
              </pre>
            ) : (
              <MarkdownLite content={summary} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
