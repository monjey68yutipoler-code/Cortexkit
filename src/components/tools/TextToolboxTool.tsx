import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface TextToolboxToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function toCamelCase(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+(.)/g, (_, chr: string) => chr.toUpperCase());
}

function toSlug(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const TextToolboxTool: React.FC<TextToolboxToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [text, setText] = useState('');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  const stats = useMemo(() => {
    const chars = text.length;
    const noSpaces = text.replace(/\s/g, '').length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text ? text.split(/\r?\n/).length : 0;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { chars, noSpaces, words, lines, readMin };
  }, [text]);

  const applyTransform = (fn: (input: string) => string) => {
    setText((prev) => fn(prev));
  };

  const handleReplace = () => {
    if (!findText) return;
    setText((prev) => prev.split(findText).join(replaceText));
    onNotify('Reemplazo aplicado', 'success');
  };

  const handleCopy = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    onNotify('Texto copiado al portapapeles', 'success');
  };

  const handleSave = async () => {
    if (!text.trim()) return;
    await onSaveToBrain({
      kind: 'note',
      title: text.trim().split(/\r?\n/)[0].slice(0, 90) || 'Texto procesado',
      content: text,
      sourceTool: 'Texto limpio',
      tags: ['texto'],
    });
    onNotify('Texto guardado en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Caracteres</span>
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {stats.chars}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Sin espacios</span>
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {stats.noSpaces}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Palabras</span>
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {stats.words}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Líneas</span>
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {stats.lines}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">Lectura</span>
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {stats.words === 0 ? '0 min' : `${stats.readMin} min`}
          </span>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            {
              label: 'Limpiar espacios',
              fn: (s: string) =>
                s
                  .replace(/[ \t]+/g, ' ')
                  .replace(/\n{3,}/g, '\n\n')
                  .split('\n')
                  .map((l) => l.trim())
                  .join('\n')
                  .trim(),
            },
            {
              label: 'Quitar duplicadas',
              fn: (s: string) => Array.from(new Set(s.split(/\r?\n/))).join('\n'),
            },
            {
              label: 'Ordenar A-Z',
              fn: (s: string) =>
                s
                  .split(/\r?\n/)
                  .sort((a, b) => a.localeCompare(b, 'es'))
                  .join('\n'),
            },
            { label: 'MAYÚSCULAS', fn: (s: string) => s.toUpperCase() },
            { label: 'minúsculas', fn: (s: string) => s.toLowerCase() },
            { label: 'Título', fn: toTitleCase },
            { label: 'camelCase', fn: toCamelCase },
            { label: 'slug-para-url', fn: toSlug },
          ].map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => applyTransform(action.fn)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-blue-600 transition-colors"
            >
              {action.label}
            </button>
          ))}
        </div>

        <textarea
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pega aquí cualquier texto para limpiarlo, contarlo o transformarlo..."
          className="w-full px-3.5 py-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
        />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Buscar..."
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 w-36"
            />
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Reemplazar con..."
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 w-36"
            />
            <button
              type="button"
              onClick={handleReplace}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Reemplazar
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!text}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </button>
            <button
              type="button"
              disabled={!text.trim()}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar en Cerebro</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
