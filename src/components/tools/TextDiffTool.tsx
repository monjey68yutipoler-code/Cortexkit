import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, BookmarkPlus, Copy, Trash2 } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface TextDiffToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

interface DiffLine {
  type: 'equal' | 'add' | 'remove';
  text: string;
  lineA: number | null;
  lineB: number | null;
}

const MAX_LCS_LINES = 800;

function computeLineDiff(
  rawA: string,
  rawB: string,
  ignoreCase: boolean,
  ignoreWhitespace: boolean,
): { lines: DiffLine[]; truncated: boolean } {
  const linesA = rawA ? rawA.split(/\r?\n/) : [];
  const linesB = rawB ? rawB.split(/\r?\n/) : [];

  const normalize = (line: string) => {
    let out = line;
    if (ignoreWhitespace) out = out.trim().replace(/\s+/g, ' ');
    if (ignoreCase) out = out.toLowerCase();
    return out;
  };

  if (linesA.length * linesB.length > MAX_LCS_LINES * MAX_LCS_LINES) {
    const maxLen = Math.max(linesA.length, linesB.length);
    const fallback: DiffLine[] = [];
    for (let i = 0; i < maxLen; i += 1) {
      const hasA = i < linesA.length;
      const hasB = i < linesB.length;
      if (hasA && hasB && normalize(linesA[i]) === normalize(linesB[i])) {
        fallback.push({ type: 'equal', text: linesB[i], lineA: i + 1, lineB: i + 1 });
      } else {
        if (hasA) fallback.push({ type: 'remove', text: linesA[i], lineA: i + 1, lineB: null });
        if (hasB) fallback.push({ type: 'add', text: linesB[i], lineA: null, lineB: i + 1 });
      }
    }
    return { lines: fallback, truncated: true };
  }

  const n = linesA.length;
  const m = linesB.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

  for (let i = n - 1; i >= 0; i -= 1) {
    const normA = normalize(linesA[i]);
    for (let j = m - 1; j >= 0; j -= 1) {
      if (normA === normalize(linesB[j])) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (normalize(linesA[i]) === normalize(linesB[j])) {
      result.push({ type: 'equal', text: linesB[j], lineA: i + 1, lineB: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'remove', text: linesA[i], lineA: i + 1, lineB: null });
      i += 1;
    } else {
      result.push({ type: 'add', text: linesB[j], lineA: null, lineB: j + 1 });
      j += 1;
    }
  }
  while (i < n) {
    result.push({ type: 'remove', text: linesA[i], lineA: i + 1, lineB: null });
    i += 1;
  }
  while (j < m) {
    result.push({ type: 'add', text: linesB[j], lineA: null, lineB: j + 1 });
    j += 1;
  }

  return { lines: result, truncated: false };
}

export const TextDiffTool: React.FC<TextDiffToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [textA, setTextA] = useState(
    'Plan mensual: $12\nLímite: 5 proyectos\nSoporte por correo',
  );
  const [textB, setTextB] = useState(
    'Plan mensual: $15\nLímite: proyectos ilimitados\nSoporte por correo\nExportación automática',
  );
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);

  const { lines, truncated } = useMemo(
    () => computeLineDiff(textA, textB, ignoreCase, ignoreWhitespace),
    [textA, textB, ignoreCase, ignoreWhitespace],
  );

  const counts = useMemo(() => {
    let added = 0;
    let removed = 0;
    let same = 0;
    for (const line of lines) {
      if (line.type === 'add') added += 1;
      else if (line.type === 'remove') removed += 1;
      else same += 1;
    }
    return { added, removed, same };
  }, [lines]);

  const visibleLines = useMemo(
    () => (onlyChanges ? lines.filter((l) => l.type !== 'equal') : lines),
    [lines, onlyChanges],
  );

  const unifiedDiff = useMemo(() => {
    return lines
      .map((l) => {
        const prefix = l.type === 'add' ? '+ ' : l.type === 'remove' ? '- ' : '  ';
        return `${prefix}${l.text}`;
      })
      .join('\n');
  }, [lines]);

  const handleSwap = () => {
    setTextA(textB);
    setTextB(textA);
  };

  const handleCopy = async () => {
    if (!unifiedDiff) return;
    await navigator.clipboard.writeText(unifiedDiff);
    onNotify('Diferencias copiadas al portapapeles', 'success');
  };

  const handleSave = async () => {
    if (!textA.trim() && !textB.trim()) return;
    await onSaveToBrain({
      kind: 'note',
      title: `Diff (+${counts.added} / -${counts.removed} líneas)`,
      content: `\`\`\`diff\n${unifiedDiff}\n\`\`\``,
      sourceTool: 'Comparador Diff',
      tags: ['diff'],
    });
    onNotify('Comparación guardada en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreCase}
              onChange={(e) => setIgnoreCase(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700"
            />
            <span>Ignorar mayúsculas</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(e) => setIgnoreWhitespace(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700"
            />
            <span>Ignorar espacios extra</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyChanges}
              onChange={(e) => setOnlyChanges(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700"
            />
            <span>Solo cambios</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Invertir A/B</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTextA('');
              setTextB('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpiar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Texto original (A)
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {textA ? textA.split(/\r?\n/).length : 0} líneas
            </span>
          </div>
          <textarea
            rows={7}
            value={textA}
            onChange={(e) => setTextA(e.target.value)}
            placeholder="Pega aquí la versión anterior..."
            className="w-full px-3 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Texto modificado (B)
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {textB ? textB.split(/\r?\n/).length : 0} líneas
            </span>
          </div>
          <textarea
            rows={7}
            value={textB}
            onChange={(e) => setTextB(e.target.value)}
            placeholder="Pega aquí la versión nueva..."
            className="w-full px-3 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              +{counts.added} agregadas
            </span>
            <span className="mx-2 text-slate-400">·</span>
            <span className="text-rose-700 dark:text-rose-400 font-semibold">
              -{counts.removed} eliminadas
            </span>
            <span className="mx-2 text-slate-400">·</span>
            <span>{counts.same} iguales</span>
            {truncated && (
              <span className="ml-2 text-amber-700 dark:text-amber-400">
                (comparación rápida por tamaño)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={lines.length === 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar diff</span>
            </button>
            <button
              type="button"
              disabled={!textA.trim() && !textB.trim()}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar en Cerebro</span>
            </button>
          </div>
        </div>

        {visibleLines.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {lines.length === 0
              ? 'Escribe o pega texto arriba para ver la comparación.'
              : 'No hay diferencias entre ambos textos.'}
          </div>
        ) : (
          <div className="max-h-96 overflow-auto font-mono text-xs divide-y divide-slate-100 dark:divide-slate-800/60">
            {visibleLines.map((line, idx) => {
              const rowClass =
                line.type === 'add'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200'
                  : line.type === 'remove'
                    ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-950 dark:text-rose-200'
                    : 'text-slate-700 dark:text-slate-300';
              const marker = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
              return (
                <div key={idx} className={`flex items-start px-3 py-1.5 ${rowClass}`}>
                  <span className="w-9 shrink-0 tabular-nums text-right pr-2 text-slate-400 select-none">
                    {line.lineA ?? ''}
                  </span>
                  <span className="w-9 shrink-0 tabular-nums text-right pr-2 text-slate-400 select-none">
                    {line.lineB ?? ''}
                  </span>
                  <span className="w-5 shrink-0 font-bold select-none text-center">
                    {marker}
                  </span>
                  <span className="whitespace-pre-wrap break-all flex-1">
                    {line.text || ' '}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
