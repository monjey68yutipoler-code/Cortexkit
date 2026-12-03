import React, { useCallback, useEffect, useState } from 'react';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sidebar, VaultFilterKind } from './components/Sidebar';
import { SwissToolsHub } from './components/tools/SwissToolsHub';
import { TopBar } from './components/TopBar';
import { VaultWorkspace } from './components/VaultWorkspace';
import { useVaultStore } from './hooks/useVaultStore';
import {
  NewVaultItemInput,
  ToastMessage,
  ToolId,
  VaultItem,
  WorkspaceSection,
} from './types/cortex';

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('vault');
  const [vaultFilter, setVaultFilter] = useState<VaultFilterKind>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ToolId>('images');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [captureFocusTick, setCaptureFocusTick] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2800);
    },
    []
  );

  const {
    items,
    prefs,
    user,
    syncing,
    addItem,
    updateItem,
    deleteItem,
    updatePreferences,
    toggleTheme,
    handleSignIn,
    handleSignOut,
    importItems,
  } = useVaultStore(notify);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleSelectSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (section === 'vault') {
      setVaultFilter('all');
      setSelectedTag(null);
    }
  };

  const handleQuickCapture = () => {
    setActiveSection('vault');
    setVaultFilter('all');
    setSelectedTag(null);
    setCaptureFocusTick((n) => n + 1);
  };

  const handleSelectVaultFilter = (filter: VaultFilterKind, tag: string | null = null) => {
    setActiveSection('vault');
    setVaultFilter(filter);
    setSelectedTag(tag);
  };

  const handleSelectTool = (tool: ToolId) => {
    setActiveSection('tools');
    setActiveTool(tool);
  };

  const handleTogglePinnedTool = (tool: ToolId) => {
    const exists = prefs.pinnedTools.includes(tool);
    const nextPinned = exists
      ? prefs.pinnedTools.filter((id) => id !== tool)
      : [tool, ...prefs.pinnedTools];
    updatePreferences({ pinnedTools: nextPinned });
    notify(
      exists ? 'Herramienta quitada de fijadas' : 'Herramienta fijada arriba',
      'info'
    );
  };

  const handleSaveToBrain = async (input: NewVaultItemInput) => {
    await addItem(input);
  };

  const handleSelectPaletteItem = (item: VaultItem) => {
    setActiveSection('vault');
    setVaultFilter(item.archived ? 'archived' : 'all');
    setSelectedTag(null);
  };

  const handleExportBackup = () => {
    const data = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'CortexKit',
        items,
      },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cortexkit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Copia JSON exportada', 'success');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.items;
      if (!Array.isArray(list)) {
        notify('Archivo JSON inválido', 'error');
        return;
      }
      await importItems(list);
      notify(`${Math.min(list.length, 50)} elemento(s) importados`, 'success');
    } catch {
      notify('No se pudo leer el archivo JSON', 'error');
    }
  };

  const tasks = items.filter((i) => i.kind === 'task');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar
        activeSection={activeSection}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        onSelectSection={handleSelectSection}
        onQuickCapture={handleQuickCapture}
      />

      {/* Mobile section switcher */}
      <div className="md:hidden flex items-center gap-1 px-4 py-2 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            { id: 'vault', label: 'Bóveda' },
            { id: 'tools', label: 'Navaja Suiza' },
            { id: 'tasks', label: 'Tareas' },
            { id: 'favorites', label: 'Favoritos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectSection(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
              activeSection === tab.id
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 flex flex-col lg:flex-row">
        <Sidebar
          activeSection={activeSection}
          vaultFilter={vaultFilter}
          selectedTag={selectedTag}
          activeTool={activeTool}
          pinnedTools={prefs.pinnedTools}
          items={items}
          theme={prefs.theme}
          user={user}
          syncing={syncing}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSelectVaultFilter={handleSelectVaultFilter}
          onSelectTool={handleSelectTool}
          onTogglePinnedTool={handleTogglePinnedTool}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onToggleTheme={toggleTheme}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {activeSection === 'tools' ? (
            <SwissToolsHub
              activeTool={activeTool}
              pinnedTools={prefs.pinnedTools}
              focusSessionsCompleted={prefs.focusSessionsCompleted}
              tasks={tasks}
              onSelectTool={setActiveTool}
              onTogglePinnedTool={handleTogglePinnedTool}
              onSaveToBrain={handleSaveToBrain}
              onCompleteFocusSession={() =>
                updatePreferences({
                  focusSessionsCompleted: prefs.focusSessionsCompleted + 1,
                })
              }
              onToggleTask={(id, completed) => updateItem(id, { completed })}
              onNotify={notify}
            />
          ) : (
            <VaultWorkspace
              items={items}
              vaultFilter={activeSection === 'vault' ? vaultFilter : 'all'}
              selectedTag={activeSection === 'vault' ? selectedTag : null}
              onlyFavorites={activeSection === 'favorites'}
              onlyTasks={activeSection === 'tasks'}
              captureFocusTick={captureFocusTick}
              onAddItem={addItem}
              onUpdateItem={updateItem}
              onDeleteItem={deleteItem}
              onClearTag={() => setSelectedTag(null)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <CommandPaletteModal
        open={paletteOpen}
        items={items}
        onClose={() => setPaletteOpen(false)}
        onSelectTool={handleSelectTool}
        onSelectVaultItem={handleSelectPaletteItem}
      />

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto px-4 py-2.5 rounded-lg border text-xs font-medium shadow-md ${
                toast.tone === 'error'
                  ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-900 text-red-700 dark:text-red-200'
                  : toast.tone === 'success'
                  ? 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-900 text-slate-900 dark:text-slate-100'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
