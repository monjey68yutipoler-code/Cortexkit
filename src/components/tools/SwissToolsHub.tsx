import React, { useMemo } from 'react';
import { Star } from 'lucide-react';
import { NewVaultItemInput, ToolId, VaultItem } from '../../types/cortex';
import { SWISS_TOOLS } from '../Sidebar';
import { ColorUnitsTool } from './ColorUnitsTool';
import { FocusTimerTool } from './FocusTimerTool';
import { ImageStudioTool } from './ImageStudioTool';
import { JsonJwtTool } from './JsonJwtTool';
import { PdfStudioTool } from './PdfStudioTool';
import { QrGeneratorTool } from './QrGeneratorTool';
import { SecurityHashTool } from './SecurityHashTool';
import { TextToolboxTool } from './TextToolboxTool';
import { QuickCalcTool } from './QuickCalcTool';
import { TextDiffTool } from './TextDiffTool';
import { LinksBuilderTool } from './LinksBuilderTool';
import { TableConverterTool } from './TableConverterTool';
import { SummarizerAiTool } from './SummarizerAiTool';

interface SwissToolsHubProps {
  activeTool: ToolId;
  pinnedTools: ToolId[];
  focusSessionsCompleted: number;
  tasks: VaultItem[];
  onSelectTool: (tool: ToolId) => void;
  onTogglePinnedTool: (tool: ToolId) => void;
  onSaveToBrain: (item: NewVaultItemInput) => Promise<void>;
  onCompleteFocusSession: () => Promise<void>;
  onToggleTask: (id: string, completed: boolean) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const SwissToolsHub: React.FC<SwissToolsHubProps> = ({
  activeTool,
  pinnedTools,
  focusSessionsCompleted,
  tasks,
  onSelectTool,
  onTogglePinnedTool,
  onSaveToBrain,
  onCompleteFocusSession,
  onToggleTask,
  onNotify,
}) => {
  const currentTool = SWISS_TOOLS.find((t) => t.id === activeTool) || SWISS_TOOLS[0];
  const isPinned = pinnedTools.includes(currentTool.id);

  const orderedMobileTools = useMemo(() => {
    const pinnedSet = new Set(pinnedTools);
    const pinned = pinnedTools
      .map((id) => SWISS_TOOLS.find((t) => t.id === id))
      .filter((t): t is (typeof SWISS_TOOLS)[number] => Boolean(t));
    const rest = SWISS_TOOLS.filter((t) => !pinnedSet.has(t.id));
    return [...pinned, ...rest];
  }, [pinnedTools]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {currentTool.label}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {currentTool.id === 'summarize'
                ? `${currentTool.shortDesc} · Procesado en servidor`
                : `${currentTool.shortDesc} · 100% local en tu navegador`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onTogglePinnedTool(currentTool.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto ${
              isPinned
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
            <span>{isPinned ? 'Fijada' : 'Fijar herramienta'}</span>
          </button>
        </div>

        {/* Compact single-row horizontal tool strip for mobile/tablet only (desktop uses Sidebar) */}
        <div className="lg:hidden flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          {orderedMobileTools.map((tool) => {
            const Icon = tool.icon;
            const isSelected = tool.id === activeTool;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTool === 'images' && <ImageStudioTool onNotify={onNotify} />}
      {activeTool === 'pdf' && <PdfStudioTool onNotify={onNotify} />}
      {activeTool === 'qr' && (
        <QrGeneratorTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'text' && (
        <TextToolboxTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'json' && (
        <JsonJwtTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'security' && (
        <SecurityHashTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'units' && (
        <ColorUnitsTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'focus' && (
        <FocusTimerTool
          sessionsCompleted={focusSessionsCompleted}
          tasks={tasks}
          onCompleteSession={onCompleteFocusSession}
          onToggleTask={onToggleTask}
          onNotify={onNotify}
        />
      )}
      {activeTool === 'calc' && (
        <QuickCalcTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'diff' && (
        <TextDiffTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'links' && (
        <LinksBuilderTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'tables' && (
        <TableConverterTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
      {activeTool === 'summarize' && (
        <SummarizerAiTool onSaveToBrain={onSaveToBrain} onNotify={onNotify} />
      )}
    </div>
  );
};
