import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Eye, EyeOff, History, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  ENVIRONMENT_LABELS,
  HISTORY_ACTION_LABELS,
  HistoryAction,
  TokenEntry,
  TokenHistory,
} from '../types/token';
import { formatExactDate, maskToken } from '../lib/jwt';

interface HistoryViewProps {
  items: TokenHistory[];
  activeTokens: TokenEntry[];
  loading: boolean;
  onCopy: (value: string, label: string) => void;
  onRestoreVersion: (token: TokenEntry, value: string, fromVersion: number) => Promise<void>;
  onDeleteRecord: (item: TokenHistory) => Promise<void>;
}

const ACTION_FILTERS: Array<{ id: 'all' | HistoryAction; label: string }> = [
  { id: 'all', label: 'All events' },
  { id: 'token_replaced', label: 'Replaced' },
  { id: 'created', label: 'Created' },
  { id: 'trashed', label: 'Trashed' },
  { id: 'restored', label: 'Restored' },
];

export function HistoryView({
  items,
  activeTokens,
  loading,
  onCopy,
  onRestoreVersion,
  onDeleteRecord,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | HistoryAction>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const tokenById = useMemo(() => {
    const map = new Map<string, TokenEntry>();
    for (const t of activeTokens) {
      map.set(t.id, t);
    }
    return map;
  }, [activeTokens]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (actionFilter !== 'all' && item.action !== actionFilter) return false;
      if (!q) return true;
      return (
        item.tokenName.toLowerCase().includes(q) ||
        item.project.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.environment.toLowerCase().includes(q)
      );
    });
  }, [items, search, actionFilter]);

  if (loading) {
    return (
      <div className="surface-card rounded-2xl divide-y divide-zinc-200 dark:divide-[#1E1E22] overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-5 flex items-center justify-between gap-4 animate-pulse">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-48 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-72 rounded bg-zinc-100 dark:bg-zinc-800/60" />
            </div>
            <div className="h-3 w-24 rounded bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search history by token or project…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 dark:border-[#222226] bg-white dark:bg-[#111113] pl-9 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 dark:focus:border-amber-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-[#141417] border border-zinc-200/60 dark:border-[#222226] overflow-x-auto">
          {ACTION_FILTERS.map((f) => {
            const active = actionFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActionFilter(f.id)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="history-filter-pill"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-md bg-white dark:bg-[#232328] shadow-sm"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl py-16 px-6 text-center space-y-2">
          <History className="w-7 h-7 mx-auto text-zinc-400 dark:text-zinc-600" />
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {items.length === 0 ? 'No history yet' : 'No matching history entries'}
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            {items.length === 0
              ? 'Every time you save, replace, move to Trash, or restore a token, a timestamped snapshot appears here.'
              : 'Try clearing your search or choosing a different event filter.'}
          </p>
        </div>
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-zinc-100 dark:divide-[#1D1D21] overflow-hidden">
          {filtered.map((item) => {
            const snapshot = item.previousValue || item.newValue;
            const revealed = Boolean(revealedIds[item.id]);
            const linkedToken = tokenById.get(item.tokenId);
            const canRollback =
              linkedToken &&
              !linkedToken.isDeleted &&
              Boolean(item.previousValue) &&
              item.previousValue !== linkedToken.value;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="p-4 sm:px-6 space-y-3 hover:bg-zinc-50/70 dark:hover:bg-[#161619] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-semibold text-zinc-950 dark:text-white">
                        {item.tokenName}
                      </span>
                      <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                      <span className="font-medium text-amber-700 dark:text-amber-400 text-xs">
                        {HISTORY_ACTION_LABELS[item.action]}
                      </span>
                      <span className="text-xs font-mono text-zinc-500 dark:text-zinc-500 tabular-nums">
                        v{item.version}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {item.summary}
                      {item.project && (
                        <>
                          <span aria-hidden="true" className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                          <span>{item.project}</span>
                        </>
                      )}
                      <span aria-hidden="true" className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>
                      <span>{ENVIRONMENT_LABELS[item.environment]}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-zinc-500 dark:text-zinc-500 tabular-nums whitespace-nowrap">
                      {formatExactDate(item.createdAt)}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={async () => {
                        setBusyId(item.id);
                        try {
                          await onDeleteRecord(item);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      title="Remove this history entry"
                      aria-label={`Remove history entry for ${item.tokenName}`}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {snapshot && (
                  <div className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <code className="text-xs font-mono text-zinc-700 dark:text-zinc-300 break-all min-w-0">
                      {revealed ? snapshot : maskToken(snapshot)}
                    </code>
                    <div className="flex items-center gap-3.5 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                      >
                        {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {revealed ? 'Hide' : 'Reveal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopy(snapshot, 'Historical token copied')}
                        className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline font-medium"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </button>
                      {canRollback && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={async () => {
                            setBusyId(item.id);
                            try {
                              await onRestoreVersion(
                                linkedToken,
                                item.previousValue,
                                Math.max(1, item.version - 1)
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
