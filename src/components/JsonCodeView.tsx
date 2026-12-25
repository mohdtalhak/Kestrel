import React from 'react';

function renderValue(val: unknown): React.ReactNode {
  if (val === null) return <span className="text-zinc-500 italic">null</span>;
  if (typeof val === 'boolean') {
    return <span className="text-amber-600 dark:text-amber-400">{String(val)}</span>;
  }
  if (typeof val === 'number') {
    return <span className="text-sky-700 dark:text-sky-400 tabular-nums">{String(val)}</span>;
  }
  if (typeof val === 'string') {
    return <span className="text-emerald-700 dark:text-emerald-400">"{val}"</span>;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return <span className="text-zinc-500">[]</span>;
    return (
      <span>
        <span className="text-zinc-500">[</span>
        {val.map((item, i) => (
          <span key={i}>
            {renderValue(item)}
            {i < val.length - 1 && <span className="text-zinc-500">, </span>}
          </span>
        ))}
        <span className="text-zinc-500">]</span>
      </span>
    );
  }
  return <span className="text-zinc-700 dark:text-zinc-300">{JSON.stringify(val)}</span>;
}

export function JsonCodeView({ data, className = '' }: { data: Record<string, unknown>; className?: string }) {
  const entries = Object.entries(data);

  return (
    <div
      className={`rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] px-4 py-3.5 font-mono text-xs leading-relaxed overflow-x-auto ${className}`}
    >
      <div className="text-zinc-400 dark:text-zinc-600">{'{'}</div>
      {entries.map(([key, value], idx) => (
        <div key={key} className="pl-4 flex flex-wrap gap-x-1.5">
          <span className="text-zinc-800 dark:text-zinc-200 font-medium shrink-0">"{key}"</span>
          <span className="text-zinc-400 dark:text-zinc-600 shrink-0">:</span>
          <span className="break-all">
            {renderValue(value)}
            {idx < entries.length - 1 && <span className="text-zinc-400 dark:text-zinc-600">,</span>}
          </span>
        </div>
      ))}
      <div className="text-zinc-400 dark:text-zinc-600">{'}'}</div>
    </div>
  );
}
