import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { VaultItem } from '../../types/cortex';

interface FocusTimerToolProps {
  sessionsCompleted: number;
  tasks: VaultItem[];
  onCompleteSession: () => Promise<void>;
  onToggleTask: (id: string, completed: boolean) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.5);
    });
  } catch {
    // ignore audio block
  }
}

export const FocusTimerTool: React.FC<FocusTimerToolProps> = ({
  sessionsCompleted,
  tasks,
  onCompleteSession,
  onToggleTask,
  onNotify,
}) => {
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const completedRef = useRef(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          if (!completedRef.current) {
            completedRef.current = true;
            playGentleChime();
            onCompleteSession();
            onNotify('Sesión de enfoque completada', 'success');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, onCompleteSession, onNotify]);

  const applyPreset = (mins: number) => {
    setRunning(false);
    completedRef.current = false;
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const pct = Math.round(((presetMinutes * 60 - secondsLeft) / Math.max(1, presetMinutes * 60)) * 100);

  const pendingTasks = tasks.filter((t) => !t.archived && !t.completed);
  const activeTask = pendingTasks.find((t) => t.id === selectedTaskId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <section className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
            {[
              { mins: 25, label: 'Pomodoro 25m' },
              { mins: 50, label: 'Bloque 50m' },
              { mins: 5, label: 'Pausa 5m' },
            ].map((p) => (
              <button
                key={p.mins}
                type="button"
                onClick={() => applyPreset(p.mins)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  presetMinutes === p.mins
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            Sesiones completadas: {sessionsCompleted}
          </span>
        </div>

        <div className="py-4 text-center space-y-4">
          <div className="font-mono tabular-nums text-6xl sm:text-7xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatted}
          </div>
          <div className="max-w-sm mx-auto h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-400 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) {
                completedRef.current = false;
                setSecondsLeft(presetMinutes * 60);
              }
              completedRef.current = false;
              setRunning((r) => !r);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? 'Pausar' : 'Iniciar enfoque'}</span>
          </button>

          <button
            type="button"
            onClick={() => applyPreset(presetMinutes)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </button>
        </div>
      </section>

      <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Tarea en curso (Segundo Cerebro)
        </h2>

        {pendingTasks.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No tienes tareas pendientes en tu Bóveda. Crea una en la pestaña Tareas para
            vincularla a tu bloque de enfoque.
          </p>
        ) : (
          <div className="space-y-3">
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="">Selecciona una tarea...</option>
              {pendingTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            {activeTask && (
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {activeTask.title}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onToggleTask(activeTask.id, true);
                    setSelectedTaskId('');
                    onNotify('Tarea completada', 'success');
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Marcar como completada
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
