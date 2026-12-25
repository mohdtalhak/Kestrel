import { AlertTriangle, CheckCircle2, Clock, Infinity as InfinityIcon } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { formatRelativeExpiry, getTokenStatus, timestampToDate } from '../lib/jwt';

interface StatusTextProps {
  expiresAt: Timestamp | Date | null | undefined;
  issuedAt?: Timestamp | Date | null | undefined;
  nowMs?: number;
  compact?: boolean;
  showBar?: boolean;
}

export function StatusText({
  expiresAt,
  issuedAt,
  nowMs = Date.now(),
  compact = false,
  showBar = false,
}: StatusTextProps) {
  const status = getTokenStatus(expiresAt, nowMs);
  const relative = formatRelativeExpiry(expiresAt, nowMs);

  // Compute lifetime remaining percentage when we have issuedAt + expiresAt, or a 7d fallback window
  const progress = (() => {
    const exp = timestampToDate(expiresAt);
    if (!exp) return 100;
    const expMs = exp.getTime();
    if (expMs <= nowMs) return 0;
    const iss = timestampToDate(issuedAt);
    const startMs = iss && iss.getTime() < expMs ? iss.getTime() : expMs - 24 * 60 * 60 * 1000;
    const total = Math.max(1, expMs - startMs);
    return Math.min(100, Math.max(4, Math.round(((expMs - nowMs) / total) * 100)));
  })();

  const labelEl =
    status === 'active' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Active</span>
        {!compact && (
          <>
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className="font-mono text-zinc-600 dark:text-zinc-400 font-normal">{relative}</span>
          </>
        )}
      </span>
    ) : status === 'expiring' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Expiring</span>
        {!compact && (
          <>
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className="font-mono text-amber-700/90 dark:text-amber-300/90 font-normal">{relative}</span>
          </>
        )}
      </span>
    ) : status === 'expired' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Expired</span>
        {!compact && (
          <>
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className="font-mono text-rose-600/80 dark:text-rose-300/75 font-normal">{relative}</span>
          </>
        )}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
        <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
        <span>No expiry</span>
      </span>
    );

  if (!showBar || status === 'no_expiry') return labelEl;

  const barColor =
    status === 'active'
      ? 'bg-emerald-500'
      : status === 'expiring'
        ? 'bg-amber-400'
        : 'bg-rose-500/80';

  return (
    <div className="flex flex-col gap-1.5 min-w-[128px]">
      {labelEl}
      <div className="h-1 w-full max-w-[140px] rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${status === 'expired' ? 100 : progress}%`, opacity: status === 'expired' ? 0.35 : 1 }}
        />
      </div>
    </div>
  );
}
