import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface ColorUnitsToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(rgb1: [number, number, number], rgb2: [number, number, number]): number {
  const l1 = relativeLuminance(...rgb1);
  const l2 = relativeLuminance(...rgb2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export const ColorUnitsTool: React.FC<ColorUnitsToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [hex, setHex] = useState('#2563eb');
  const [unixInput, setUnixInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unitCategory, setUnitCategory] = useState<'data' | 'css' | 'temp' | 'dist'>('data');
  const [unitVal, setUnitVal] = useState('1024');

  const colorInfo = useMemo(() => {
    const valid = /^#?[0-9a-fA-F]{3,6}$/.test(hex.trim());
    const safeHex = valid
      ? (hex.startsWith('#') ? hex : `#${hex}`).toLowerCase()
      : '#2563eb';
    const [r, g, b] = hexToRgb(safeHex);
    const [h, s, l] = rgbToHsl(r, g, b);
    const onWhite = contrastRatio([r, g, b], [255, 255, 255]);
    const onSlate = contrastRatio([r, g, b], [15, 23, 42]);
    return {
      safeHex,
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: `hsl(${h}, ${s}%, ${l}%)`,
      onWhite: onWhite.toFixed(2),
      onSlate: onSlate.toFixed(2),
      passWhiteAA: onWhite >= 4.5,
      passSlateAA: onSlate >= 4.5,
    };
  }, [hex]);

  const dateInfo = useMemo(() => {
    const num = Number(unixInput.trim());
    if (Number.isNaN(num) || !unixInput.trim()) return null;
    const ms = unixInput.trim().length > 11 ? num : num * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    return {
      iso: d.toISOString(),
      local: d.toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'medium' }),
      seconds: Math.floor(ms / 1000),
      millis: ms,
    };
  }, [unixInput]);

  const unitConversions = useMemo(() => {
    const v = parseFloat(unitVal);
    if (Number.isNaN(v)) return [];
    if (unitCategory === 'data') {
      return [
        { label: 'Bytes', val: (v * 1024 * 1024).toLocaleString('es-ES') },
        { label: 'KB (de MB)', val: (v * 1024).toFixed(2) },
        { label: 'MB (base)', val: v.toFixed(2) },
        { label: 'GB (de MB)', val: (v / 1024).toFixed(4) },
      ];
    }
    if (unitCategory === 'css') {
      return [
        { label: 'px (base 16px)', val: `${v} px` },
        { label: 'rem', val: `${(v / 16).toFixed(4)} rem` },
        { label: 'pt', val: `${(v * 0.75).toFixed(2)} pt` },
      ];
    }
    if (unitCategory === 'temp') {
      return [
        { label: 'Celsius', val: `${v.toFixed(2)} °C` },
        { label: 'Fahrenheit', val: `${((v * 9) / 5 + 32).toFixed(2)} °F` },
        { label: 'Kelvin', val: `${(v + 273.15).toFixed(2)} K` },
      ];
    }
    return [
      { label: 'Kilómetros', val: `${v.toFixed(3)} km` },
      { label: 'Millas', val: `${(v * 0.621371).toFixed(3)} mi` },
      { label: 'Metros', val: `${(v * 1000).toLocaleString('es-ES')} m` },
    ];
  }, [unitCategory, unitVal]);

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    onNotify('Copiado al portapapeles', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Color & Contrast */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Color HEX / RGB / HSL y Contraste WCAG
          </h2>
          <button
            type="button"
            onClick={() =>
              onSaveToBrain({
                kind: 'tool',
                title: `Paleta / Color ${colorInfo.safeHex}`,
                content: `HEX: ${colorInfo.safeHex}\nRGB: ${colorInfo.rgb}\nHSL: ${colorInfo.hsl}\nContraste vs blanco: ${colorInfo.onWhite}:1`,
                sourceTool: 'Colores y Datos',
                tags: ['color', 'diseno'],
              }).then(() => onNotify('Color guardado en Segundo Cerebro', 'success'))
            }
            className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Guardar</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={colorInfo.safeHex.length === 7 ? colorInfo.safeHex : '#2563eb'}
              onChange={(e) => setHex(e.target.value)}
              className="w-14 h-12 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer shrink-0"
            />
            <input
              type="text"
              value={hex}
              onChange={(e) => setHex(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          {[
            { label: 'RGB', value: colorInfo.rgb },
            { label: 'HSL', value: colorInfo.hsl },
          ].map((item) => (
            <div
              key={item.label}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {item.label}
                </span>
                <span className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate block">
                  {item.value}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copy(item.value)}
                aria-label={`Copiar ${item.label}`}
                className="text-slate-400 hover:text-blue-600 shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-0.5 font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-500">Sobre blanco:</span>
              <span className={colorInfo.passWhiteAA ? 'text-emerald-600' : 'text-amber-600'}>
                {colorInfo.onWhite}:1 ({colorInfo.passWhiteAA ? 'AA OK' : 'Bajo'})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Sobre oscuro:</span>
              <span className={colorInfo.passSlateAA ? 'text-emerald-600' : 'text-amber-600'}>
                {colorInfo.onSlate}:1 ({colorInfo.passSlateAA ? 'AA OK' : 'Bajo'})
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Unix Timestamp */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Conversor Timestamp Unix
            </h2>
            <button
              type="button"
              onClick={() => setUnixInput(String(Math.floor(Date.now() / 1000)))}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              Usar ahora
            </button>
          </div>

          <input
            type="text"
            value={unixInput}
            onChange={(e) => setUnixInput(e.target.value)}
            placeholder="Segundos o milisegundos Unix..."
            className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />

          {dateInfo ? (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Local</span>
                <span className="font-medium text-slate-900 dark:text-slate-100 text-right">
                  {dateInfo.local}
                </span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">ISO 8601</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">{dateInfo.iso}</span>
              </div>
              <div className="flex justify-between gap-2 py-1">
                <span className="text-slate-500">Segundos / ms</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {dateInfo.seconds} · {dateInfo.millis}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Ingresa un timestamp válido.</p>
          )}
        </section>

        {/* Unit Converter */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Conversor de unidades
            </h2>
            <select
              value={unitCategory}
              onChange={(e) =>
                setUnitCategory(e.target.value as 'data' | 'css' | 'temp' | 'dist')
              }
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="data">Datos (MB base)</option>
              <option value="css">CSS (px base)</option>
              <option value="temp">Temperatura (°C base)</option>
              <option value="dist">Distancia (km base)</option>
            </select>
          </div>

          <input
            type="number"
            value={unitVal}
            onChange={(e) => setUnitVal(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {unitConversions.map((u) => (
              <div key={u.label} className="py-2 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">{u.label}</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {u.val}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
