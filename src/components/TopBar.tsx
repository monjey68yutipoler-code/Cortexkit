import React from 'react';
import { Menu, X } from 'lucide-react';
import { WorkspaceSection } from '../types/cortex';

interface TopBarProps {
  activeSection: WorkspaceSection;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onQuickCapture: () => void;
}

const NAV_ITEMS: { id: WorkspaceSection; label: string }[] = [
  { id: 'vault', label: 'Bóveda' },
  { id: 'tools', label: 'Navaja Suiza' },
  { id: 'tasks', label: 'Tareas' },
  { id: 'favorites', label: 'Favoritos' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  mobileMenuOpen,
  onToggleMobileMenu,
  onSelectSection,
  onQuickCapture,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 sm:gap-8">
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={mobileMenuOpen}
          className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('vault')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
        >
          CortexKit
        </button>
      </div>

      <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'border-blue-600 text-slate-900 dark:text-slate-100 dark:border-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onQuickCapture}
        className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Capturar
      </button>
    </header>
  );
};
