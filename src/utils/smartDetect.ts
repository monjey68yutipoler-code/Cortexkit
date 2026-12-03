import { VAULT_LIMITS, VaultKind } from '../types/cortex';

export function generateSafeId(prefix = 'ck'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

export function extractTagsFromText(raw: string): string[] {
  const matches = raw.match(/(?:^|\s)#([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]{1,24})/g) || [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const clean = m
      .trim()
      .slice(1)
      .toLowerCase()
      .slice(0, VAULT_LIMITS.MAX_TAG_LEN);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
      if (result.length >= VAULT_LIMITS.MAX_TAGS) break;
    }
  }
  return result;
}

export function sanitizeTagList(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const clean = t
      .replace(/^#/, '')
      .trim()
      .toLowerCase()
      .slice(0, VAULT_LIMITS.MAX_TAG_LEN);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= VAULT_LIMITS.MAX_TAGS) break;
    }
  }
  return out;
}

export function detectKindFromInput(raw: string): {
  kind: VaultKind;
  url: string;
  language: string;
  suggestedTitle: string;
  cleanedContent: string;
} {
  const trimmed = raw.trim();
  const lines = trimmed.split(/\r?\n/);
  const firstLine = (lines[0] || '').trim();

  // Check URL
  const urlMatch = trimmed.match(/^(https?:\/\/[^\s]+)(?:\s+([\s\S]*))?$/i);
  if (urlMatch) {
    const url = urlMatch[1].slice(0, VAULT_LIMITS.MAX_URL_LEN);
    let host = url;
    try {
      host = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // keep raw
    }
    const rest = (urlMatch[2] || '').trim();
    return {
      kind: 'link',
      url,
      language: '',
      suggestedTitle: host.slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
      cleanedContent: rest || url,
    };
  }

  // Check task syntax
  const taskMatch = firstLine.match(/^(?:-\s*\[\s*\]|\[\s*\]|todo:|tarea:)\s*(.+)$/i);
  if (taskMatch) {
    const taskTitle = taskMatch[1].trim();
    const rest = lines.slice(1).join('\n').trim();
    return {
      kind: 'task',
      url: '',
      language: '',
      suggestedTitle: (taskTitle || 'Nueva tarea').slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
      cleanedContent: rest || taskTitle,
    };
  }

  // Check code snippet heuristics
  const codeSignals =
    /^(?:```|import\s|export\s|const\s|let\s|function\s|SELECT\s|CREATE\s|curl\s|npm\s|git\s|docker\s|\{\s*"|\[\s*\{)/im;
  if (codeSignals.test(trimmed) || (lines.length >= 2 && /[;{}()=>]/.test(trimmed))) {
    let lang = 'text';
    if (/^\s*[\{\[]/.test(trimmed)) lang = 'json';
    else if (/^\s*(?:curl|npm|git|docker|npx|cd|ls)\b/im.test(trimmed)) lang = 'bash';
    else if (/^\s*(?:SELECT|INSERT|UPDATE|CREATE)\b/im.test(trimmed)) lang = 'sql';
    else if (/\b(?:const|import|export|function|=>)\b/.test(trimmed)) lang = 'typescript';

    const cleanCode = trimmed.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/\n?```$/, '');
    const titleCandidate = cleanCode.split(/\r?\n/)[0].trim().slice(0, 60) || 'Snippet rápido';
    return {
      kind: 'snippet',
      url: '',
      language: lang,
      suggestedTitle: titleCandidate.slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
      cleanedContent: cleanCode.slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
    };
  }

  // Default: note
  const title =
    firstLine.replace(/^#+\s*/, '').slice(0, VAULT_LIMITS.MAX_TITLE_LEN) || 'Nota rápida';
  const content = lines.length > 1 ? lines.slice(1).join('\n').trim() : trimmed;
  return {
    kind: 'note',
    url: '',
    language: '',
    suggestedTitle: title,
    cleanedContent: content.slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
  };
}

export function formatRelativeTimeEs(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Ahora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} d`;
  return new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const KIND_LABEL_ES: Record<VaultKind, string> = {
  note: 'Nota',
  link: 'Enlace',
  snippet: 'Snippet',
  task: 'Tarea',
  tool: 'Resultado',
};
