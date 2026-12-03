import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface JsonJwtToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function decodeBase64UrlUtf8(part: string): string {
  const padded = part.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const bin = atob(base64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function sortObjectKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  if (val && typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    return Object.fromEntries(entries.map(([k, v]) => [k, sortObjectKeys(v)]));
  }
  return val;
}

export const JsonJwtTool: React.FC<JsonJwtToolProps> = ({ onSaveToBrain, onNotify }) => {
  const [tab, setTab] = useState<'json' | 'jwt' | 'encode'>('json');
  const [jsonInput, setJsonInput] = useState(
    '{"proyecto":"CortexKit","herramientas":["QR","PDF","JSON"],"activo":true}'
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jwtInput, setJwtInput] = useState('');
  const [encodeInput, setEncodeInput] = useState('');
  const [encodeOutput, setEncodeOutput] = useState('');

  const formatJson = (spaces: number, sort = false) => {
    try {
      const parsed = JSON.parse(jsonInput);
      const target = sort ? sortObjectKeys(parsed) : parsed;
      setJsonInput(JSON.stringify(target, null, spaces));
      setJsonError(null);
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'JSON inválido');
    }
  };

  const jwtDecoded = useMemo(() => {
    const raw = jwtInput.trim();
    if (!raw) return null;
    const parts = raw.split('.');
    if (parts.length < 2) return { error: 'Un JWT válido tiene al menos header.payload' };
    try {
      const header = JSON.parse(decodeBase64UrlUtf8(parts[0]));
      const payload = JSON.parse(decodeBase64UrlUtf8(parts[1]));
      const exp =
        typeof payload?.exp === 'number'
          ? new Date(payload.exp * 1000)
          : null;
      return {
        header: JSON.stringify(header, null, 2),
        payload: JSON.stringify(payload, null, 2),
        expired: exp ? exp.getTime() < Date.now() : null,
        expText: exp ? exp.toLocaleString('es-ES') : null,
      };
    } catch {
      return { error: 'No se pudo decodificar el JWT (Base64URL o JSON inválido)' };
    }
  }, [jwtInput]);

  const copyValue = async (value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    onNotify('Copiado al portapapeles', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {(
          [
            { id: 'json', label: 'JSON Formatter' },
            { id: 'jwt', label: 'Inspector JWT' },
            { id: 'encode', label: 'Base64 y URL' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'json' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => formatJson(2)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Formatear (2 esp.)
              </button>
              <button
                type="button"
                onClick={() => formatJson(4)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                4 espacios
              </button>
              <button
                type="button"
                onClick={() => formatJson(0)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                Minificar
              </button>
              <button
                type="button"
                onClick={() => formatJson(2, true)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                Ordenar claves
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyValue(jsonInput)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveToBrain({
                    kind: 'snippet',
                    title: 'Snippet JSON',
                    content: jsonInput,
                    language: 'json',
                    sourceTool: 'JSON y JWT',
                    tags: ['json'],
                  }).then(() => onNotify('JSON guardado en Segundo Cerebro', 'success'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
            </div>
          </div>

          {jsonError && (
            <p className="text-xs font-mono text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              Error de sintaxis: {jsonError}
            </p>
          )}

          <textarea
            rows={12}
            value={jsonInput}
            onChange={(e) => {
              setJsonInput(e.target.value);
              if (jsonError) setJsonError(null);
            }}
            spellCheck={false}
            className="w-full px-3.5 py-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>
      )}

      {tab === 'jwt' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Pega un token JWT (se decodifica 100% en tu navegador)
            </label>
            <textarea
              rows={3}
              value={jwtInput}
              onChange={(e) => setJwtInput(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              spellCheck={false}
              className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          {jwtDecoded && 'error' in jwtDecoded && (
            <p className="text-xs text-red-600 dark:text-red-400">{jwtDecoded.error}</p>
          )}

          {jwtDecoded && !('error' in jwtDecoded) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Header
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(jwtDecoded.header)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Copiar
                  </button>
                </div>
                <pre className="p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto text-slate-900 dark:text-slate-100">
                  {jwtDecoded.header}
                </pre>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Payload{' '}
                    {jwtDecoded.expText && (
                      <span
                        className={`ml-2 font-normal ${
                          jwtDecoded.expired
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        · {jwtDecoded.expired ? 'Expirado' : 'Vigente'} ({jwtDecoded.expText})
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(jwtDecoded.payload)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Copiar
                  </button>
                </div>
                <pre className="p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto text-slate-900 dark:text-slate-100">
                  {jwtDecoded.payload}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'encode' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <textarea
            rows={4}
            value={encodeInput}
            onChange={(e) => setEncodeInput(e.target.value)}
            placeholder="Texto o cadena codificada..."
            className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                try {
                  setEncodeOutput(encodeBase64Utf8(encodeInput));
                } catch {
                  onNotify('Error al codificar Base64', 'error');
                }
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Codificar Base64
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  setEncodeOutput(decodeBase64UrlUtf8(encodeInput.trim()));
                } catch {
                  onNotify('Base64 inválido', 'error');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              Decodificar Base64
            </button>
            <button
              type="button"
              onClick={() => setEncodeOutput(encodeURIComponent(encodeInput))}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              URL Encode
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  setEncodeOutput(decodeURIComponent(encodeInput));
                } catch {
                  onNotify('Cadena URL inválida', 'error');
                }
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              URL Decode
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Resultado
              </span>
              <button
                type="button"
                disabled={!encodeOutput}
                onClick={() => copyValue(encodeOutput)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40"
              >
                Copiar resultado
              </button>
            </div>
            <pre className="p-3 min-h-20 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-all">
              {encodeOutput || 'El resultado aparecerá aquí'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
