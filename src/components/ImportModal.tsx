import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, FileText, Trash2, Upload, X } from 'lucide-react';
import { ENVIRONMENT_LABELS, TokenEntry, TokenEnvironment } from '../types/token';
import { maskToken, ParsedNoteCandidate, parseNotepadText } from '../lib/jwt';
import { findDuplicateToken, normalizeTokenForCompare } from '../lib/loginRefresh';
import { StatusText } from './StatusText';

interface ImportModalProps {
  open: boolean;
  existingTokens?: TokenEntry[];
  onClose: () => void;
  onImport: (items: ParsedNoteCandidate[]) => Promise<void>;
}

export function ImportModal({ open, existingTokens = [], onClose, onImport }: ImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [candidates, setCandidates] = useState<ParsedNoteCandidate[]>([]);
  const [step, setStep] = useState<'paste' | 'review'>('paste');
  const [importing, setImporting] = useState(false);

  const resetAndClose = () => {
    if (importing) return;
    setRawText('');
    setCandidates([]);
    setStep('paste');
    onClose();
  };

  const handleParse = () => {
    const parsed = parseNotepadText(rawText);
    setCandidates(parsed);
    setStep('review');
  };

  const updateCandidate = (id: string, patch: Partial<ParsedNoteCandidate>) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
  };

  const handleConfirmImport = async () => {
    if (candidates.length === 0) return;
    setImporting(true);
    try {
      await onImport(candidates);
      setRawText('');
      setCandidates([]);
      setStep('paste');
      onClose();
    } finally {
      setImporting(false);
    }
  };

  const duplicateWarnings = useMemo(() => {
    const map = new Map<string, string>();
    const seenInBatch = new Map<string, string>();
    for (const item of candidates) {
      const existing = findDuplicateToken(item.value, existingTokens);
      if (existing) {
        map.set(
          item.id,
          existing.isDeleted
            ? `Already in Trash as "${existing.name}"`
            : `Already saved as "${existing.name}"`
        );
        continue;
      }
      const norm = normalizeTokenForCompare(item.value);
      if (norm.length >= 4) {
        const firstName = seenInBatch.get(norm);
        if (firstName) {
          map.set(item.id, `Duplicate in paste list (same as "${firstName}")`);
        } else {
          seenInBatch.set(norm, item.name || 'earlier entry');
        }
      }
    }
    return map;
  }, [candidates, existingTokens]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={resetAndClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Import from Notepad"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl surface-raised overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-[#1E1E22] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  Import from Notepad
                </h2>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close import dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {step === 'paste' ? (
                <div className="space-y-4">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Paste lines directly from your notes (for example <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">Spring Boot Admin: eyJ...</code> or a label line followed by a token). Nothing saves until you review the parsed entries.
                  </p>
                  <textarea
                    rows={10}
                    spellCheck={false}
                    placeholder={'Local Admin JWT: <paste-token>\nPostman Staging Key = <paste-key>\n\nDBeaver Dev\n<paste-credential>'}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-[#27272C] bg-zinc-50 dark:bg-[#09090B] p-4 text-xs font-mono leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>
              ) : candidates.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    No token entries were detected in that snippet.
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Try formatting each item as <code className="font-mono">Name: token</code> on its own line.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep('paste')}
                    className="mt-2 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    Back to editor
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Found <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">{candidates.length}</span> entries. Edit names or environments before saving.
                  </p>
                  <div className="divide-y divide-zinc-200 dark:divide-[#1E1E22] border border-zinc-200 dark:border-[#222226] rounded-xl overflow-hidden">
                    {candidates.map((item) => {
                      const dupWarning = duplicateWarnings.get(item.id);
                      return (
                        <div key={item.id} className="p-3.5 bg-white dark:bg-[#111113] space-y-2.5">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) => updateCandidate(item.id, { name: e.target.value })}
                              className="flex-1 min-w-0 rounded-lg border border-zinc-300 dark:border-[#27272C] bg-transparent px-2.5 py-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                            />
                            <select
                              value={item.environment}
                              onChange={(e) =>
                                updateCandidate(item.id, { environment: e.target.value as TokenEnvironment })
                              }
                              className="rounded-lg border border-zinc-300 dark:border-[#27272C] bg-white dark:bg-[#141417] px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-300"
                            >
                              {(Object.keys(ENVIRONMENT_LABELS) as TokenEnvironment[]).map((env) => (
                                <option key={env} value={env}>
                                  {ENVIRONMENT_LABELS[env]}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => removeCandidate(item.id)}
                              aria-label={`Remove ${item.name}`}
                              className="p-1.5 rounded text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                            <code className="font-mono">{maskToken(item.value)}</code>
                            <div className="flex items-center gap-2">
                              <span>{item.project}</span>
                              <span aria-hidden="true">·</span>
                              <StatusText expiresAt={item.expiresAt} compact />
                            </div>
                          </div>
                          {dupWarning && (
                            <p className="inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                              <span>{dupWarning}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-zinc-200 dark:border-[#1E1E22] flex items-center justify-between gap-3 bg-zinc-50/80 dark:bg-[#09090B]/90">
              {step === 'review' ? (
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => setStep('paste')}
                  className="text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                >
                  Edit text
                </button>
              ) : (
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  Values are parsed locally in your browser.
                </span>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={importing}
                  onClick={resetAndClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                {step === 'paste' ? (
                  <button
                    type="button"
                    disabled={!rawText.trim()}
                    onClick={handleParse}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 disabled:opacity-50"
                  >
                    Preview entries
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={candidates.length === 0 || importing}
                    onClick={handleConfirmImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    {importing ? 'Importing…' : `Import ${candidates.length}`}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
