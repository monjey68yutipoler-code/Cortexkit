import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Copy } from 'lucide-react';
import { NewVaultItemInput } from '../../types/cortex';

interface QuickCalcToolProps {
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type CalcMode = 'percent' | 'rule3' | 'split';

function formatNum(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

function parseInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return NaN;
  return Number(normalized);
}

export const QuickCalcTool: React.FC<QuickCalcToolProps> = ({
  onSaveToBrain,
  onNotify,
}) => {
  const [mode, setMode] = useState<CalcMode>('percent');

  // Percent state
  const [pctRate, setPctRate] = useState('15');
  const [pctBase, setPctBase] = useState('120');
  const [changeFrom, setChangeFrom] = useState('80');
  const [changeTo, setChangeTo] = useState('100');

  // Rule of 3 state
  const [r3A, setR3A] = useState('4');
  const [r3B, setR3B] = useState('25');
  const [r3C, setR3C] = useState('10');
  const [r3Inverse, setR3Inverse] = useState(false);

  // Split bill state
  const [billAmount, setBillAmount] = useState('148.50');
  const [tipPct, setTipPct] = useState('10');
  const [peopleCount, setPeopleCount] = useState('4');
  const [billLabel, setBillLabel] = useState('');

  const percentResults = useMemo(() => {
    const rate = parseInput(pctRate);
    const base = parseInput(pctBase);
    const validBasic = Number.isFinite(rate) && Number.isFinite(base);
    const portion = validBasic ? (base * rate) / 100 : NaN;
    const discounted = validBasic ? base - portion : NaN;
    const increased = validBasic ? base + portion : NaN;

    const from = parseInput(changeFrom);
    const to = parseInput(changeTo);
    const validChange = Number.isFinite(from) && Number.isFinite(to) && from !== 0;
    const delta = validChange ? to - from : NaN;
    const deltaPct = validChange ? (delta / from) * 100 : NaN;
    const shareOf = validChange ? (from / to) * 100 : NaN;

    return { portion, discounted, increased, delta, deltaPct, shareOf };
  }, [pctRate, pctBase, changeFrom, changeTo]);

  const rule3Result = useMemo(() => {
    const a = parseInput(r3A);
    const b = parseInput(r3B);
    const c = parseInput(r3C);
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
      return NaN;
    }
    if (r3Inverse) {
      if (c === 0) return NaN;
      return (a * b) / c;
    }
    if (a === 0) return NaN;
    return (b * c) / a;
  }, [r3A, r3B, r3C, r3Inverse]);

  const splitResults = useMemo(() => {
    const base = parseInput(billAmount);
    const tip = parseInput(tipPct);
    const people = Math.max(1, Math.floor(parseInput(peopleCount) || 0));
    if (!Number.isFinite(base) || !Number.isFinite(tip) || base < 0) {
      return { tipAmount: NaN, total: NaN, perPerson: NaN, people };
    }
    const tipAmount = (base * Math.max(0, tip)) / 100;
    const total = base + tipAmount;
    const perPerson = total / people;
    return { tipAmount, total, perPerson, people };
  }, [billAmount, tipPct, peopleCount]);

  const summaryText = useMemo(() => {
    if (mode === 'percent') {
      const lines = [
        `${pctRate || 0}% de ${pctBase || 0} = ${formatNum(percentResults.portion, 4)}`,
        `Con descuento (-${pctRate || 0}%): ${formatNum(percentResults.discounted, 2)}`,
        `Con recargo (+${pctRate || 0}%): ${formatNum(percentResults.increased, 2)}`,
      ];
      if (Number.isFinite(percentResults.deltaPct)) {
        const sign = percentResults.deltaPct >= 0 ? '+' : '';
        lines.push(
          `Variación de ${changeFrom} a ${changeTo}: ${sign}${formatNum(percentResults.deltaPct, 2)}% (${sign}${formatNum(percentResults.delta, 2)})`,
        );
      }
      return lines.join('\n');
    }

    if (mode === 'rule3') {
      return [
        `Regla de 3 ${r3Inverse ? 'inversa' : 'directa'}`,
        `Si ${r3A || '?'} -> ${r3B || '?'}`,
        `Entonces ${r3C || '?'} -> ${formatNum(rule3Result, 4)}`,
      ].join('\n');
    }

    const header = billLabel.trim() ? `Cuenta: ${billLabel.trim()}` : 'División de gastos';
    return [
      header,
      `Base: ${formatNum(parseInput(billAmount), 2)} · Propina (${tipPct || 0}%): ${formatNum(splitResults.tipAmount, 2)}`,
      `Total: ${formatNum(splitResults.total, 2)} entre ${splitResults.people} personas = ${formatNum(splitResults.perPerson, 2)} c/u`,
    ].join('\n');
  }, [
    mode,
    pctRate,
    pctBase,
    percentResults,
    changeFrom,
    changeTo,
    r3A,
    r3B,
    r3C,
    r3Inverse,
    rule3Result,
    billLabel,
    billAmount,
    tipPct,
    splitResults,
  ]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(summaryText);
    onNotify('Resultado copiado al portapapeles', 'success');
  };

  const handleSave = async () => {
    const title =
      mode === 'percent'
        ? `Cálculo: ${pctRate || 0}% de ${pctBase || 0}`
        : mode === 'rule3'
          ? `Regla de 3: ${r3C || '?'} -> ${formatNum(rule3Result, 2)}`
          : billLabel.trim()
            ? `Gasto dividido: ${billLabel.trim()}`
            : `División entre ${splitResults.people}: ${formatNum(splitResults.perPerson, 2)} c/u`;

    await onSaveToBrain({
      kind: 'note',
      title,
      content: summaryText,
      sourceTool: 'Calculadora rápida',
      tags: ['calculo'],
    });
    onNotify('Cálculo guardado en tu Segundo Cerebro', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
          {[
            { id: 'percent' as const, label: 'Porcentajes' },
            { id: 'rule3' as const, label: 'Regla de 3' },
            { id: 'split' as const, label: 'Dividir cuenta' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar resumen</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Guardar en Cerebro</span>
          </button>
        </div>
      </div>

      {mode === 'percent' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Porcentaje, descuento y recargo
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Porcentaje (%)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pctRate}
                  onChange={(e) => setPctRate(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Cantidad base
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={pctBase}
                  onChange={(e) => setPctBase(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  El {pctRate || 0}% es
                </span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {formatNum(percentResults.portion, 4)}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  - {pctRate || 0}% descuento
                </span>
                <span className="font-mono tabular-nums text-lg font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatNum(percentResults.discounted, 2)}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  + {pctRate || 0}% recargo
                </span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {formatNum(percentResults.increased, 2)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Variación entre dos valores
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Valor inicial (A)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={changeFrom}
                  onChange={(e) => setChangeFrom(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Valor final (B)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={changeTo}
                  onChange={(e) => setChangeTo(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Cambio %
                </span>
                <span
                  className={`font-mono tabular-nums text-lg font-semibold ${
                    !Number.isFinite(percentResults.deltaPct)
                      ? 'text-slate-900 dark:text-slate-100'
                      : percentResults.deltaPct >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {Number.isFinite(percentResults.deltaPct)
                    ? `${percentResults.deltaPct >= 0 ? '+' : ''}${formatNum(percentResults.deltaPct, 2)}%`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Diferencia
                </span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {Number.isFinite(percentResults.delta)
                    ? `${percentResults.delta >= 0 ? '+' : ''}${formatNum(percentResults.delta, 2)}`
                    : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  A es % de B
                </span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {Number.isFinite(percentResults.shareOf)
                    ? `${formatNum(percentResults.shareOf, 2)}%`
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'rule3' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Regla de 3 rápida
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {r3Inverse
                  ? 'Inversa: cuando A sube, B baja proporcionalmente'
                  : 'Directa: cuando A sube, B sube proporcionalmente'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setR3Inverse(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  !r3Inverse
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Directa
              </button>
              <button
                type="button"
                onClick={() => setR3Inverse(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  r3Inverse
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Inversa
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Si A es
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3A}
                  onChange={(e) => setR3A(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <span className="pt-5 text-slate-400 font-mono">-&gt;</span>
              <div className="flex-1">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Equivale a B
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3B}
                  onChange={(e) => setR3B(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Entonces C
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={r3C}
                  onChange={(e) => setR3C(e.target.value)}
                  className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <span className="pt-5 text-slate-400 font-mono">-&gt;</span>
              <div className="flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Resultado X
                </span>
                <div className="px-3 py-2 font-mono tabular-nums text-sm font-semibold bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg text-blue-700 dark:text-blue-300">
                  {formatNum(rule3Result, 4)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'split' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Concepto (opcional)
              </label>
              <input
                type="text"
                value={billLabel}
                onChange={(e) => setBillLabel(e.target.value)}
                placeholder="Ej: Cena viernes, Airbnb, suscripción..."
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Importe base
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Personas
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={peopleCount}
                onChange={(e) => setPeopleCount(e.target.value)}
                className="w-full px-3 py-2 font-mono tabular-nums text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Propina / extra (%):</span>
            {['0', '5', '10', '15', '20'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTipPct(preset)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                  tipPct === preset
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {preset}%
              </button>
            ))}
            <input
              type="text"
              inputMode="decimal"
              value={tipPct}
              onChange={(e) => setTipPct(e.target.value)}
              aria-label="Propina personalizada"
              className="w-20 px-2.5 py-1 font-mono tabular-nums text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Propina / extra</span>
              <span className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-slate-100">
                {formatNum(splitResults.tipAmount, 2)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Total final</span>
              <span className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-slate-100">
                {formatNum(splitResults.total, 2)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Por persona ({splitResults.people})
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-blue-600 dark:text-blue-400">
                {formatNum(splitResults.perPerson, 2)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
