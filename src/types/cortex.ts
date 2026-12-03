export type VaultKind = 'note' | 'link' | 'snippet' | 'task' | 'tool';

export type WorkspaceSection = 'vault' | 'tools' | 'tasks' | 'favorites';

export type ToolId =
  | 'images'
  | 'pdf'
  | 'qr'
  | 'text'
  | 'json'
  | 'security'
  | 'units'
  | 'focus'
  | 'calc'
  | 'diff'
  | 'links'
  | 'tables'
  | 'summarize';

export type ThemeMode = 'light' | 'dark';

export const VAULT_LIMITS = {
  MAX_TITLE_LEN: 140,
  MAX_CONTENT_LEN: 20000,
  MAX_URL_LEN: 2048,
  MAX_LANG_LEN: 32,
  MAX_TOOL_LEN: 48,
  MAX_TAGS: 10,
  MAX_TAG_LEN: 24,
  MAX_PINNED_TOOLS: 12,
} as const;

export interface VaultItem {
  id: string;
  ownerUid: string;
  kind: VaultKind;
  title: string;
  content: string;
  url: string;
  language: string;
  sourceTool: string;
  tags: string[];
  pinned: boolean;
  favorite: boolean;
  completed: boolean;
  archived: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface NewVaultItemInput {
  kind: VaultKind;
  title: string;
  content: string;
  url?: string;
  language?: string;
  sourceTool?: string;
  tags?: string[];
  pinned?: boolean;
  favorite?: boolean;
  completed?: boolean;
}

export interface WorkspacePreferences {
  theme: ThemeMode;
  focusSessionsCompleted: number;
  pinnedTools: ToolId[];
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}
