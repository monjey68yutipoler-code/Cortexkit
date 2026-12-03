import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy, ExternalLink, Sparkles } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface LinksBuilderToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type LinkTab = 'clean' | 'whatsapp';

const EXACT_TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'igsh',
  'si',
  '_hsenc',
  '_hsmi',
  'mkt_tok',
  'yclid',
  'ttclid',
  'ref_src',
  'ref_url',
  'spm',
  's_cid',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
  '__s',
]);

function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  if (EXACT_TRACKING_PARAMS.has(lower)) return true;
  return lower.startsWith('utm_') || lower.startsWith('ga_') || lower.startsWith('hsa_');
}

export const LinksBuilderTool: React.FC<LinksBuilderToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [tab, setTab] = useState<LinkTab>('clean');

  // Cleaner state
  const [rawUrl, setRawUrl] = useState(
    'https://ejemplo.com/articulo?id=42&utm_source=newsletter&utm_medium=email&fbclid=IwAR3xYz',
  );
  const [stripHash, setStripHash] = useState(false);

  // WhatsApp state
  const [phoneInput, setPhoneInput] = useState('+34 600 123 456');
  const [waMessage, setWaMessage] = useState('Hola, te escribo sobre...');
  const [waLabel, setWaLabel] = useState('');

  const cleanedResult = useMemo(() => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return { valid: false, cleanUrl: '', removed: [] as string[], kept: [] as string[] };
    }
    try {
      const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(withProto);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { valid: false, cleanUrl: '', removed: [], kept: [] };
      }

      const removed: string[] = [];
      const kept: string[] = [];
      const nextParams = new URLSearchParams();

      parsed.searchParams.forEach((value, key) => {
        if (isTrackingParam(key)) {
          removed.push(key);
        } else {
          kept.push(key);
          nextParams.append(key, value);
        }
      });

      parsed.search = nextParams.toString() ? `?${nextParams.toString()}` : '';
      if (stripHash) {
        parsed.hash = '';
      }

      return {
        valid: true,
        cleanUrl: parsed.toString(),
        removed,
        kept,
      };
    } catch {
      return { valid: false, cleanUrl: '', removed: [], kept: [] };
    }
  }, [rawUrl, stripHash]);

  const whatsappResult = useMemo(() => {
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 6 || digits.length > 15) {
      return { valid: false, digits, url: '' };
    }
    const base = `https://wa.me/${digits}`;
    const msg = waMessage.trim();
    const url = msg ? `${base}?text=${encodeURIComponent(msg)}` : base;
    return { valid: true, digits, url };
  }, [phoneInput, waMessage]);

  const handleCopy = async (value: string, label: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    onNotify(`${label} copiado al portapapeles`, 'success');
  };

  const handleSaveClean = async () => {
    if (!cleanedResult.valid) return;
    const host = new URL(cleanedResult.cleanUrl).hostname.replace(/^www\./, '');
    await onSaveToBrain({
      kind: 'link',
      title: `Enlace limpio (${host})`,
      url: cleanedResult.cleanUrl,
      content:
        cleanedResult.removed.length > 0
          ? `Parámetros eliminados: ${cleanedResult.removed.join(', ')}`
          : 'Enlace verificado sin rastreadores.',
      sourceTool: 'Limpiador de links',
      tags: ['link'],
    });
    onNotify('Enlace limpio guardado en tu Segundo Cerebro', 'success');
  };

  const handleSaveWa = async () => {
    if (!whatsappResult.valid) return;
    const title = waLabel.trim()
      ? `WhatsApp: ${waLabel.trim()}`
      : `WhatsApp +${whatsappResult.digits}`;
    await onSaveToBrain({
      kind: 'link',
      title,
      url: whatsappResult.url,
      content: waMessage.trim()
        ? `Mensaje prellenado:\n${waMessage.trim()}`
        : `Contacto directo wa.me/${whatsappResult.digits}`,
      sourceTool: 'Links WhatsApp',
      tags: ['whatsapp', 'contacto'],
    });
    onNotify('Link de WhatsApp guardado en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('clean')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'clean'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Limpiar rastreadores URL
          </button>
          <button
            type="button"
            onClick={() => setTab('whatsapp')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'whatsapp'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Creador de link WhatsApp
          </button>
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          {tab === 'clean'
            ? 'Elimina utm_*, fbclid, gclid y otros rastreadores'
            : 'Genera enlaces directos wa.me sin guardar el número'}
        </span>
      </div>

      {tab === 'clean' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Pega la URL con parámetros de seguimiento
            </label>
            <textarea
              rows={3}
              value={rawUrl}
              onChange={(e) => setRawUrl(e.target.value)}
              placeholder="https://sitio.com/pagina?utm_source=..."
              className="w-full px-3.5 py-2.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={stripHash}
                onChange={(e) => setStripHash(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              <span>Eliminar también el fragmento (#...)</span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                URL limpia
              </span>
              {cleanedResult.valid && (
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {cleanedResult.removed.length} rastreadores quitados ·{' '}
                  {cleanedResult.kept.length} parámetros útiles conservados
                </span>
              )}
            </div>

            {cleanedResult.valid ? (
              <>
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                  {cleanedResult.cleanUrl}
                </div>

                {cleanedResult.removed.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Eliminados:{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {cleanedResult.removed.join(', ')}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(cleanedResult.cleanUrl, 'Enlace limpio')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar URL limpia</span>
                  </button>
                  <a
                    href={cleanedResult.cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleSaveClean}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Guardar en Cerebro</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Introduce una URL válida para limpiarla.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Teléfono con código de país
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+52 55 1234 5678"
                className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Incluye el prefijo del país (ej. +34, +52, +54, +57, +1).
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nombre o nota rápida (opcional)
              </label>
              <input
                type="text"
                value={waLabel}
                onChange={(e) => setWaLabel(e.target.value)}
                placeholder="Ej: Proveedor envíos, Soporte tienda..."
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mensaje prellenado (opcional)
            </label>
            <textarea
              rows={3}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              placeholder="Escribe el texto que aparecerá listo para enviar..."
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Enlace directo generado
              </span>
              {whatsappResult.valid && (
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  wa.me/{whatsappResult.digits}
                </span>
              )}
            </div>

            {whatsappResult.valid ? (
              <>
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                  {whatsappResult.url}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(whatsappResult.url, 'Link de WhatsApp')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar enlace</span>
                  </button>
                  <a
                    href={whatsappResult.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir chat</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleSaveWa}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Guardar en Cerebro</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Escribe un número válido (mínimo 6 dígitos con prefijo de país).
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
