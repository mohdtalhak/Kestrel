import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Copy, RefreshCw, Save, X } from 'lucide-react';
import { TokenEntry } from '../types/token';
import {
  extractTemplatePlaceholders,
  extractTokensFromResponse,
  isSecretPlaceholder,
  substituteTemplate,
} from '../lib/loginRefresh';
import { decodeJwt, formatExactDate, maskToken } from '../lib/jwt';

interface RefreshTokenModalProps {
  open: boolean;
  token: TokenEntry | null;
  onClose: () => void;
  onSaveNewValue: (token: TokenEntry, newValue: string, sourceNote?: string) => Promise<void>;
  onCopy: (text: string, label: string) => void;
}

export function RefreshTokenModal({
  open,
  token,
  onClose,
  onSaveNewValue,
  onCopy,
}: RefreshTokenModalProps) {
  const [vars, setVars] = useState<Record<string, string>>({});
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedAccess, setExtractedAccess] = useState<string | null>(null);
  const [extractedAccessPath, setExtractedAccessPath] = useState<string | null>(null);
  const [extractedRefresh, setExtractedRefresh] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Array<{ path: string; preview: string; value: string }>>([]);
  const [copiedRefresh, setCopiedRefresh] = useState(false);

  const placeholders = useMemo(
    () => (token ? extractTemplatePlaceholders(token.loginBodyTemplate, token.loginHeadersTemplate) : []),
    [token]
  );

  useEffect(() => {
    if (!open || !token) return;
    setError(null);
    setExtractedAccess(null);
    setExtractedAccessPath(null);
    setExtractedRefresh(null);
    setCandidates([]);
    setCopiedRefresh(false);
    const init: Record<string, string> = {};
    for (const p of placeholders) {
      // Pre-fill email/username hint if token has accountLabel
      if (/email|user/i.test(p) && token.accountLabel) {
        init[p] = token.accountLabel;
      } else {
        init[p] = '';
      }
    }
    setVars(init);
  }, [open, token, placeholders]);

  const decodedPreview = useMemo(
    () => (extractedAccess ? decodeJwt(extractedAccess) : null),
    [extractedAccess]
  );

  const handleFetch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!token || !token.loginUrl?.trim()) return;

    setFetching(true);
    setError(null);
    setExtractedAccess(null);
    setExtractedRefresh(null);
    setCandidates([]);

    try {
      const method = token.loginMethod || 'POST';
      const headers: Record<string, string> = {};

      if (method !== 'GET') {
        headers['Content-Type'] = 'application/json';
      }

      if (token.loginHeadersTemplate?.trim()) {
        const renderedHeaders = substituteTemplate(token.loginHeadersTemplate, vars);
        try {
          const parsedHeaders = JSON.parse(renderedHeaders) as Record<string, unknown>;
          for (const [k, v] of Object.entries(parsedHeaders)) {
            if (v !== undefined && v !== null) headers[k] = String(v);
          }
        } catch {
          setError('Headers template is not valid JSON.');
          setFetching(false);
          return;
        }
      }

      let body: string | undefined;
      if (method !== 'GET' && token.loginBodyTemplate?.trim()) {
        body = substituteTemplate(token.loginBodyTemplate, vars);
      }

      const res = await fetch(token.loginUrl.trim(), {
        method,
        headers,
        body,
      });

      const rawText = await res.text();
      if (!res.ok) {
        const preview = rawText.slice(0, 220);
        setError(`Endpoint returned HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}${preview ? `: ${preview}` : ''}`);
        setFetching(false);
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        // Fallback: if response is plain raw text token (e.g., JWT string directly)
        const trimmed = rawText.trim();
        if (trimmed.length >= 16) {
          setExtractedAccess(trimmed);
          setExtractedAccessPath('raw response body');
          setFetching(false);
          return;
        }
        setError('Login response was not valid JSON or a token string.');
        setFetching(false);
        return;
      }

      const result = extractTokensFromResponse(
        parsedJson,
        token.loginTokenPath,
        token.loginRefreshPath
      );

      setExtractedRefresh(result.refreshToken);
      setCandidates(result.stringCandidates);

      if (result.accessToken) {
        setExtractedAccess(result.accessToken);
        setExtractedAccessPath(result.accessPathUsed);
      } else {
        setError(
          result.stringCandidates.length > 0
            ? 'Could not auto-detect the access token key. Pick the right field below.'
            : 'Response JSON did not contain any string token values.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('networkerror')) {
        setError(
          'Browser could not reach this endpoint (likely CORS blocked, server stopped, or self-signed SSL). Make sure your Spring Boot API allows CORS from this origin or test with localhost.'
        );
      } else {
        setError(`Request failed: ${msg}`);
      }
    } finally {
      setFetching(false);
    }
  };

  const handleCommit = async () => {
    if (!token || !extractedAccess) return;
    setSaving(true);
    try {
      const note = extractedAccessPath ? `Extracted from "${extractedAccessPath}".` : undefined;
      await onSaveNewValue(token, extractedAccess, note);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save refreshed token.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && token && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={fetching || saving ? undefined : onClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-[3px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Refresh token via login template"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl surface-raised overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-[#1E1E22] flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="truncate">Refresh "{token.name}"</span>
                </h2>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                  {token.loginMethod || 'POST'} {token.loginUrl}
                </p>
              </div>
              <button
                type="button"
                disabled={fetching || saving}
                onClick={onClose}
                aria-label="Close refresh dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {error && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Prompt placeholders */}
              <form id="refresh-login-form" onSubmit={handleFetch} className="space-y-4">
                {placeholders.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Values below are used only for this request in your browser and are never saved to Firestore.
                    </p>
                    {placeholders.map((name) => {
                      const secret = isSecretPlaceholder(name);
                      return (
                        <div key={name}>
                          <label
                            htmlFor={`tpl-var-${name}`}
                            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5 font-mono"
                          >
                            {`{{${name}}}`}
                          </label>
                          <input
                            id={`tpl-var-${name}`}
                            type={secret ? 'password' : 'text'}
                            autoComplete="off"
                            required
                            value={vars[name] ?? ''}
                            onChange={(e) =>
                              setVars((prev) => ({ ...prev, [name]: e.target.value }))
                            }
                            placeholder={`Enter ${name}…`}
                            className="w-full rounded-lg border border-zinc-300 dark:border-[#27272C] bg-white dark:bg-[#141417] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 dark:focus:border-amber-400"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Ready to call your saved login endpoint directly from your browser and save the extracted token as <span className="font-mono font-semibold text-zinc-900 dark:text-white">v{token.version + 1}</span>.
                  </p>
                )}
              </form>

              {/* Extracted Token Preview */}
              {extractedAccess && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                      New token extracted
                      {extractedAccessPath && (
                        <span className="font-mono font-normal opacity-80"> · {extractedAccessPath}</span>
                      )}
                    </span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                      v{token.version} → v{token.version + 1}
                    </span>
                  </div>
                  <code className="block text-xs font-mono text-zinc-800 dark:text-zinc-200 bg-white/80 dark:bg-[#09090B] border border-emerald-200/80 dark:border-emerald-500/20 rounded-lg px-3 py-2 break-all">
                    {maskToken(extractedAccess)}
                  </code>
                  {decodedPreview?.expiresAt && (
                    <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 font-mono tabular-nums">
                      New expiry: {formatExactDate(decodedPreview.expiresAt)}
                    </p>
                  )}
                </div>
              )}

              {/* Optional Extracted Refresh Token */}
              {extractedRefresh && (
                <div className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Refresh token detected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onCopy(extractedRefresh, 'Extracted refresh token copied');
                        setCopiedRefresh(true);
                        window.setTimeout(() => setCopiedRefresh(false), 1600);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      {copiedRefresh ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedRefresh ? 'Copied' : 'Copy refresh'}
                    </button>
                  </div>
                  <code className="block text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                    {maskToken(extractedRefresh)}
                  </code>
                </div>
              )}

              {/* Candidate Picker Fallback */}
              {candidates.length > 0 && !extractedAccess && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Choose the response field to save:
                  </p>
                  <div className="divide-y divide-zinc-200 dark:divide-[#1E1E22] border border-zinc-200 dark:border-[#222226] rounded-xl overflow-hidden">
                    {candidates.map((cand) => (
                      <button
                        key={cand.path}
                        type="button"
                        onClick={() => {
                          setExtractedAccess(cand.value);
                          setExtractedAccessPath(cand.path);
                          setError(null);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-[#17171B] transition-colors flex items-center justify-between gap-3"
                      >
                        <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400 truncate">
                          {cand.path}
                        </span>
                        <code className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                          {cand.preview}
                        </code>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-zinc-200 dark:border-[#1E1E22] bg-zinc-50/80 dark:bg-[#09090B]/90 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={fetching || saving}
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>

              {!extractedAccess ? (
                <button
                  type="submit"
                  form="refresh-login-form"
                  disabled={fetching}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${fetching ? 'animate-spin' : ''}`} />
                  {fetching ? 'Calling API…' : 'Fetch new token'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCommit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving…' : `Save as v${token.version + 1}`}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
