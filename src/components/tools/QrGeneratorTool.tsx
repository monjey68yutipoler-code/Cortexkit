import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { BookmarkPlus, Download } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface QrGeneratorToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const QrGeneratorTool: React.FC<QrGeneratorToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [mode, setMode] = useState<'text' | 'wifi'>('text');
  const [textValue, setTextValue] = useState('https://cortexkit.app');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [level, setLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [svgMarkup, setSvgMarkup] = useState('');

  const payload =
    mode === 'text'
      ? textValue
      : `WIFI:T:${wifiSec};S:${wifiSsid};P:${wifiPass};;`;

  useEffect(() => {
    let cancelled = false;
    if (!payload.trim()) {
      setSvgMarkup('');
      return;
    }
    QRCode.toString(payload, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: level,
      color: { dark: fgColor, light: bgColor },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });
    return () => {
      cancelled = true;
    };
  }, [payload, fgColor, bgColor, level]);

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-cortexkit-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('QR en SVG descargado', 'success');
  };

  const downloadPng = async () => {
    if (!payload.trim()) return;
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: level,
      color: { dark: fgColor, light: bgColor },
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-cortexkit-${Date.now()}.png`;
    a.click();
    onNotify('QR en PNG (1024px) descargado', 'success');
  };

  const handleSave = async () => {
    if (!payload.trim()) return;
    const isUrl = /^https?:\/\//i.test(payload.trim());
    await onSaveToBrain({
      kind: isUrl ? 'link' : 'tool',
      title: mode === 'wifi' ? `QR Wi-Fi: ${wifiSsid || 'Red'}` : `QR: ${payload.slice(0, 60)}`,
      content: payload,
      url: isUrl ? payload.trim() : '',
      sourceTool: 'Generador QR',
      tags: ['qr'],
    });
    onNotify('Contenido del QR guardado en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'text'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            URL o Texto
          </button>
          <button
            type="button"
            onClick={() => setMode('wifi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'wifi'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Red Wi-Fi
          </button>
        </div>

        {mode === 'text' ? (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Enlace, texto o dato a codificar
            </label>
            <textarea
              rows={4}
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nombre de red (SSID)
              </label>
              <input
                type="text"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder="MiRedWiFi"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Contraseña
              </label>
              <input
                type="text"
                value={wifiPass}
                onChange={(e) => setWifiPass(e.target.value)}
                disabled={wifiSec === 'nopass'}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Seguridad
              </label>
              <select
                value={wifiSec}
                onChange={(e) => setWifiSec(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="WPA">WPA / WPA2</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Sin contraseña</option>
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Módulos
            </label>
            <input
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Fondo
            </label>
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Corrección
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="w-full h-9 px-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="L">Baja (L)</option>
              <option value="M">Media (M)</option>
              <option value="Q">Alta (Q)</option>
              <option value="H">Máxima (H)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col items-center justify-between gap-4">
        <div className="w-56 h-56 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center bg-white">
          {svgMarkup ? (
            <div
              className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <span className="text-xs text-slate-400">Escribe contenido para generar QR</span>
          )}
        </div>

        <div className="w-full space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!svgMarkup}
              onClick={downloadPng}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              disabled={!svgMarkup}
              onClick={downloadSvg}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>SVG</span>
            </button>
          </div>
          <button
            type="button"
            disabled={!payload.trim()}
            onClick={handleSave}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Guardar en Segundo Cerebro</span>
          </button>
        </div>
      </div>
    </div>
  );
};
