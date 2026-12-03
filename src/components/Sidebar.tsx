import React from 'react';
import {
  Archive,
  Bookmark,
  CheckSquare,
  Code2,
  FileText,
  Image as ImageIcon,
  Layers,
  Link2,
  LogIn,
  LogOut,
  Moon,
  QrCode,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Timer,
  Type,
  Braces,
  FileUp,
  Download,
  Calculator,
  GitCompare,
  Link,
  Table,
  X,
  BookOpen,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { User } from '../firebase';
import { ThemeMode, ToolId, VaultItem, VaultKind, WorkspaceSection } from '../types/cortex';

export interface ToolDescriptor {
  id: ToolId;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const SWISS_TOOLS: ToolDescriptor[] = [
  { id: 'images', label: 'Imágenes', shortDesc: 'Comprimir, redimensionar y convertir', icon: ImageIcon },
  { id: 'pdf', label: 'Estudio PDF', shortDesc: 'Unir, dividir y extraer páginas', icon: Layers },
  { id: 'qr', label: 'Códigos QR', shortDesc: 'SVG y PNG para URLs o Wi-Fi', icon: QrCode },
  { id: 'text', label: 'Texto limpio', shortDesc: 'Conteo, formato y limpieza', icon: Type },
  { id: 'json', label: 'JSON y JWT', shortDesc: 'Formatear, Base64 y tokens', icon: Braces },
  { id: 'security', label: 'Claves y Hash', shortDesc: 'Contraseñas, UUID y SHA-256', icon: Shield },
  { id: 'units', label: 'Colores y Datos', shortDesc: 'HEX/RGB, contraste y fechas', icon: Sliders },
  { id: 'focus', label: 'Enfoque', shortDesc: 'Temporizador Pomodoro limpio', icon: Timer },
  { id: 'calc', label: 'Calculadora rápida', shortDesc: 'Porcentajes, regla de 3 y cuentas', icon: Calculator },
  { id: 'diff', label: 'Comparar textos', shortDesc: 'Diferencias línea por línea', icon: GitCompare },
  { id: 'links', label: 'Links y WhatsApp', shortDesc: 'Quitar rastreadores y wa.me', icon: Link },
  { id: 'tables', label: 'Tablas CSV/JSON', shortDesc: 'Excel, CSV, JSON y Markdown', icon: Table },
  { id: 'summarize', label: 'Resumidor IA', shortDesc: 'Resume PDFs, YouTube, videos y textos', icon: BookOpen },
];

export type VaultFilterKind = 'all' | VaultKind | 'archived';

interface SidebarProps {
  activeSection: WorkspaceSection;
  vaultFilter: VaultFilterKind;
  selectedTag: string | null;
  activeTool: ToolId;
  pinnedTools: ToolId[];
  items: VaultItem[];
  theme: ThemeMode;
  user: User | null;
  syncing: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectVaultFilter: (filter: VaultFilterKind, tag?: string | null) => void;
  onSelectTool: (tool: ToolId) => void;
  onTogglePinnedTool: (tool: ToolId) => void;
  onOpenCommandPalette: () => void;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  vaultFilter,
  selectedTag,
  activeTool,
  pinnedTools,
  items,
  theme,
  user,
  syncing,
  mobileOpen,
  onCloseMobile,
  onSelectVaultFilter,
  onSelectTool,
  onTogglePinnedTool,
  onOpenCommandPalette,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onExportBackup,
  onImportBackup,
}) => {
  const activeItems = items.filter((i) => !i.archived);
  const counts: Record<VaultFilterKind, number> = {
    all: activeItems.length,
    note: activeItems.filter((i) => i.kind === 'note').length,
    link: activeItems.filter((i) => i.kind === 'link').length,
    snippet: activeItems.filter((i) => i.kind === 'snippet').length,
    task: activeItems.filter((i) => i.kind === 'task').length,
    tool: activeItems.filter((i) => i.kind === 'tool').length,
    archived: items.filter((i) => i.archived).length,
  };

  const tagCounts = new Map<string, number>();
  for (const item of activeItems) {
    for (const tag of item.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const pinnedSet = new Set(pinnedTools);
  const pinnedList = pinnedTools
    .map((id) => SWISS_TOOLS.find((t) => t.id === id))
    .filter((t): t is ToolDescriptor => Boolean(t));
  const otherTools = SWISS_TOOLS.filter((t) => !pinnedSet.has(t.id));

  const vaultLinks: {
    id: VaultFilterKind;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'all', label: 'Todo', icon: Bookmark },
    { id: 'note', label: 'Notas', icon: FileText },
    { id: 'link', label: 'Enlaces', icon: Link2 },
    { id: 'snippet', label: 'Snippets', icon: Code2 },
    { id: 'task', label: 'Tareas', icon: CheckSquare },
    { id: 'tool', label: 'De herramientas', icon: Sparkles },
    { id: 'archived', label: 'Archivo', icon: Archive },
  ];

  const renderToolRow = (tool: ToolDescriptor, isPinned: boolean) => {
    const Icon = tool.icon;
    const isSelected = activeSection === 'tools' && activeTool === tool.id;
    return (
      <div key={tool.id} className="group flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onSelectTool(tool.id);
            onCloseMobile();
          }}
          className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap text-left ${
            isSelected
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{tool.label}</span>
        </button>

        <button
          type="button"
          onClick={() => onTogglePinnedTool(tool.id)}
          title={isPinned ? `Quitar ${tool.label} de fijadas` : `Fijar ${tool.label} arriba`}
          aria-label={isPinned ? `Quitar ${tool.label} de fijadas` : `Fijar ${tool.label} arriba`}
          className={`p-1.5 rounded-md transition-all shrink-0 ${
            isPinned
              ? 'text-amber-500 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Star className={`w-3 h-3 ${isPinned ? 'fill-current' : ''}`} />
        </button>
      </div>
    );
  };

  const sidebarContent = (
    <>
      <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Menú CortexKit
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-5 flex-1 overflow-y-auto">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenCommandPalette();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Buscar o ir a herramienta</span>
          </span>
          <span className="font-mono text-[11px] text-slate-400 shrink-0">Ctrl+K</span>
        </button>

        <div>
          <h2 className="px-2 mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Segundo Cerebro
          </h2>
          <div className="space-y-0.5">
            {vaultLinks.map((link) => {
              const Icon = link.icon;
              const isSelected =
                activeSection === 'vault' && vaultFilter === link.id && !selectedTag;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => {
                    onSelectVaultFilter(link.id, null);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{link.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500 ml-2">
                    {counts[link.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {topTags.length > 0 && (
          <div>
            <h2 className="px-2 mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Etiquetas
            </h2>
            <div className="space-y-0.5">
              {topTags.map(([tag, count]) => {
                const isActive = activeSection === 'vault' && selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectVaultFilter('all', isActive ? null : tag);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate">#{tag}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="px-2 mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Navaja Suiza Web
            </h2>
            {pinnedList.length > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {pinnedList.length} fijadas
              </span>
            )}
          </div>

          <div className="space-y-0.5">
            {pinnedList.map((tool) => renderToolRow(tool, true))}
            {pinnedList.length > 0 && otherTools.length > 0 && (
              <div className="my-1.5 border-t border-slate-200 dark:border-slate-800" />
            )}
            {otherTools.map((tool) => renderToolRow(tool, false))}
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>Modo claro</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>Modo oscuro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            title="Exportar copia de seguridad JSON"
            aria-label="Exportar copia de seguridad JSON"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <label
            title="Importar copia de seguridad JSON"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </div>

        {user ? (
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Cuenta Google'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {syncing ? 'Sincronizando...' : 'Nube sincronizada'}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sincronizar con Google</span>
          </button>
        )}

        <PWAInstallButton />
      </div>
    </>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile / tablet slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navegación principal"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
