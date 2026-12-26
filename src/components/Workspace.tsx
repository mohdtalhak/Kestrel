import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  History,
  KeyRound,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createTokenEntry,
  deleteHistoryRecord,
  emptyTrashTokens,
  importParsedNotes,
  moveTokenToTrash,
  permanentlyDeleteToken,
  replaceTokenFromRefresh,
  restoreTokenFromTrash,
  restoreTokenVersion,
  toggleTokenFavorite,
  toggleTokenPin,
  updateTokenEntry,
} from '../lib/vaultService';
import {
  AUTH_TYPE_LABELS,
  ENVIRONMENT_LABELS,
  TokenEntry,
  TokenEnvironment,
  TokenFormInput,
  TokenHistory,
  TokenStatus,
  WorkspaceView,
} from '../types/token';
import {
  formatBearerValue,
  formatExactDate,
  getTokenStatus,
  maskToken,
  ParsedNoteCandidate,
} from '../lib/jwt';
import { useApp } from '../contexts/AppContext';
import { BrandMark } from './BrandMark';
import { setFaviconActive } from '../lib/favicon';
import { ThemeToggle } from './ThemeToggle';
import { StatusText } from './StatusText';
import { ActiveSessionStrip } from './ActiveSessionStrip';
import { RefreshTokenModal } from './RefreshTokenModal';
import { TokenDrawer } from './TokenDrawer';
import { ImportModal } from './ImportModal';
import { HistoryView } from './HistoryView';
import { TrashView } from './TrashView';

type StatusFilter = 'all' | TokenStatus;
type SortMode = 'updated' | 'expiry' | 'name';
type DisplayLayout = 'table' | 'grid';

export function Workspace() {
  const { user, profile, authReady, authError, retryProfileSync, signOutUser, pushToast } = useApp();
  const uid = user?.uid;

  const [tokens, setTokens] = useState<TokenEntry[]>([]);
  const [history, setHistory] = useState<TokenHistory[]>([]);
  const [tokensLoading, setTokensLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const [view, setView] = useState<WorkspaceView>('all');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedEnv, setSelectedEnv] = useState<'all' | TokenEnvironment>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [layout, setLayout] = useState<DisplayLayout>('table');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [activeTokenId, setActiveTokenId] = useState<string | null>(null);
  const [refreshTarget, setRefreshTarget] = useState<TokenEntry | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT';
      if ((e.key === '/' && !inField) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!authReady || !uid) return;
    setTokensLoading(true);
    const path = `users/${uid}/tokens`;
    const q = query(collection(db, 'users', uid, 'tokens'), where('ownerId', '==', uid), limit(250));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as TokenEntry);
        docs.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setTokens(docs);
        setSyncError(null);
        setTokensLoading(false);
      },
      (error) => {
        setTokensLoading(false);
        const msg = error instanceof Error ? error.message : String(error);
        setSyncError(
          msg.includes('permission-denied-on-the-service') || msg.toLowerCase().includes('offline')
            ? 'Unable to connect to Cloud Firestore. Verify this origin is allowed in your Google Cloud API key HTTP referrers and that Token Service API & Cloud Firestore API are enabled.'
            : 'Unable to load your saved tokens right now.'
        );
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setHistoryLoading(true);
    const path = `users/${uid}/history`;
    const q = query(collection(db, 'users', uid, 'history'), where('ownerId', '==', uid), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as TokenHistory);
        docs.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setHistory(docs);
        setHistoryLoading(false);
      },
      (error) => {
        setHistoryLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  const activeTokens = useMemo(() => tokens.filter((t) => !t.isDeleted), [tokens]);
  const trashedTokens = useMemo(
    () =>
      tokens
        .filter((t) => t.isDeleted)
        .sort((a, b) => (b.deletedAt?.toMillis?.() ?? 0) - (a.deletedAt?.toMillis?.() ?? 0)),
    [tokens]
  );

  const favoriteCount = useMemo(
    () => activeTokens.filter((t) => t.isFavorite).length,
    [activeTokens]
  );

  const pinnedTokens = useMemo(
    () => activeTokens.filter((t) => Boolean(t.isPinned)),
    [activeTokens]
  );

  const statusCounts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const t of activeTokens) {
      const s = getTokenStatus(t.expiresAt, nowMs);
      if (s === 'active' || s === 'no_expiry') active += 1;
      else if (s === 'expiring') expiring += 1;
      else if (s === 'expired') expired += 1;
    }
    return { active, expiring, expired, total: active + expiring + expired };
  }, [activeTokens, nowMs]);

  const hasActiveToken =
    refreshTarget !== null || statusCounts.active > 0 || statusCounts.expiring > 0;

  useEffect(() => {
    setFaviconActive(hasActiveToken);
  }, [hasActiveToken]);

  useEffect(() => {
    return () => {
      setFaviconActive(false);
    };
  }, []);

  const projectList = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of activeTokens) {
      const key = t.project.trim() || 'Uncategorized';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [activeTokens]);

  const filteredTokens = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeTokens.filter((t) => {
      if (view === 'favorites' && !t.isFavorite) return false;
      const proj = t.project.trim() || 'Uncategorized';
      if (selectedProject !== 'all' && proj !== selectedProject) return false;
      if (selectedEnv !== 'all' && t.environment !== selectedEnv) return false;
      if (statusFilter !== 'all') {
        const st = getTokenStatus(t.expiresAt, nowMs);
        if (statusFilter === 'active') {
          if (st !== 'active' && st !== 'no_expiry') return false;
        } else if (st !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.project.toLowerCase().includes(q) ||
        t.environment.toLowerCase().includes(q) ||
        t.endpoint.toLowerCase().includes(q) ||
        t.accountLabel.toLowerCase().includes(q) ||
        t.roles.toLowerCase().includes(q) ||
        t.headerName.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'expiry') {
        const ae = a.expiresAt?.toMillis?.() ?? Number.POSITIVE_INFINITY;
        const be = b.expiresAt?.toMillis?.() ?? Number.POSITIVE_INFINITY;
        return ae - be;
      }
      return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
    });
    return list;
  }, [activeTokens, view, selectedProject, selectedEnv, statusFilter, searchQuery, sortMode, nowMs]);

  const activeTokenForDrawer = useMemo(
    () => (activeTokenId ? tokens.find((t) => t.id === activeTokenId) ?? null : null),
    [activeTokenId, tokens]
  );

  const handleCopy = useCallback(
    async (text: string, label: string, visualKey?: string) => {
      try {
        await navigator.clipboard.writeText(text);
        if (visualKey) {
          setCopiedId(visualKey);
          window.setTimeout(() => setCopiedId((prev) => (prev === visualKey ? null : prev)), 1600);
        }
        pushToast({ title: label, tone: 'success' });
      } catch {
        pushToast({
          title: 'Could not copy to clipboard',
          description: 'Select the token and copy manually.',
          tone: 'error',
        });
      }
    },
    [pushToast]
  );

  const openCreateDrawer = () => {
    setDrawerMode('create');
    setActiveTokenId(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (token: TokenEntry) => {
    setDrawerMode('edit');
    setActiveTokenId(token.id);
    setDrawerOpen(true);
  };

  const handleSaveToken = async (input: TokenFormInput, existingToken: TokenEntry | null) => {
    if (!uid) return;
    if (existingToken) {
      const replaced = input.value !== existingToken.value;
      await updateTokenEntry(uid, existingToken, input);
      pushToast({
        title: replaced ? 'Token replaced & versioned' : 'Changes saved',
        description: replaced
          ? `Previous value saved in History (v${existingToken.version}).`
          : existingToken.name,
        tone: 'success',
      });
    } else {
      await createTokenEntry(uid, input);
      pushToast({ title: 'Token saved', description: input.name.trim(), tone: 'success' });
    }
  };

  const handleMoveToTrash = async (token: TokenEntry) => {
    if (!uid) return;
    await moveTokenToTrash(uid, token);
    pushToast({
      title: `Moved "${token.name}" to Trash`,
      description: 'You can restore it anytime from Trash.',
      tone: 'info',
      actionLabel: 'Undo',
      onAction: () => {
        restoreTokenFromTrash(uid, token)
          .then(() => pushToast({ title: `Restored "${token.name}"`, tone: 'success' }))
          .catch(() => pushToast({ title: 'Could not undo delete', tone: 'error' }));
      },
    });
  };

  const handleRestoreFromTrash = async (token: TokenEntry) => {
    if (!uid) return;
    await restoreTokenFromTrash(uid, token);
    pushToast({ title: `Restored "${token.name}"`, description: 'Back in your active vault.', tone: 'success' });
  };

  const handlePermanentDelete = async (token: TokenEntry) => {
    if (!uid) return;
    await permanentlyDeleteToken(uid, token);
    pushToast({ title: `Deleted "${token.name}" forever`, tone: 'info' });
  };

  const handleEmptyTrash = async () => {
    if (!uid) return;
    const count = trashedTokens.length;
    await emptyTrashTokens(uid, trashedTokens);
    pushToast({ title: `Emptied Trash (${count} removed)`, tone: 'info' });
  };

  const handleRestoreVersion = async (token: TokenEntry, value: string, fromVersion: number) => {
    if (!uid) return;
    await restoreTokenVersion(uid, token, value, fromVersion);
    pushToast({
      title: `Restored v${fromVersion} value`,
      description: `"${token.name}" now holds your restored token.`,
      tone: 'success',
    });
  };

  const handleDeleteHistory = async (item: TokenHistory) => {
    if (!uid) return;
    await deleteHistoryRecord(uid, item);
    pushToast({ title: 'History entry removed', tone: 'info' });
  };

  const handleToggleFavorite = async (token: TokenEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!uid) return;
    await toggleTokenFavorite(uid, token);
  };

  const handleTogglePin = async (token: TokenEntry, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!uid) return;
    const nowPinned = await toggleTokenPin(uid, token);
    pushToast({
      title: nowPinned ? `Pinned "${token.name}"` : `Unpinned "${token.name}"`,
      description: nowPinned ? 'Added to Active sessions strip.' : 'Removed from Active sessions strip.',
      tone: 'info',
    });
  };

  const handleOpenRefresh = (token: TokenEntry) => {
    setRefreshTarget(token);
  };

  const handleRefreshSave = async (token: TokenEntry, newValue: string, sourceNote?: string) => {
    if (!uid) return;
    const nextVersion = await replaceTokenFromRefresh(uid, token, newValue, sourceNote);
    pushToast({
      title: `Refreshed "${token.name}"`,
      description: `Saved as v${nextVersion}. Previous token kept in History.`,
      tone: 'success',
    });
  };

  const handleImportNotes = async (candidates: ParsedNoteCandidate[]) => {
    if (!uid) return;
    const count = await importParsedNotes(uid, candidates);
    pushToast({
      title: `Imported ${count} ${count === 1 ? 'token' : 'tokens'}`,
      description: 'All parsed entries are now saved in Kestrel.',
      tone: 'success',
    });
    setView('all');
    setSelectedProject('all');
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      count: activeTokens.length,
      tokens: activeTokens.map((t) => ({
        name: t.name,
        project: t.project,
        environment: t.environment,
        authType: t.authType,
        headerName: t.headerName,
        value: t.value,
        endpoint: t.endpoint,
        accountLabel: t.accountLabel,
        roles: t.roles,
        notes: t.notes,
        tags: t.tags,
        expiresAt: t.expiresAt ? t.expiresAt.toDate().toISOString() : null,
        version: t.version,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kestrel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Backup exported', description: `${activeTokens.length} active tokens saved to JSON.`, tone: 'success' });
  };

  const selectNavView = (nextView: WorkspaceView) => {
    setView(nextView);
    if (nextView === 'history' || nextView === 'trash') {
      setSelectedProject('all');
    }
    setMobileMenuOpen(false);
  };

  const breadcrumbTitle =
    view === 'history'
      ? 'History'
      : view === 'trash'
        ? 'Trash'
        : view === 'favorites'
          ? 'Favorites'
          : selectedProject !== 'all'
            ? selectedProject
            : 'All Tokens';

  const initials = (profile?.displayName || user?.displayName || user?.email || 'D')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const healthPct = (count: number) =>
    statusCounts.total > 0 ? `${Math.round((count / statusCounts.total) * 100)}%` : '0%';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-zinc-200 dark:border-[#1E1E22] shrink-0">
        <span className="inline-flex items-center gap-2.5">
          <BrandMark size="md" status={hasActiveToken ? 'active' : 'inactive'} />
          <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
            Kestrel
          </span>
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-7">
        {/* Primary Navigation */}
        <nav className="space-y-0.5" aria-label="Primary">
          {([
            { id: 'all', label: 'All Tokens', icon: KeyRound, count: activeTokens.length },
            { id: 'favorites', label: 'Favorites', icon: Star, count: favoriteCount },
            { id: 'history', label: 'History', icon: History, count: history.length },
            { id: 'trash', label: 'Trash', icon: Trash2, count: trashedTokens.length },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = view === item.id && (item.id !== 'all' || selectedProject === 'all');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'all') setSelectedProject('all');
                  selectNavView(item.id);
                }}
                className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-[#17171B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-bg"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-lg bg-zinc-200/75 dark:bg-[#1B1B20] border border-zinc-300/60 dark:border-[#2A2A30]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="relative z-10 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-500">
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Projects */}
        {projectList.length > 0 && (
          <div className="space-y-1.5">
            <p className="px-3 text-xs font-semibold text-zinc-500 dark:text-zinc-500">
              Projects
            </p>
            <div className="space-y-0.5">
              {projectList.map(([proj, count]) => {
                const active = view === 'all' && selectedProject === proj;
                return (
                  <button
                    key={proj}
                    type="button"
                    onClick={() => {
                      setView('all');
                      setSelectedProject(proj);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                      active
                        ? 'bg-zinc-200/70 dark:bg-[#1B1B20] text-zinc-950 dark:text-white font-medium'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-[#17171B] hover:text-zinc-950 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-500' : 'text-zinc-400 dark:text-zinc-500'}`} />
                      <span className="truncate">{proj}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-zinc-400 dark:text-zinc-600">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Environment quick filter */}
        <div className="space-y-2">
          <p className="px-3 text-xs font-semibold text-zinc-500 dark:text-zinc-500">
            Environment
          </p>
          <div className="px-2 flex flex-wrap gap-1.5">
            {(['all', 'local', 'dev', 'staging', 'prod'] as const).map((env) => {
              const active = selectedEnv === env;
              return (
                <button
                  key={env}
                  type="button"
                  onClick={() => {
                    setSelectedEnv(env);
                    if (view === 'history' || view === 'trash') setView('all');
                    setMobileMenuOpen(false);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-950 border-zinc-950 text-white dark:bg-amber-400 dark:border-amber-400 dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-[#242429] text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  {env === 'all' ? 'All' : ENVIRONMENT_LABELS[env]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Account Footer */}
      <div className="p-3 border-t border-zinc-200 dark:border-[#1E1E22] shrink-0">
        <div className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-zinc-100/70 dark:bg-[#141417] border border-zinc-200/70 dark:border-[#222226]">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account avatar'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-zinc-300 dark:border-zinc-700"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-zinc-950 dark:bg-amber-400 text-white dark:text-zinc-950 text-xs font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
              {profile?.displayName || user?.displayName || 'Developer'}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]">
      {/* Desktop Obsidian/Paper Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 border-r border-zinc-200 dark:border-[#1E1E22] bg-white dark:bg-[#0D0D10] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-[#0D0D10] border-r border-zinc-200 dark:border-[#1E1E22] shadow-2xl"
            >
              {renderSidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-zinc-200/80 dark:border-[#1E1E22] bg-[#F7F7F5]/85 dark:bg-[#09090B]/85 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500 dark:text-zinc-500 hidden sm:inline whitespace-nowrap">
                Kestrel
              </span>
              <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline">/</span>
              <h1 className="font-display text-base font-bold tracking-tight text-zinc-950 dark:text-white truncate">
                {breadcrumbTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors shadow-sm whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New token</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
          {(authError || syncError) && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                  {authError || syncError}
                </p>
              </div>
              <button
                type="button"
                disabled={retrying}
                onClick={async () => {
                  setRetrying(true);
                  try {
                    setSyncError(null);
                    await retryProfileSync();
                  } finally {
                    setRetrying(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#141417] text-amber-900 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                {retrying ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}

          {/* Active Sessions Quick-Copy Strip */}
          {(view === 'all' || view === 'favorites') && (
            <ActiveSessionStrip
              tokens={pinnedTokens}
              nowMs={nowMs}
              copiedId={copiedId}
              onCopy={(val, label, key) => handleCopy(val, label, key)}
              onOpen={openEditDrawer}
              onUnpin={(token) => handleTogglePin(token)}
              onRefresh={handleOpenRefresh}
            />
          )}

          {/* Interactive Executive Summary Strip */}
          {(view === 'all' || view === 'favorites') && (
            <section aria-label="Token summary" className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    id: 'active' as const,
                    label: 'Active',
                    count: statusCounts.active,
                    accent: 'text-emerald-700 dark:text-emerald-400',
                    activeRing: 'border-emerald-500/60 dark:border-emerald-500/50',
                    onClick: () => setStatusFilter(statusFilter === 'active' ? 'all' : 'active'),
                    selected: statusFilter === 'active',
                  },
                  {
                    id: 'expiring' as const,
                    label: 'Expiring in 24h',
                    count: statusCounts.expiring,
                    accent: 'text-amber-700 dark:text-amber-400',
                    activeRing: 'border-amber-500/60 dark:border-amber-400/60',
                    onClick: () => setStatusFilter(statusFilter === 'expiring' ? 'all' : 'expiring'),
                    selected: statusFilter === 'expiring',
                  },
                  {
                    id: 'expired' as const,
                    label: 'Expired',
                    count: statusCounts.expired,
                    accent: 'text-rose-700 dark:text-rose-400',
                    activeRing: 'border-rose-500/60 dark:border-rose-500/50',
                    onClick: () => setStatusFilter(statusFilter === 'expired' ? 'all' : 'expired'),
                    selected: statusFilter === 'expired',
                  },
                  {
                    id: 'trash' as const,
                    label: 'In Trash',
                    count: trashedTokens.length,
                    accent: 'text-zinc-900 dark:text-zinc-200',
                    activeRing: 'border-zinc-400 dark:border-zinc-600',
                    onClick: () => selectNavView('trash'),
                    selected: false,
                  },
                ].map((stat) => (
                  <button
                    key={stat.id}
                    type="button"
                    onClick={stat.onClick}
                    className={`surface-card rounded-xl px-5 py-4 text-left transition-all hover:border-zinc-300 dark:hover:border-zinc-600 active:scale-[0.99] ${
                      stat.selected ? stat.activeRing : ''
                    }`}
                  >
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {stat.label}
                    </p>
                    <p className={`font-display text-3xl font-bold tracking-tight tabular-nums mt-1 ${stat.accent}`}>
                      {stat.count}
                    </p>
                  </button>
                ))}
              </div>

              {statusCounts.total > 0 && (
                <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-[#1A1A1E] overflow-hidden flex gap-0.5">
                  {statusCounts.active > 0 && (
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: healthPct(statusCounts.active) }}
                    />
                  )}
                  {statusCounts.expiring > 0 && (
                    <div
                      className="h-full bg-amber-400 transition-all duration-500"
                      style={{ width: healthPct(statusCounts.expiring) }}
                    />
                  )}
                  {statusCounts.expired > 0 && (
                    <div
                      className="h-full bg-rose-500/80 transition-all duration-500"
                      style={{ width: healthPct(statusCounts.expired) }}
                    />
                  )}
                </div>
              )}
            </section>
          )}

          <AnimatePresence mode="wait">
            {view === 'history' ? (
              <motion.div
                key="history-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <HistoryView
                  items={history}
                  activeTokens={activeTokens}
                  loading={historyLoading}
                  onCopy={(val, label) => handleCopy(val, label)}
                  onRestoreVersion={handleRestoreVersion}
                  onDeleteRecord={handleDeleteHistory}
                />
              </motion.div>
            ) : view === 'trash' ? (
              <motion.div
                key="trash-view"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <TrashView
                  tokens={trashedTokens}
                  loading={tokensLoading}
                  nowMs={nowMs}
                  onRestore={handleRestoreFromTrash}
                  onDeleteForever={handlePermanentDelete}
                  onEmptyTrash={handleEmptyTrash}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`tokens-view-${view}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4"
              >
                {/* Search, Segmented Status & Utilities Toolbar */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        placeholder="Search tokens, services, endpoints…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] pl-9 pr-14 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 dark:focus:border-amber-400 transition-colors"
                      />
                      {searchQuery ? (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 dark:hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded border border-zinc-200 dark:border-[#27272C] text-zinc-400 dark:text-zinc-500">
                          /
                        </kbd>
                      )}
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-[#141417] border border-zinc-200/60 dark:border-[#222226] self-start sm:self-auto overflow-x-auto max-w-full">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'active', label: 'Active' },
                        { id: 'expiring', label: 'Expiring' },
                        { id: 'expired', label: 'Expired' },
                      ] as const).map((tab) => {
                        const active = statusFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'text-zinc-950 dark:text-white'
                                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="status-filter-pill"
                                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute inset-0 rounded-md bg-white dark:bg-[#232328] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Sort tokens"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    >
                      <option value="updated">Sort: Recently updated</option>
                      <option value="expiry">Sort: Expiring soonest</option>
                      <option value="name">Sort: Name (A–Z)</option>
                    </select>

                    <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] p-0.5">
                      <button
                        type="button"
                        onClick={() => setLayout('table')}
                        aria-label="Table view"
                        title="Table view"
                        className={`p-1.5 rounded-md transition-colors ${
                          layout === 'table'
                            ? 'bg-zinc-200/80 dark:bg-[#242429] text-zinc-950 dark:text-white'
                            : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <List className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayout('grid')}
                        aria-label="Grid view"
                        title="Grid view"
                        className={`p-1.5 rounded-md transition-colors ${
                          layout === 'grid'
                            ? 'bg-zinc-200/80 dark:bg-[#242429] text-zinc-950 dark:text-white'
                            : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setImportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#19191D] transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Import notes
                    </button>

                    {activeTokens.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportBackup}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#19191D] transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export JSON
                      </button>
                    )}
                  </div>
                </div>

                {/* Loading / Empty / Populated */}
                {tokensLoading ? (
                  <div className="surface-card rounded-2xl divide-y divide-zinc-100 dark:divide-[#1D1D21] overflow-hidden">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="px-6 py-4 flex items-center justify-between gap-4 animate-pulse">
                        <div className="space-y-2 flex-1">
                          <div className="h-4 w-52 rounded bg-zinc-200 dark:bg-zinc-800" />
                          <div className="h-3 w-72 rounded bg-zinc-100 dark:bg-zinc-800/60" />
                        </div>
                        <div className="h-6 w-32 rounded bg-zinc-100 dark:bg-zinc-800/60" />
                        <div className="h-7 w-24 rounded-md bg-zinc-100 dark:bg-zinc-800/60" />
                      </div>
                    ))}
                  </div>
                ) : filteredTokens.length === 0 ? (
                  <div className="surface-card rounded-2xl py-20 px-6 text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-[#27272C] text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        {activeTokens.length === 0
                          ? 'Your Kestrel vault is empty'
                          : 'No tokens match your current filters'}
                      </h3>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                        {activeTokens.length === 0
                          ? 'Save your first Spring Boot, Postman, or DBeaver token manually, or paste directly from your Notepad.'
                          : 'Try clearing the search query or switching your environment and status filters.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      {activeTokens.length === 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={openCreateDrawer}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            Add first token
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#19191D] transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                            Import from Notepad
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('all');
                            setSelectedEnv('all');
                            setSelectedProject('all');
                          }}
                          className="px-4 py-2 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#19191D] transition-colors"
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                  </div>
                ) : layout === 'table' ? (
                  <div className="surface-card rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200 dark:border-[#1E1E22] text-xs font-medium text-zinc-500 dark:text-zinc-500 bg-zinc-50/80 dark:bg-[#0D0D10]">
                            <th className="py-3 pl-5 pr-2 w-10"></th>
                            <th className="py-3 px-3">Token</th>
                            <th className="py-3 px-3 hidden md:table-cell">Value</th>
                            <th className="py-3 px-3">Lifetime</th>
                            <th className="py-3 px-3 hidden xl:table-cell text-right">Updated</th>
                            <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-[#1D1D21]">
                          {filteredTokens.map((token) => {
                            const rawKey = `raw_${token.id}`;
                            const bearerKey = `bearer_${token.id}`;
                            return (
                              <tr
                                key={token.id}
                                onClick={() => openEditDrawer(token)}
                                className="group cursor-pointer hover:bg-zinc-50 dark:hover:bg-[#16161A] transition-colors"
                              >
                                <td className="py-4 pl-5 pr-2 align-middle">
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleFavorite(token, e)}
                                    aria-label={token.isFavorite ? 'Remove from favorites' : 'Favorite token'}
                                    className={`p-1 rounded transition-colors ${
                                      token.isFavorite
                                        ? 'text-amber-500 dark:text-amber-400'
                                        : 'text-zinc-300 dark:text-zinc-700 hover:text-amber-500'
                                    }`}
                                  >
                                    <Star className={`w-4 h-4 ${token.isFavorite ? 'fill-current' : ''}`} />
                                  </button>
                                </td>

                                <td className="py-4 px-3 align-middle min-w-[200px] max-w-[340px]">
                                  <div className="flex items-baseline gap-2">
                                    <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                                      {token.name}
                                    </span>
                                    <span className="text-xs font-mono text-zinc-400 dark:text-zinc-600 tabular-nums shrink-0">
                                      v{token.version}
                                    </span>
                                  </div>
                                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                                    <span>{token.project || 'Uncategorized'}</span>
                                    <span aria-hidden="true" className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                                    <span>{ENVIRONMENT_LABELS[token.environment]}</span>
                                    <span aria-hidden="true" className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                                    <span>{AUTH_TYPE_LABELS[token.authType]}</span>
                                    {token.accountLabel && (
                                      <>
                                        <span aria-hidden="true" className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                                        <span className="font-mono">{token.accountLabel}</span>
                                      </>
                                    )}
                                  </div>
                                </td>

                                <td className="py-4 px-3 align-middle hidden md:table-cell">
                                  <code className="text-xs font-mono text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-[#09090B] border border-zinc-200/80 dark:border-[#222226] px-2.5 py-1 rounded-md whitespace-nowrap inline-block">
                                    {maskToken(token.value)}
                                  </code>
                                </td>

                                <td className="py-4 px-3 align-middle">
                                  <StatusText
                                    expiresAt={token.expiresAt}
                                    issuedAt={token.issuedAt}
                                    nowMs={nowMs}
                                    showBar
                                  />
                                </td>

                                <td className="py-4 px-3 align-middle hidden xl:table-cell text-right text-xs font-mono text-zinc-500 dark:text-zinc-500 tabular-nums whitespace-nowrap">
                                  {formatExactDate(token.updatedAt)}
                                </td>

                                <td
                                  className="py-4 pl-3 pr-5 align-middle text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(token.value, `Copied "${token.name}"`, rawKey)}
                                      title="Copy raw token"
                                      aria-label={`Copy raw value for ${token.name}`}
                                      className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200/80 dark:border-[#27272C] bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                                    >
                                      {copiedId === rawKey ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                      <span className="hidden sm:inline">Copy</span>
                                    </button>
                                    {(token.authType === 'bearer_jwt' ||
                                      token.headerName.toLowerCase() === 'authorization') && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(
                                            formatBearerValue(token.value),
                                            `Copied Bearer token for "${token.name}"`,
                                            bearerKey
                                          )
                                        }
                                        title="Copy with Bearer prefix"
                                        aria-label={`Copy Bearer header for ${token.name}`}
                                        className="px-2.5 py-1.5 text-xs font-semibold rounded-md text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors whitespace-nowrap hidden sm:inline-flex items-center gap-1"
                                      >
                                        {copiedId === bearerKey && (
                                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                                        )}
                                        Bearer
                                      </button>
                                    )}
                                    {token.loginUrl?.trim() && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenRefresh(token)}
                                        title="Refresh via login template"
                                        aria-label={`Refresh ${token.name}`}
                                        className="p-1.5 rounded-md text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => handleTogglePin(token, e)}
                                      title={token.isPinned ? 'Unpin from Active Sessions' : 'Pin to Active Sessions'}
                                      aria-label={token.isPinned ? `Unpin ${token.name}` : `Pin ${token.name}`}
                                      className={`p-1.5 rounded-md transition-colors ${
                                        token.isPinned
                                          ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10'
                                          : 'text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                      }`}
                                    >
                                      {token.isPinned ? (
                                        <PinOff className="w-3.5 h-3.5" />
                                      ) : (
                                        <Pin className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditDrawer(token)}
                                      title="Edit or replace token"
                                      aria-label={`Edit ${token.name}`}
                                      className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveToTrash(token)}
                                      title="Move to Trash"
                                      aria-label={`Move ${token.name} to Trash`}
                                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredTokens.map((token) => {
                      const rawKey = `raw_${token.id}`;
                      const bearerKey = `bearer_${token.id}`;
                      const revealed = Boolean(revealedCardIds[token.id]);
                      return (
                        <motion.div
                          key={token.id}
                          layout
                          whileHover={{ y: -2 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          onClick={() => openEditDrawer(token)}
                          className="cursor-pointer surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-baseline gap-2">
                                  <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white truncate">
                                    {token.name}
                                  </h3>
                                  <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-600">
                                    v{token.version}
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                                  {token.project || 'Uncategorized'} · {ENVIRONMENT_LABELS[token.environment]} · {AUTH_TYPE_LABELS[token.authType]}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => handleToggleFavorite(token, e)}
                                aria-label={token.isFavorite ? 'Remove favorite' : 'Favorite'}
                                className={`p-1 rounded shrink-0 ${
                                  token.isFavorite
                                    ? 'text-amber-500 dark:text-amber-400'
                                    : 'text-zinc-300 dark:text-zinc-700 hover:text-amber-500'
                                }`}
                              >
                                <Star className={`w-4 h-4 ${token.isFavorite ? 'fill-current' : ''}`} />
                              </button>
                            </div>

                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between gap-2 rounded-lg bg-zinc-100 dark:bg-[#09090B] border border-zinc-200/80 dark:border-[#222226] px-3 py-2"
                            >
                              <code className="text-xs font-mono text-zinc-600 dark:text-zinc-300 truncate">
                                {revealed ? token.value : maskToken(token.value)}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedCardIds((prev) => ({
                                    ...prev,
                                    [token.id]: !prev[token.id],
                                  }))
                                }
                                aria-label={revealed ? 'Hide token value' : 'Reveal token value'}
                                className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 shrink-0"
                              >
                                {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>

                            <StatusText
                              expiresAt={token.expiresAt}
                              issuedAt={token.issuedAt}
                              nowMs={nowMs}
                              showBar
                            />
                          </div>

                          <div
                            className="pt-3.5 border-t border-zinc-100 dark:border-[#1E1E22] flex items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopy(token.value, `Copied "${token.name}"`, rawKey)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-[#27272C] bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                              >
                                {copiedId === rawKey ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                Copy
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    formatBearerValue(token.value),
                                    `Copied Bearer for "${token.name}"`,
                                    bearerKey
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold rounded-md text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                              >
                                Bearer
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              {token.loginUrl?.trim() && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRefresh(token)}
                                  title="Refresh via login template"
                                  aria-label={`Refresh ${token.name}`}
                                  className="p-1.5 rounded-md text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => handleTogglePin(token, e)}
                                title={token.isPinned ? 'Unpin from Active Sessions' : 'Pin to Active Sessions'}
                                aria-label={token.isPinned ? `Unpin ${token.name}` : `Pin ${token.name}`}
                                className={`p-1.5 rounded-md transition-colors ${
                                  token.isPinned
                                    ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10'
                                    : 'text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                              >
                                {token.isPinned ? (
                                  <PinOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Pin className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveToTrash(token)}
                                aria-label={`Move ${token.name} to Trash`}
                                className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <TokenDrawer
        open={drawerOpen}
        mode={drawerMode}
        token={activeTokenForDrawer}
        allTokens={tokens}
        historyItems={history}
        existingProjects={projectList.map(([p]) => p)}
        nowMs={nowMs}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveToken}
        onTrash={handleMoveToTrash}
        onRestoreVersion={handleRestoreVersion}
        onSwitchToken={(target) => {
          setDrawerMode('edit');
          setActiveTokenId(target.id);
        }}
        onRestoreTrashed={handleRestoreFromTrash}
        onOpenRefresh={(target) => {
          setDrawerOpen(false);
          setRefreshTarget(target);
        }}
        onCopy={(val, label) => handleCopy(val, label)}
      />

      <ImportModal
        open={importOpen}
        existingTokens={tokens}
        onClose={() => setImportOpen(false)}
        onImport={handleImportNotes}
      />

      <RefreshTokenModal
        open={refreshTarget !== null}
        token={refreshTarget}
        onClose={() => setRefreshTarget(null)}
        onSaveNewValue={handleRefreshSave}
        onCopy={(val, label) => handleCopy(val, label)}
      />
    </div>
  );
}
