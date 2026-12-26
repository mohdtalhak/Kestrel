import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Pin, PinOff, RefreshCw } from 'lucide-react';
import { ENVIRONMENT_LABELS, TokenEntry } from '../types/token';
import { formatBearerValue, formatRelativeExpiry, getTokenStatus } from '../lib/jwt';

interface ActiveSessionStripProps {
  tokens: TokenEntry[];
  nowMs: number;
  copiedId: string | null;
  onCopy: (text: string, label: string, visualKey: string) => void;
  onOpen: (token: TokenEntry) => void;
  onUnpin: (token: TokenEntry) => void;
  onRefresh: (token: TokenEntry) => void;
}

export function ActiveSessionStrip({
  tokens,
  nowMs,
  copiedId,
  onCopy,
  onOpen,
  onUnpin,
  onRefresh,
}: ActiveSessionStripProps) {
  if (tokens.length === 0) return null;

  return (
    <section aria-label="Pinned active sessions" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
          <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Active sessions</span>
          <span className="font-mono text-zinc-400 dark:text-zinc-600 tabular-nums">
            {tokens.length}
          </span>
        </div>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-500 hidden sm:inline">
          Click Bearer to copy instantly
        </span>
      </div>

      <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
        <AnimatePresence initial={false}>
          {tokens.map((token) => {
            const status = getTokenStatus(token.expiresAt, nowMs);
            const rel = formatRelativeExpiry(token.expiresAt, nowMs);
            const bearerKey = `pin_bearer_${token.id}`;
            const rawKey = `pin_raw_${token.id}`;
            const hasLoginTemplate = Boolean(token.loginUrl?.trim());
            const isBearer =
              token.authType === 'bearer_jwt' ||
              token.headerName.toLowerCase() === 'authorization';

            const statusColor =
              status === 'active'
                ? 'text-emerald-700 dark:text-emerald-400'
                : status === 'expiring'
                  ? 'text-amber-700 dark:text-amber-400'
                  : status === 'expired'
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-zinc-500 dark:text-zinc-400';

            return (
              <motion.div
                key={token.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="surface-card rounded-xl px-4 py-3 min-w-[240px] max-w-[290px] flex-1 flex flex-col justify-between gap-2.5 shrink-0 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(token)}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white truncate group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                      {token.name}
                    </p>
                    <p className={`text-[11px] font-mono tabular-nums mt-0.5 truncate ${statusColor}`}>
                      {ENVIRONMENT_LABELS[token.environment]} · {rel}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUnpin(token)}
                    aria-label={`Unpin ${token.name}`}
                    title="Unpin from Active Sessions"
                    className="p-1 -mr-1 -mt-0.5 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onCopy(
                        isBearer ? formatBearerValue(token.value) : token.value,
                        isBearer
                          ? `Copied Bearer for "${token.name}"`
                          : `Copied "${token.name}"`,
                        bearerKey
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors whitespace-nowrap"
                  >
                    {copiedId === bearerKey ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === bearerKey ? 'Copied' : isBearer ? 'Bearer' : 'Copy'}
                  </button>

                  {isBearer && (
                    <button
                      type="button"
                      onClick={() => onCopy(token.value, `Copied raw token for "${token.name}"`, rawKey)}
                      title="Copy raw token"
                      aria-label={`Copy raw value for ${token.name}`}
                      className="px-2 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-[#27272C] bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                    >
                      {copiedId === rawKey ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        'Raw'
                      )}
                    </button>
                  )}

                  {hasLoginTemplate && (
                    <button
                      type="button"
                      onClick={() => onRefresh(token)}
                      title="Refresh via login template"
                      aria-label={`Refresh ${token.name}`}
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-[#27272C] bg-white dark:bg-[#141417] text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
