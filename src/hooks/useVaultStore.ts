import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  onAuthStateChanged,
  OperationType,
  signInWithGoogle,
  signOutFirebase,
  type User,
} from '../firebase';
import {
  NewVaultItemInput,
  ThemeMode,
  ToolId,
  VAULT_LIMITS,
  VaultItem,
  WorkspacePreferences,
} from '../types/cortex';
import { generateSafeId, sanitizeTagList } from '../utils/smartDetect';

const LOCAL_VAULT_KEY = 'cortexkit_vault_v1';
const LOCAL_PREFS_KEY = 'cortexkit_prefs_v1';
const LOCAL_THEME_KEY = 'cortexkit_theme_v1';
const LOCAL_SEEDED_KEY = 'cortexkit_seeded_v1';

const DEFAULT_PREFS: WorkspacePreferences = {
  theme: 'light',
  focusSessionsCompleted: 0,
  pinnedTools: ['images', 'qr', 'json', 'pdf'],
};

function createStarterItems(): VaultItem[] {
  const now = Date.now();
  return [
    {
      id: 'starter_guide',
      ownerUid: 'local',
      kind: 'note',
      title: 'Bienvenido a CortexKit — Atajos esenciales',
      content:
        'Usa Ctrl+K (o Cmd+K) para saltar al instante entre la Navaja Suiza y tus notas.\nPega cualquier URL en la barra superior para guardarla con título automático, o escribe "todo:" para crear una tarea rápida.',
      url: '',
      language: '',
      sourceTool: '',
      tags: ['guia', 'atajos'],
      pinned: true,
      favorite: true,
      completed: false,
      archived: false,
      createdAtMs: now - 120000,
      updatedAtMs: now - 120000,
    },
    {
      id: 'starter_snippet',
      ownerUid: 'local',
      kind: 'snippet',
      title: 'Limpiar caché de npm y reinstalar limpio',
      content: 'rm -rf node_modules package-lock.json && npm install',
      url: '',
      language: 'bash',
      sourceTool: '',
      tags: ['dev', 'terminal'],
      pinned: false,
      favorite: false,
      completed: false,
      archived: false,
      createdAtMs: now - 3600000,
      updatedAtMs: now - 3600000,
    },
    {
      id: 'starter_task',
      ownerUid: 'local',
      kind: 'task',
      title: 'Probar el compresor de imágenes y el generador QR',
      content: 'Todo lo que generes en la Navaja Suiza tiene un botón para guardarlo aquí.',
      url: '',
      language: '',
      sourceTool: '',
      tags: ['pendiente'],
      pinned: false,
      favorite: false,
      completed: false,
      archived: false,
      createdAtMs: now - 7200000,
      updatedAtMs: now - 7200000,
    },
  ];
}

function loadLocalItems(): VaultItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_VAULT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const alreadySeeded = localStorage.getItem(LOCAL_SEEDED_KEY);
    if (!alreadySeeded) {
      const starter = createStarterItems();
      localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(starter));
      localStorage.setItem(LOCAL_SEEDED_KEY, '1');
      return starter;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function loadLocalPrefs(): WorkspacePreferences {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    const themeRaw = localStorage.getItem(LOCAL_THEME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed?.theme === 'dark' || themeRaw === 'dark' ? 'dark' : 'light',
        focusSessionsCompleted:
          typeof parsed?.focusSessionsCompleted === 'number' ? parsed.focusSessionsCompleted : 0,
        pinnedTools: Array.isArray(parsed?.pinnedTools)
          ? parsed.pinnedTools.slice(0, VAULT_LIMITS.MAX_PINNED_TOOLS)
          : DEFAULT_PREFS.pinnedTools,
      };
    }
    return {
      ...DEFAULT_PREFS,
      theme: themeRaw === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function applyDocumentTheme(theme: ThemeMode) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(LOCAL_THEME_KEY, theme);
  } catch {
    // ignore
  }
}

function toTimestampMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

const VALID_KINDS = new Set(['note', 'link', 'snippet', 'task', 'tool']);

function sanitizeVaultPayload(item: VaultItem, uid: string) {
  const safeKind = VALID_KINDS.has(item.kind) ? item.kind : 'note';
  return {
    id: item.id.slice(0, 64),
    ownerUid: uid,
    kind: safeKind,
    title: (String(item.title || '').trim() || 'Sin título').slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
    content: String(item.content || '').slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
    url: String(item.url || '').slice(0, VAULT_LIMITS.MAX_URL_LEN),
    language: String(item.language || '').slice(0, VAULT_LIMITS.MAX_LANG_LEN),
    sourceTool: String(item.sourceTool || '').slice(0, VAULT_LIMITS.MAX_TOOL_LEN),
    tags: sanitizeTagList(Array.isArray(item.tags) ? item.tags.map(String) : []),
    pinned: Boolean(item.pinned),
    favorite: Boolean(item.favorite),
    completed: Boolean(item.completed),
    archived: Boolean(item.archived),
  };
}

export function useVaultStore(onNotify?: (text: string, tone?: 'info' | 'success' | 'error') => void) {
  const [items, setItems] = useState<VaultItem[]>(() => loadLocalItems());
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => {
    const initial = loadLocalPrefs();
    applyDocumentTheme(initial.theme);
    return initial;
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    applyDocumentTheme(prefs.theme);
    try {
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(items));
      } catch {
        // ignore
      }
    }
  }, [items, user]);

  // Listen to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser && currentUser.emailVerified ? currentUser : null);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Sync workspace & subscribe to Firestore when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const displayName = (user.displayName || user.email || 'Usuario').slice(0, 64);
    let active = true;
    let unsubItems: (() => void) | null = null;

    async function bootstrapCloudWorkspace() {
      setSyncing(true);
      const userDocRef = doc(db, 'users', uid);
      const prefsDocRef = doc(db, 'users', uid, 'settings', 'preferences');

      try {
        const userSnap = await getDoc(userDocRef);

        if (!userSnap.exists()) {
          const batch = writeBatch(db);
          batch.set(userDocRef, {
            uid,
            displayName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(prefsDocRef, {
            ownerUid: uid,
            theme: prefs.theme === 'dark' ? 'dark' : 'light',
            focusSessionsCompleted: Math.max(
              0,
              Math.min(100000, Math.floor(prefs.focusSessionsCompleted || 0))
            ),
            pinnedTools: (prefs.pinnedTools || [])
              .map((t) => String(t).slice(0, 32))
              .filter(Boolean)
              .slice(0, VAULT_LIMITS.MAX_PINNED_TOOLS),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const localPending = loadLocalItems();
          for (const localItem of localPending.slice(0, 40)) {
            const safeId = /^[a-zA-Z0-9_-]{4,64}$/.test(String(localItem.id || ''))
              ? localItem.id
              : generateSafeId('ck');
            const itemRef = doc(db, 'users', uid, 'vaultItems', safeId);
            batch.set(itemRef, {
              ...sanitizeVaultPayload({ ...localItem, id: safeId }, uid),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        } else {
          const prefsSnap = await getDoc(prefsDocRef);
          if (!prefsSnap.exists()) {
            await setDoc(prefsDocRef, {
              ownerUid: uid,
              theme: prefs.theme === 'dark' ? 'dark' : 'light',
              focusSessionsCompleted: Math.max(
                0,
                Math.min(100000, Math.floor(prefs.focusSessionsCompleted || 0))
              ),
              pinnedTools: (prefs.pinnedTools || [])
                .map((t) => String(t).slice(0, 32))
                .filter(Boolean)
                .slice(0, VAULT_LIMITS.MAX_PINNED_TOOLS),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const cloudPrefs = prefsSnap.data();
            if (active) {
              setPrefs({
                theme: cloudPrefs.theme === 'dark' ? 'dark' : 'light',
                focusSessionsCompleted:
                  typeof cloudPrefs.focusSessionsCompleted === 'number'
                    ? cloudPrefs.focusSessionsCompleted
                    : 0,
                pinnedTools: Array.isArray(cloudPrefs.pinnedTools)
                  ? (cloudPrefs.pinnedTools as ToolId[])
                  : DEFAULT_PREFS.pinnedTools,
              });
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      } finally {
        if (active) setSyncing(false);
      }

      if (!active) return;
      const itemsPath = `users/${uid}/vaultItems`;
      const q = query(collection(db, itemsPath), where('ownerUid', '==', uid));
      unsubItems = onSnapshot(
        q,
        (snapshot) => {
          const next: VaultItem[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: data.id || d.id,
                ownerUid: data.ownerUid || uid,
                kind: data.kind || 'note',
                title: data.title || 'Sin título',
                content: data.content || '',
                url: data.url || '',
                language: data.language || '',
                sourceTool: data.sourceTool || '',
                tags: Array.isArray(data.tags) ? data.tags : [],
                pinned: Boolean(data.pinned),
                favorite: Boolean(data.favorite),
                completed: Boolean(data.completed),
                archived: Boolean(data.archived),
                createdAtMs: toTimestampMs(data.createdAt),
                updatedAtMs: toTimestampMs(data.updatedAt),
              };
            })
            .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
          setItems(next);
          setSyncing(false);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, itemsPath);
        }
      );
    }

    bootstrapCloudWorkspace();

    return () => {
      active = false;
      if (unsubItems) unsubItems();
    };
  }, [authReady, user]);

  const addItem = useCallback(
    async (input: NewVaultItemInput): Promise<VaultItem> => {
      const now = Date.now();
      const id = generateSafeId('ck');
      const newItem: VaultItem = {
        id,
        ownerUid: user ? user.uid : 'local',
        kind: input.kind,
        title: (input.title.trim() || 'Sin título').slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
        content: (input.content || '').slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
        url: (input.url || '').slice(0, VAULT_LIMITS.MAX_URL_LEN),
        language: (input.language || '').slice(0, VAULT_LIMITS.MAX_LANG_LEN),
        sourceTool: (input.sourceTool || '').slice(0, VAULT_LIMITS.MAX_TOOL_LEN),
        tags: sanitizeTagList(input.tags || []),
        pinned: Boolean(input.pinned),
        favorite: Boolean(input.favorite),
        completed: Boolean(input.completed),
        archived: false,
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (user) {
        const path = `users/${user.uid}/vaultItems/${id}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'vaultItems', id), {
            ...sanitizeVaultPayload(newItem, user.uid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        setItems((prev) => [newItem, ...prev]);
      }
      return newItem;
    },
    [user]
  );

  const updateItem = useCallback(
    async (id: string, patch: Partial<Omit<VaultItem, 'id' | 'ownerUid' | 'createdAtMs'>>) => {
      const target = items.find((i) => i.id === id);
      if (!target) return;
      const merged: VaultItem = {
        ...target,
        ...patch,
        title: (patch.title !== undefined ? patch.title : target.title)
          .trim()
          .slice(0, VAULT_LIMITS.MAX_TITLE_LEN) || 'Sin título',
        content: (patch.content !== undefined ? patch.content : target.content).slice(
          0,
          VAULT_LIMITS.MAX_CONTENT_LEN
        ),
        url: (patch.url !== undefined ? patch.url : target.url).slice(0, VAULT_LIMITS.MAX_URL_LEN),
        language: (patch.language !== undefined ? patch.language : target.language).slice(
          0,
          VAULT_LIMITS.MAX_LANG_LEN
        ),
        sourceTool: (patch.sourceTool !== undefined ? patch.sourceTool : target.sourceTool).slice(
          0,
          VAULT_LIMITS.MAX_TOOL_LEN
        ),
        tags: sanitizeTagList(patch.tags !== undefined ? patch.tags : target.tags),
        updatedAtMs: Date.now(),
      };

      if (user) {
        const path = `users/${user.uid}/vaultItems/${id}`;
        try {
          const payload = sanitizeVaultPayload(merged, user.uid);
          await updateDoc(doc(db, 'users', user.uid, 'vaultItems', id), {
            kind: payload.kind,
            title: payload.title,
            content: payload.content,
            url: payload.url,
            language: payload.language,
            sourceTool: payload.sourceTool,
            tags: payload.tags,
            pinned: payload.pinned,
            favorite: payload.favorite,
            completed: payload.completed,
            archived: payload.archived,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        setItems((prev) => prev.map((it) => (it.id === id ? merged : it)));
      }
    },
    [items, user]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      if (user) {
        const path = `users/${user.uid}/vaultItems/${id}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'vaultItems', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }
    },
    [user]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<WorkspacePreferences>) => {
      const next: WorkspacePreferences = {
        theme: patch.theme ?? prefs.theme,
        focusSessionsCompleted:
          patch.focusSessionsCompleted !== undefined
            ? Math.max(0, Math.min(100000, patch.focusSessionsCompleted))
            : prefs.focusSessionsCompleted,
        pinnedTools: (patch.pinnedTools ?? prefs.pinnedTools).slice(0, VAULT_LIMITS.MAX_PINNED_TOOLS),
      };
      setPrefs(next);

      if (user) {
        const path = `users/${user.uid}/settings/preferences`;
        try {
          await updateDoc(doc(db, 'users', user.uid, 'settings', 'preferences'), {
            theme: next.theme,
            focusSessionsCompleted: next.focusSessionsCompleted,
            pinnedTools: next.pinnedTools,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [prefs, user]
  );

  const toggleTheme = useCallback(() => {
    const nextTheme: ThemeMode = prefs.theme === 'dark' ? 'light' : 'dark';
    updatePreferences({ theme: nextTheme });
  }, [prefs.theme, updatePreferences]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      onNotify?.('Sesión iniciada · Bóveda sincronizada en la nube', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión';
      if (!msg.includes('popup-closed-by-user')) {
        onNotify?.('No se pudo conectar con Google. Intenta de nuevo.', 'error');
      }
    }
  }, [onNotify]);

  const handleSignOut = useCallback(async () => {
    await signOutFirebase();
    setItems(loadLocalItems());
    onNotify?.('Sesión cerrada · Modo local activo', 'info');
  }, [onNotify]);

  const importItems = useCallback(
    async (imported: NewVaultItemInput[]) => {
      if (user) {
        const batch = writeBatch(db);
        const nowItems = imported.slice(0, 50);
        for (const item of nowItems) {
          const id = generateSafeId('imp');
          const built: VaultItem = {
            id,
            ownerUid: user.uid,
            kind: item.kind || 'note',
            title: (item.title || 'Importado').slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
            content: (item.content || '').slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
            url: (item.url || '').slice(0, VAULT_LIMITS.MAX_URL_LEN),
            language: (item.language || '').slice(0, VAULT_LIMITS.MAX_LANG_LEN),
            sourceTool: (item.sourceTool || '').slice(0, VAULT_LIMITS.MAX_TOOL_LEN),
            tags: sanitizeTagList(item.tags || []),
            pinned: Boolean(item.pinned),
            favorite: Boolean(item.favorite),
            completed: Boolean(item.completed),
            archived: false,
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
          batch.set(doc(db, 'users', user.uid, 'vaultItems', id), {
            ...sanitizeVaultPayload(built, user.uid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/vaultItems`);
        }
      } else {
        const now = Date.now();
        const built = imported.slice(0, 50).map((item) => ({
          id: generateSafeId('imp'),
          ownerUid: 'local',
          kind: item.kind || 'note',
          title: (item.title || 'Importado').slice(0, VAULT_LIMITS.MAX_TITLE_LEN),
          content: (item.content || '').slice(0, VAULT_LIMITS.MAX_CONTENT_LEN),
          url: (item.url || '').slice(0, VAULT_LIMITS.MAX_URL_LEN),
          language: (item.language || '').slice(0, VAULT_LIMITS.MAX_LANG_LEN),
          sourceTool: (item.sourceTool || '').slice(0, VAULT_LIMITS.MAX_TOOL_LEN),
          tags: sanitizeTagList(item.tags || []),
          pinned: Boolean(item.pinned),
          favorite: Boolean(item.favorite),
          completed: Boolean(item.completed),
          archived: false,
          createdAtMs: now,
          updatedAtMs: now,
        }));
        setItems((prev) => [...built, ...prev]);
      }
    },
    [user]
  );

  return {
    items,
    prefs,
    user,
    authReady,
    syncing,
    addItem,
    updateItem,
    deleteItem,
    updatePreferences,
    toggleTheme,
    handleSignIn,
    handleSignOut,
    importItems,
  };
}
