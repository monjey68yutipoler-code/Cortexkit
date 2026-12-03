import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { NewVaultItemInput, VAULT_LIMITS, VaultItem, VaultKind } from '../types/cortex';
import { MarkdownLite } from './MarkdownLite';
import {
  detectKindFromInput,
  extractTagsFromText,
  formatBytes,
  formatRelativeTimeEs,
  KIND_LABEL_ES,
  sanitizeTagList,
} from '../utils/smartDetect';
import { VaultFilterKind } from './Sidebar';

interface VaultWorkspaceProps {
  items: VaultItem[];
  vaultFilter: VaultFilterKind;
  selectedTag: string | null;
  onlyFavorites?: boolean;
  onlyTasks?: boolean;
  captureFocusTick: number;
  onAddItem: (input: NewVaultItemInput) => Promise<VaultItem>;
  onUpdateItem: (
    id: string,
    patch: Partial<Omit<VaultItem, 'id' | 'ownerUid' | 'createdAtMs'>>
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onClearTag: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const VaultWorkspace: React.FC<VaultWorkspaceProps> = ({
  items,
  vaultFilter,
  selectedTag,
  onlyFavorites = false,
  onlyTasks = false,
  captureFocusTick,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onClearTag,
  onNotify,
}) => {
  const [rawCapture, setRawCapture] = useState('');
  const [manualKind, setManualKind] = useState<'auto' | VaultKind>('auto');
  const [customTagsInput, setCustomTagsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editKind, setEditKind] = useState<VaultKind>('note');

  const captureInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (captureFocusTick > 0) {
      captureInputRef.current?.focus();
    }
  }, [captureFocusTick]);

  const detected = useMemo(() => {
    if (!rawCapture.trim()) return null;
    return detectKindFromInput(rawCapture);
  }, [rawCapture]);

  const effectiveKind: VaultKind =
    manualKind !== 'auto'
      ? manualKind
      : onlyTasks
      ? 'task'
      : detected?.kind || 'note';

  const handleCaptureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawCapture.trim();
    if (!trimmed || isSaving) return;

    setIsSaving(true);
    try {
      const auto = detectKindFromInput(trimmed);
      const kind = manualKind !== 'auto' ? manualKind : onlyTasks ? 'task' : auto.kind;
      const inlineTags = extractTagsFromText(trimmed);
      const extraTags = customTagsInput
        .split(/[,\s]+/)
        .filter(Boolean);
      const tags = sanitizeTagList([...inlineTags, ...extraTags]);

      let title = auto.suggestedTitle;
      let content = auto.cleanedContent;

      const isStaticHost =
        import.meta.env.VITE_STATIC_HOST === 'true' ||
        window.location.hostname.endsWith('.github.io');

      if (kind === 'link' && auto.url && !isStaticHost && navigator.onLine) {
        try {
          const resp = await fetch('/api/url-meta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: auto.url }),
          });
          if (resp.ok) {
            const meta = await resp.json();
            if (meta?.title) title = String(meta.title).slice(0, VAULT_LIMITS.MAX_TITLE_LEN);
            if (meta?.description && content === auto.url) {
              content = `${meta.description}\n\n${auto.url}`;
            }
          }
        } catch {
          // fallback silently to hostname
        }
      }

      await onAddItem({
        kind,
        title,
        content,
        url: kind === 'link' ? auto.url : '',
        language: kind === 'snippet' ? auto.language : '',
        tags,
        favorite: onlyFavorites,
      });

      setRawCapture('');
      setCustomTagsInput('');
      setManualKind('auto');
      onNotify(`Guardado en Segundo Cerebro (${KIND_LABEL_ES[kind]})`, 'success');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (vaultFilter === 'archived') {
          if (!item.archived) return false;
        } else {
          if (item.archived) return false;
        }

        if (onlyFavorites && !item.favorite) return false;
        if (onlyTasks && item.kind !== 'task') return false;

        if (!onlyFavorites && !onlyTasks && vaultFilter !== 'all' && vaultFilter !== 'archived') {
          if (item.kind !== vaultFilter) return false;
        }

        if (selectedTag && !item.tags.includes(selectedTag)) return false;

        if (q) {
          const haystack = `${item.title} ${item.content} ${item.url} ${item.tags.join(' ')}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (onlyTasks && a.completed !== b.completed) return a.completed ? 1 : -1;
        return b.updatedAtMs - a.updatedAtMs;
      });
  }, [items, vaultFilter, selectedTag, onlyFavorites, onlyTasks, searchQuery]);

  const openEditor = (item: VaultItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditContent(item.content);
    setEditUrl(item.url);
    setEditKind(item.kind);
    setEditTags(item.tags.join(', '));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const tags = sanitizeTagList(editTags.split(/[,\s]+/).filter(Boolean));
    await onUpdateItem(editingItem.id, {
      kind: editKind,
      title: editTitle.trim() || 'Sin título',
      content: editContent,
      url: editUrl.trim(),
      tags,
    });
    setEditingItem(null);
    onNotify('Elemento actualizado', 'success');
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copiado al portapapeles', 'success');
    } catch {
      onNotify('No se pudo copiar automáticamente', 'error');
    }
  };

  const handleExportMarkdown = () => {
    const md = filteredItems
      .map((item) => {
        const meta = [
          KIND_LABEL_ES[item.kind],
          item.tags.map((t) => `#${t}`).join(' '),
          item.url || '',
        ]
          .filter(Boolean)
          .join(' · ');
        return `## ${item.title}\n${meta ? `_${meta}_\n\n` : '\n'}${item.content}\n`;
      })
      .join('\n---\n\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cortexkit-boveda-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Bóveda exportada a Markdown', 'success');
  };

  const sectionHeading = onlyTasks
    ? 'Tareas y pendientes'
    : onlyFavorites
    ? 'Elementos favoritos'
    : vaultFilter === 'archived'
    ? 'Archivo'
    : selectedTag
    ? `Etiqueta #${selectedTag}`
    : vaultFilter === 'all'
    ? 'Segundo Cerebro'
    : KIND_LABEL_ES[vaultFilter];

  const sectionSubtitle = onlyTasks
    ? 'Pendientes rápidos que puedes completar aquí o desde el temporizador de enfoque.'
    : onlyFavorites
    ? 'Tus notas, enlaces y snippets marcados para acceso inmediato.'
    : vaultFilter === 'archived'
    ? 'Capturas guardadas fuera de tu vista principal.'
    : selectedTag
    ? `Mostrando capturas etiquetadas con #${selectedTag}.`
    : 'Notas, enlaces, código y resultados en un solo lugar · 100% local en tu navegador con respaldo opcional en la nube.';

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">
              {sectionHeading}
            </h1>
            {selectedTag && (
              <button
                type="button"
                onClick={onClearTag}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Limpiar filtro
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {sectionSubtitle}
          </p>
        </div>
      </div>

      {/* Omni-Capture Box */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <form onSubmit={handleCaptureSubmit} className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <label
              htmlFor="omni-capture-input"
              className="text-xs font-semibold text-slate-500 dark:text-slate-400"
            >
              Captura ultrarrápida — pega un enlace, código, "todo: ..." o una nota con #etiquetas
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
              Tipo: {KIND_LABEL_ES[effectiveKind]}
            </span>
          </div>

          <textarea
            id="omni-capture-input"
            ref={captureInputRef}
            rows={3}
            value={rawCapture}
            onChange={(e) => setRawCapture(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleCaptureSubmit(e);
              }
            }}
            placeholder={
              onlyTasks
                ? 'Ej. Revisar presupuesto del proyecto #finanzas'
                : 'Ej. https://developer.mozilla.org/... o escribe una idea rápida #dev'
            }
            className="w-full resize-y px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'note', label: 'Nota' },
                    { id: 'link', label: 'Enlace' },
                    { id: 'snippet', label: 'Snippet' },
                    { id: 'task', label: 'Tarea' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setManualKind(opt.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      manualKind === opt.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={customTagsInput}
                onChange={(e) => setCustomTagsInput(e.target.value)}
                placeholder="#etiquetas opcionales"
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 w-44"
              />
            </div>

            <button
              type="submit"
              disabled={!rawCapture.trim() || isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Guardando...' : 'Guardar (Ctrl+Enter)'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Search + Count + Actions */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Guardado
            </h2>
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {filteredItems.length} elementos
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por texto, URL o #tag..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Exportar MD
              </button>
            )}
          </div>
        </div>

        {/* Vault Items List */}
        {filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No hay elementos en esta vista todavía
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Escribe una nota, pega una URL o guarda un resultado desde cualquier utilidad de la
              Navaja Suiza Web para tenerlo siempre a mano.
            </p>
            <button
              type="button"
              onClick={() => captureInputRef.current?.focus()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Crear primera captura
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredItems.map((item) => {
              const byteSize = new Blob([item.content]).size;
              return (
                <article
                  key={item.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {item.kind === 'task' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateItem(item.id, { completed: !item.completed })
                          }
                          aria-label={
                            item.completed ? 'Marcar como pendiente' : 'Marcar como completada'
                          }
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            item.completed
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 hover:border-blue-600'
                          }`}
                        >
                          {item.completed && <Check className="w-3 h-3" />}
                        </button>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <h3
                          className={`font-display text-base font-semibold text-slate-900 dark:text-slate-100 break-words ${
                            item.kind === 'task' && item.completed
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : ''
                          }`}
                        >
                          {item.title}
                        </h3>

                        {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>{KIND_LABEL_ES[item.kind]}</span>
                          {item.sourceTool && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.sourceTool}</span>
                            </>
                          )}
                          {item.language && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{item.language}</span>
                            </>
                          )}
                          {item.tags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.tags.map((t) => `#${t}`).join(' ')}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatRelativeTimeEs(item.updatedAtMs)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatBytes(byteSize)}</span>
                          {item.pinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-600 dark:text-blue-400 font-medium">
                                Fijado
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Toolbar */}
                    <div className="flex items-center gap-1 shrink-0">
                      {item.kind === 'link' && item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Abrir enlace"
                          aria-label="Abrir enlace"
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(item.url || item.content || item.title)}
                        title="Copiar contenido"
                        aria-label="Copiar contenido"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateItem(item.id, { pinned: !item.pinned })}
                        title={item.pinned ? 'Desfijar' : 'Fijar arriba'}
                        aria-label={item.pinned ? 'Desfijar' : 'Fijar arriba'}
                        className={`p-1.5 rounded-md transition-colors ${
                          item.pinned
                            ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateItem(item.id, { favorite: !item.favorite })}
                        title={item.favorite ? 'Quitar de favoritos' : 'Marcar favorito'}
                        aria-label={item.favorite ? 'Quitar de favoritos' : 'Marcar favorito'}
                        className={`p-1.5 rounded-md transition-colors ${
                          item.favorite
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor(item)}
                        title="Editar"
                        aria-label="Editar"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateItem(item.id, { archived: !item.archived }).then(() =>
                            onNotify(
                              item.archived ? 'Restaurado del archivo' : 'Movido al archivo',
                              'info'
                            )
                          )
                        }
                        title={item.archived ? 'Restaurar' : 'Archivar'}
                        aria-label={item.archived ? 'Restaurar' : 'Archivar'}
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteItem(item.id).then(() =>
                            onNotify('Elemento eliminado', 'info')
                          )
                        }
                        title="Eliminar"
                        aria-label="Eliminar"
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Content Body */}
                  {item.kind === 'snippet' || item.kind === 'tool' ? (
                    <pre className="p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words max-h-56">
                      {item.content}
                    </pre>
                  ) : (
                    item.content &&
                    item.content !== item.title && <MarkdownLite content={item.content} />
                  )}

                  {item.url && (
                    <p className="text-xs font-mono text-blue-600 dark:text-blue-400 truncate">
                      {item.url}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Editar captura
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Cerrar editor"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Título
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={VAULT_LIMITS.MAX_TITLE_LEN}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tipo
                  </label>
                  <select
                    value={editKind}
                    onChange={(e) => setEditKind(e.target.value as VaultKind)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="note">Nota</option>
                    <option value="link">Enlace</option>
                    <option value="snippet">Snippet</option>
                    <option value="task">Tarea</option>
                    <option value="tool">Resultado</option>
                  </select>
                </div>
              </div>

              {editKind === 'link' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    URL
                  </label>
                  <input
                    type="url"
                    maxLength={VAULT_LIMITS.MAX_URL_LEN}
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Contenido
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {editContent.length} / {VAULT_LIMITS.MAX_CONTENT_LEN}
                  </span>
                </div>
                <textarea
                  rows={6}
                  maxLength={VAULT_LIMITS.MAX_CONTENT_LEN}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Etiquetas (separadas por coma)
                </label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
