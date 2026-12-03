import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { ToolId, VaultItem } from '../types/cortex';
import { KIND_LABEL_ES } from '../utils/smartDetect';
import { SWISS_TOOLS } from './Sidebar';

interface CommandPaletteModalProps {
  open: boolean;
  items: VaultItem[];
  onClose: () => void;
  onSelectTool: (tool: ToolId) => void;
  onSelectVaultItem: (item: VaultItem) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  items,
  onClose,
  onSelectTool,
  onSelectVaultItem,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const matchedTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SWISS_TOOLS;
    return SWISS_TOOLS.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [query]);

  const matchedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const active = items.filter((i) => !i.archived);
    if (!q) return active.slice(0, 6);
    return active
      .filter((i) =>
        `${i.title} ${i.content} ${i.url} ${i.tags.join(' ')}`.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Busca notas, enlaces, snippets o abre una herramienta..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar buscador"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {matchedTools.length > 0 && (
            <div className="p-3">
              <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Navaja Suiza Web
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {matchedTools.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => {
                        onSelectTool(tool.id);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {tool.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {tool.shortDesc}
                          </span>
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedItems.length > 0 && (
            <div className="p-3">
              <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Segundo Cerebro
              </p>
              <div className="space-y-1">
                {matchedItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectVaultItem(item);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {KIND_LABEL_ES[item.kind]}
                        {item.tags.length > 0 ? ` · ${item.tags.map((t) => `#${t}`).join(' ')}` : ''}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedTools.length === 0 && matchedItems.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No se encontraron herramientas ni capturas para "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
