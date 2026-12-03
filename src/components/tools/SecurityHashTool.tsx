import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Copy, RefreshCw } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface SecurityHashToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function generateCryptoPassword(
  length: number,
  opts: { upper: boolean; lower: boolean; digits: boolean; symbols: boolean }
): { password: string; entropyBits: number } {
  let charset = '';
  if (opts.lower) charset += 'abcdefghijkmnopqrstuvwxyz';
  if (opts.upper) charset += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (opts.digits) charset += '23456789';
  if (opts.symbols) charset += '!@#$%^&*_-+=?';
  if (!charset) charset = 'abcdefghijkmnopqrstuvwxyz23456789';

  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[arr[i] % charset.length];
  }
  const entropyBits = Math.round(length * Math.log2(charset.length));
  return { password: out, entropyBits };
}

async function digestHex(algo: 'SHA-256' | 'SHA-1', input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest(algo, buf);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const SecurityHashTool: React.FC<SecurityHashToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [pwLen, setPwLen] = useState(20);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [pwResult, setPwResult] = useState(() =>
    generateCryptoPassword(20, { upper: true, lower: true, digits: true, symbols: true })
  );

  const [uuids, setUuids] = useState<string[]>(() =>
    Array.from({ length: 4 }, () => crypto.randomUUID())
  );

  const [hashInput, setHashInput] = useState('CortexKit');
  const [sha256, setSha256] = useState('');
  const [sha1, setSha1] = useState('');

  const regeneratePassword = () => {
    setPwResult(generateCryptoPassword(pwLen, { upper, lower, digits, symbols }));
  };

  useEffect(() => {
    regeneratePassword();
  }, [pwLen, upper, lower, digits, symbols]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([digestHex('SHA-256', hashInput), digestHex('SHA-1', hashInput)]).then(
      ([h256, h1]) => {
        if (!cancelled) {
          setSha256(h256);
          setSha1(h1);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [hashInput]);

  const copy = async (val: string) => {
    await navigator.clipboard.writeText(val);
    onNotify('Copiado al portapapeles', 'success');
  };

  const strengthLabel =
    pwResult.entropyBits >= 90
      ? 'Muy fuerte'
      : pwResult.entropyBits >= 64
      ? 'Fuerte'
      : 'Media';

  return (
    <div className="space-y-6">
      {/* Password Generator */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Generador de contraseñas seguras
          </h2>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {strengthLabel} · {pwResult.entropyBits} bits de entropía
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="flex-1 px-4 py-3 font-mono text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 break-all">
            {pwResult.password}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={regeneratePassword}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Nueva</span>
            </button>
            <button
              type="button"
              onClick={() => copy(pwResult.password)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-1">
          <div className="flex items-center gap-3 min-w-48">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Longitud
            </label>
            <input
              type="range"
              min={8}
              max={64}
              value={pwLen}
              onChange={(e) => setPwLen(Number(e.target.value))}
              className="flex-1 accent-blue-600"
            />
            <span className="font-mono tabular-nums text-xs font-semibold w-6 text-right">
              {pwLen}
            </span>
          </div>

          {(
            [
              { label: 'Mayúsculas', checked: upper, set: setUpper },
              { label: 'Minúsculas', checked: lower, set: setLower },
              { label: 'Números', checked: digits, set: setDigits },
              { label: 'Símbolos', checked: symbols, set: setSymbols },
            ] as const
          ).map((opt) => (
            <label key={opt.label} className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={opt.checked}
                onChange={(e) => opt.set(e.target.checked)}
                className="rounded accent-blue-600"
              />
              <span className="text-slate-700 dark:text-slate-300">{opt.label}</span>
            </label>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* UUID Generator */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Generador UUID v4
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUuids(Array.from({ length: 4 }, () => crypto.randomUUID()))}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              >
                Regenerar
              </button>
              <button
                type="button"
                onClick={() => copy(uuids.join('\n'))}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Copiar lote
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {uuids.map((u) => (
              <div
                key={u}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <span className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                  {u}
                </span>
                <button
                  type="button"
                  onClick={() => copy(u)}
                  aria-label="Copiar UUID"
                  className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Hash Generator */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Hashes SHA-256 / SHA-1
            </h2>
            <button
              type="button"
              onClick={() =>
                onSaveToBrain({
                  kind: 'tool',
                  title: `SHA-256 de "${hashInput.slice(0, 30)}"`,
                  content: `Texto: ${hashInput}\nSHA-256: ${sha256}\nSHA-1: ${sha1}`,
                  sourceTool: 'Claves y Hash',
                  tags: ['hash'],
                }).then(() => onNotify('Hashes guardados en Segundo Cerebro', 'success'))
              }
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Guardar</span>
            </button>
          </div>

          <input
            type="text"
            value={hashInput}
            onChange={(e) => setHashInput(e.target.value)}
            placeholder="Texto para calcular hash..."
            className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />

          <div className="space-y-2.5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-slate-500 dark:text-slate-400">SHA-256</span>
                <button
                  type="button"
                  onClick={() => copy(sha256)}
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Copiar
                </button>
              </div>
              <p className="p-2.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg break-all text-slate-800 dark:text-slate-200">
                {sha256}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-slate-500 dark:text-slate-400">SHA-1</span>
                <button
                  type="button"
                  onClick={() => copy(sha1)}
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Copiar
                </button>
              </div>
              <p className="p-2.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg break-all text-slate-800 dark:text-slate-200">
                {sha1}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
