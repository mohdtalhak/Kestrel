import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, Trash2 } from 'lucide-react';
import { AUTH_TYPE_LABELS, ENVIRONMENT_LABELS, TokenEntry } from '../types/token';
import { formatExactDate, maskToken } from '../lib/jwt';
import { StatusText } from './StatusText';
import { ConfirmDialog } from './ConfirmDialog';

interface TrashViewProps {
  tokens: TokenEntry[];
  loading: boolean;
  nowMs: number;
  onRestore: (token: TokenEntry) => Promise<void>;
  onDeleteForever: (token: TokenEntry) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
}

export function TrashView({
  tokens,
  loading,
  nowMs,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}: TrashViewProps) {
  const [confirmTarget, setConfirmTarget] = useState<TokenEntry | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="surface-card rounded-2xl divide-y divide-zinc-200 dark:divide-[#1E1E22] overflow-hidden">
        {[1, 2, 3].map((i) => (
          <div key={i} className="p-5 flex items-center justify-between animate-pulse">
            <div className="space-y-2">
              <div className="h-4 w-44 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-3 w-64 rounded bg-zinc-100 dark:bg-zinc-800/60" />
            </div>
            <div className="h-8 w-24 rounded-lg bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Deleted tokens stay here until you restore them or remove them permanently.
        </p>
        {tokens.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmEmpty(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Empty Trash ({tokens.length})
          </button>
        )}
      </div>

      {tokens.length === 0 ? (
        <div className="surface-card rounded-2xl py-16 px-6 text-center space-y-2">
          <Trash2 className="w-7 h-7 mx-auto text-zinc-400 dark:text-zinc-600" />
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">Trash is empty</h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            Whenever you delete a token from Kestrel, it lands here first so you can easily restore it if removed by mistake.
          </p>
        </div>
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-zinc-100 dark:divide-[#1D1D21] overflow-hidden">
          <AnimatePresence initial={false}>
            {tokens.map((token) => (
              <motion.div
                key={token.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-50/70 dark:hover:bg-[#161619] transition-colors"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-zinc-950 dark:text-white truncate">
                      {token.name}
                    </span>
                    <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500">v{token.version}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{token.project || 'Uncategorized'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ENVIRONMENT_LABELS[token.environment]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{AUTH_TYPE_LABELS[token.authType]}</span>
                    <span aria-hidden="true">·</span>
                    <StatusText expiresAt={token.expiresAt} nowMs={nowMs} compact />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-500 pt-0.5">
                    <code className="font-mono bg-zinc-100 dark:bg-[#09090B] border border-zinc-200 dark:border-[#222226] px-2 py-0.5 rounded">
                      {maskToken(token.value)}
                    </code>
                    <span className="tabular-nums">Deleted {formatExactDate(token.deletedAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === token.id}
                    onClick={async () => {
                      setBusyId(token.id);
                      try {
                        await onRestore(token);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    disabled={busyId === token.id}
                    onClick={() => setConfirmTarget(token)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete forever
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Delete token permanently?"
        description={
          confirmTarget
            ? `"${confirmTarget.name}" will be permanently removed from Trash and cannot be recovered.`
            : ''
        }
        confirmLabel="Delete forever"
        busy={confirmTarget ? busyId === confirmTarget.id : false}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          if (!confirmTarget) return;
          setBusyId(confirmTarget.id);
          try {
            await onDeleteForever(confirmTarget);
            setConfirmTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
      />

      <ConfirmDialog
        open={confirmEmpty}
        title={`Empty Trash (${tokens.length} ${tokens.length === 1 ? 'token' : 'tokens'})?`}
        description="All tokens currently in Trash will be permanently deleted. This cannot be undone."
        confirmLabel="Empty Trash"
        busy={busyId === '__empty__'}
        onClose={() => setConfirmEmpty(false)}
        onConfirm={async () => {
          setBusyId('__empty__');
          try {
            await onEmptyTrash();
            setConfirmEmpty(false);
          } finally {
            setBusyId(null);
          }
        }}
      />
    </div>
  );
}
