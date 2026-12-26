import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  History,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Save,
  Star,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AUTH_TYPE_LABELS,
  ENVIRONMENT_LABELS,
  HISTORY_ACTION_LABELS,
  LoginMethod,
  PROJECT_SUGGESTIONS,
  TokenAuthType,
  TokenEntry,
  TokenEnvironment,
  TokenFormInput,
  TokenHistory,
} from '../types/token';
import {
  decodeJwt,
  formatBearerValue,
  formatExactDate,
  maskToken,
  toDateTimeLocalValue,
} from '../lib/jwt';
import { findDuplicateToken, hasPlaintextPasswordWarning } from '../lib/loginRefresh';
import { LIMITS, validateTokenInput } from '../lib/validation';
import { StatusText } from './StatusText';
import { JsonCodeView } from './JsonCodeView';

interface TokenDrawerProps {
  open: boolean;
  mode: 'create' | 'edit';
  token: TokenEntry | null;
  allTokens: TokenEntry[];
  historyItems: TokenHistory[];
  existingProjects: string[];
  nowMs: number;
  onClose: () => void;
  onSave: (input: TokenFormInput, existingToken: TokenEntry | null) => Promise<void>;
  onTrash: (token: TokenEntry) => Promise<void>;
  onRestoreVersion: (token: TokenEntry, value: string, fromVersion: number) => Promise<void>;
  onSwitchToken: (token: TokenEntry) => void;
  onRestoreTrashed: (token: TokenEntry) => Promise<void>;
  onOpenRefresh?: (token: TokenEntry) => void;
  onCopy: (text: string, label: string) => void;
}

type DrawerTab = 'details' | 'login' | 'jwt' | 'history';

function emptyForm(): TokenFormInput {
  return {
    name: '',
    project: 'Spring Boot',
    environment: 'local',
    authType: 'bearer_jwt',
    headerName: 'Authorization',
    value: '',
    endpoint: '',
    accountLabel: '',
    roles: '',
    notes: '',
    tags: [],
    isFavorite: false,
    isPinned: false,
    expiresAtISO: '',
    issuedAtISO: '',
    jwtSubject: '',
    jwtIssuer: '',
    loginUrl: '',
    loginMethod: 'POST',
    loginBodyTemplate: '',
    loginHeadersTemplate: '',
    loginTokenPath: '',
    loginRefreshPath: '',
  };
}

function tokenToForm(t: TokenEntry): TokenFormInput {
  return {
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
    isFavorite: t.isFavorite,
    isPinned: Boolean(t.isPinned),
    expiresAtISO: toDateTimeLocalValue(t.expiresAt?.toDate() ?? null),
    issuedAtISO: toDateTimeLocalValue(t.issuedAt?.toDate() ?? null),
    jwtSubject: t.jwtSubject,
    jwtIssuer: t.jwtIssuer,
    loginUrl: t.loginUrl ?? '',
    loginMethod: t.loginMethod ?? 'POST',
    loginBodyTemplate: t.loginBodyTemplate ?? '',
    loginHeadersTemplate: t.loginHeadersTemplate ?? '',
    loginTokenPath: t.loginTokenPath ?? '',
    loginRefreshPath: t.loginRefreshPath ?? '',
  };
}

const inputCls =
  'w-full rounded-lg border border-zinc-300 dark:border-[#27272C] bg-white dark:bg-[#141417] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 dark:focus:border-amber-400 transition-colors';

export function TokenDrawer({
  open,
  mode,
  token,
  allTokens,
  historyItems,
  existingProjects,
  nowMs,
  onClose,
  onSave,
  onTrash,
  onRestoreVersion,
  onSwitchToken,
  onRestoreTrashed,
  onOpenRefresh,
  onCopy,
}: TokenDrawerProps) {
  const [form, setForm] = useState<TokenFormInput>(emptyForm);
  const [tagsText, setTagsText] = useState('');
  const [showValue, setShowValue] = useState(true);
  const [activeTab, setActiveTab] = useState<DrawerTab>('details');
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoringDuplicate, setRestoringDuplicate] = useState(false);
  const [revealedHistoryIds, setRevealedHistoryIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setActiveTab('details');
    setRevealedHistoryIds({});
    if (mode === 'edit' && token) {
      setForm(tokenToForm(token));
      setTagsText(token.tags.join(', '));
      setShowValue(false);
    } else {
      setForm(emptyForm());
      setTagsText('');
      setShowValue(true);
    }
  }, [open, mode, token]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const decoded = useMemo(() => decodeJwt(form.value), [form.value]);
  const hasWhitespaceEdge = form.value.length > 0 && form.value !== form.value.trim();
  const duplicateMatch = useMemo(
    () => findDuplicateToken(form.value, allTokens, mode === 'edit' ? token?.id : null),
    [form.value, allTokens, mode, token?.id]
  );
  const plaintextPasswordDetected = useMemo(
    () => hasPlaintextPasswordWarning(form.loginBodyTemplate),
    [form.loginBodyTemplate]
  );
  const loginTemplateDirty = useMemo(() => {
    if (mode !== 'edit' || !token) return true;
    return (
      form.loginUrl.trim() !== (token.loginUrl ?? '').trim() ||
      form.loginMethod !== (token.loginMethod ?? 'POST') ||
      form.loginBodyTemplate !== (token.loginBodyTemplate ?? '') ||
      form.loginHeadersTemplate !== (token.loginHeadersTemplate ?? '') ||
      form.loginTokenPath.trim() !== (token.loginTokenPath ?? '').trim() ||
      form.loginRefreshPath.trim() !== (token.loginRefreshPath ?? '').trim()
    );
  }, [
    mode,
    token,
    form.loginUrl,
    form.loginMethod,
    form.loginBodyTemplate,
    form.loginHeadersTemplate,
    form.loginTokenPath,
    form.loginRefreshPath,
  ]);

  const tokenHistory = useMemo(() => {
    if (!token) return [];
    return historyItems.filter((h) => h.tokenId === token.id);
  }, [historyItems, token]);

  const projectOptions = useMemo(() => {
    const merged = new Set([...PROJECT_SUGGESTIONS, ...existingProjects.filter(Boolean)]);
    return Array.from(merged);
  }, [existingProjects]);

  const triggerLocalCopy = (text: string, label: string, key: string) => {
    onCopy(text, label);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const applyJwtClaims = (rawValue: string, forceOverwrite = false) => {
    const claims = decodeJwt(rawValue);
    if (!claims) return;
    setForm((prev) => ({
      ...prev,
      authType: prev.authType === 'custom' || forceOverwrite ? 'bearer_jwt' : prev.authType,
      headerName: prev.headerName || 'Authorization',
      expiresAtISO:
        forceOverwrite || !prev.expiresAtISO
          ? toDateTimeLocalValue(claims.expiresAt)
          : prev.expiresAtISO,
      issuedAtISO:
        forceOverwrite || !prev.issuedAtISO
          ? toDateTimeLocalValue(claims.issuedAt)
          : prev.issuedAtISO,
      jwtSubject: forceOverwrite || !prev.jwtSubject ? claims.subject : prev.jwtSubject,
      jwtIssuer: forceOverwrite || !prev.jwtIssuer ? claims.issuer : prev.jwtIssuer,
      roles: forceOverwrite || !prev.roles ? claims.roles : prev.roles,
      accountLabel: forceOverwrite || !prev.accountLabel ? claims.accountLabel : prev.accountLabel,
    }));
  };

  const handleValueChange = (nextValue: string) => {
    setForm((prev) => {
      const next = { ...prev, value: nextValue };
      const claims = decodeJwt(nextValue);
      if (claims) {
        if (claims.expiresAt && (!prev.expiresAtISO || nextValue !== token?.value)) {
          next.expiresAtISO = toDateTimeLocalValue(claims.expiresAt);
        }
        if (claims.issuedAt) {
          next.issuedAtISO = toDateTimeLocalValue(claims.issuedAt);
        }
        if (claims.subject) next.jwtSubject = claims.subject;
        if (claims.issuer) next.jwtIssuer = claims.issuer;
        if (!prev.roles && claims.roles) next.roles = claims.roles;
        if (!prev.accountLabel && claims.accountLabel) next.accountLabel = claims.accountLabel;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const check = validateTokenInput(form.name, form.value, parsedTags);
    if (!check.valid) {
      setError(check.error || 'Please check the form fields.');
      setActiveTab('details');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({ ...form, tags: parsedTags }, mode === 'edit' ? token : null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save token.');
    } finally {
      setSaving(false);
    }
  };

  const curlSnippet = useMemo(() => {
    const url = form.endpoint.trim() || 'http://localhost:8080/api/endpoint';
    const header = form.headerName.trim() || 'Authorization';
    const val =
      form.authType === 'bearer_jwt' || header.toLowerCase() === 'authorization'
        ? formatBearerValue(form.value)
        : form.value.trim();
    return `curl -X GET "${url}" \\\n  -H "${header}: ${val}"`;
  }, [form.endpoint, form.headerName, form.authType, form.value]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={saving ? undefined : onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[3px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={mode === 'edit' ? 'Edit token' : 'Add new token'}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-xl h-full bg-white dark:bg-[#0E0E11] border-l border-zinc-200 dark:border-[#222226] flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-[#1E1E22] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white truncate">
                    {mode === 'edit' ? token?.name || 'Token details' : 'New token'}
                  </h2>
                  {mode === 'edit' && token && (
                    <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                      v{token.version}
                    </span>
                  )}
                </div>
                {mode === 'edit' && token && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    <StatusText expiresAt={token.expiresAt} issuedAt={token.issuedAt} nowMs={nowMs} />
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">Updated {formatExactDate(token.updatedAt)}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {mode === 'edit' && token?.loginUrl?.trim() && onOpenRefresh && (
                  <button
                    type="button"
                    onClick={() => onOpenRefresh(token)}
                    title="Refresh token via login template"
                    aria-label="Refresh token via login template"
                    className="p-2 rounded-lg border border-amber-300/70 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-500/20 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, isPinned: !prev.isPinned }))}
                  title={form.isPinned ? 'Unpin from Active Sessions' : 'Pin to Active Sessions'}
                  aria-label={form.isPinned ? 'Unpin from Active Sessions' : 'Pin to Active Sessions'}
                  className={`p-2 rounded-lg border transition-colors ${
                    form.isPinned
                      ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'border-zinc-200 dark:border-[#27272C] text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {form.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, isFavorite: !prev.isFavorite }))}
                  aria-label={form.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  className={`p-2 rounded-lg border transition-colors ${
                    form.isFavorite
                      ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'border-zinc-200 dark:border-[#27272C] text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Star className={`w-4 h-4 ${form.isFavorite ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  aria-label="Close panel"
                  className="p-2 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 pb-0 border-b border-zinc-200 dark:border-[#1E1E22] flex items-center gap-5 overflow-x-auto shrink-0">
              {([
                { id: 'details', label: 'Details' },
                { id: 'login', label: 'Login template' },
                { id: 'jwt', label: decoded ? 'JWT Inspector' : 'cURL' },
                ...(mode === 'edit' ? [{ id: 'history', label: `History (${tokenHistory.length})` }] : []),
              ] as const).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as DrawerTab)}
                    className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'text-zinc-950 dark:text-white'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <motion.span
                        layoutId="drawer-tab-underline"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-zinc-950 dark:bg-amber-400 rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <form id="token-drawer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5">
              <AnimatePresence mode="wait">
                {activeTab === 'details' && (
                  <motion.div
                    key="details"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-5"
                  >
                    {error && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
                        {error}
                      </div>
                    )}

                    <div>
                      <label htmlFor="tok-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Token name *
                      </label>
                      <input
                        id="tok-name"
                        type="text"
                        required
                        maxLength={LIMITS.nameMax}
                        placeholder="e.g. Spring Boot Admin Login"
                        value={form.name}
                        onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                        className={inputCls}
                      />
                    </div>

                    {/* Exact Value */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="tok-value" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Token / secret value *
                        </label>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowValue((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
                          >
                            {showValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {showValue ? 'Hide' : 'Reveal'}
                          </button>
                          {form.value && (
                            <button
                              type="button"
                              onClick={() => triggerLocalCopy(form.value, 'Raw token copied', 'raw')}
                              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              {copiedKey === 'raw' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedKey === 'raw' ? 'Copied' : 'Copy'}
                            </button>
                          )}
                        </div>
                      </div>

                      {showValue ? (
                        <textarea
                          id="tok-value"
                          required
                          rows={4}
                          spellCheck={false}
                          autoComplete="off"
                          maxLength={LIMITS.valueMax}
                          placeholder="Paste exact JWT, Bearer token, API key, or credential…"
                          value={form.value}
                          onChange={(e) => handleValueChange(e.target.value)}
                          className="w-full rounded-lg border border-zinc-300 dark:border-[#27272C] bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-xs font-mono leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 dark:focus:border-amber-400 transition-colors break-all resize-y"
                        />
                      ) : (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-300 dark:border-[#27272C] bg-zinc-50 dark:bg-[#09090B] px-3.5 py-3">
                          <code className="text-xs font-mono text-zinc-600 dark:text-zinc-400 truncate">
                            {maskToken(form.value)}
                          </code>
                          <button
                            type="button"
                            onClick={() => setShowValue(true)}
                            className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                          >
                            Edit value
                          </button>
                        </div>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-500">
                        <span className="tabular-nums font-mono">
                          {form.value.length.toLocaleString()} / {LIMITS.valueMax.toLocaleString()} chars
                        </span>
                        {decoded && (
                          <button
                            type="button"
                            onClick={() => applyJwtClaims(form.value, true)}
                            className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
                          >
                            JWT detected — Re-sync claims
                          </button>
                        )}
                      </div>

                      {hasWhitespaceEdge && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                          <span>Leading or trailing whitespace detected.</span>
                          <button
                            type="button"
                            onClick={() => handleValueChange(form.value.trim())}
                            className="font-semibold underline shrink-0"
                          >
                            Trim
                          </button>
                        </div>
                      )}

                      {duplicateMatch && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <span className="leading-relaxed">
                              {duplicateMatch.isDeleted ? (
                                <>
                                  This exact token is in Trash as{' '}
                                  <strong className="font-semibold">&ldquo;{duplicateMatch.name}&rdquo;</strong>.
                                </>
                              ) : (
                                <>
                                  Already saved as{' '}
                                  <strong className="font-semibold">&ldquo;{duplicateMatch.name}&rdquo;</strong>{' '}
                                  ({duplicateMatch.project || 'Uncategorized'} ·{' '}
                                  {ENVIRONMENT_LABELS[duplicateMatch.environment]}).
                                </>
                              )}
                            </span>
                          </div>
                          {duplicateMatch.isDeleted ? (
                            <button
                              type="button"
                              disabled={restoringDuplicate}
                              onClick={async () => {
                                setRestoringDuplicate(true);
                                try {
                                  await onRestoreTrashed(duplicateMatch);
                                  onSwitchToken(duplicateMatch);
                                } finally {
                                  setRestoringDuplicate(false);
                                }
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300 underline shrink-0 disabled:opacity-60"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {restoringDuplicate ? 'Restoring…' : 'Restore from Trash'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSwitchToken(duplicateMatch)}
                              className="font-semibold text-amber-800 dark:text-amber-300 underline shrink-0"
                            >
                              Open existing
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {form.value && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => triggerLocalCopy(formatBearerValue(form.value), 'Bearer header value copied', 'bearer')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                        >
                          {copiedKey === 'bearer' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy Bearer
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerLocalCopy(curlSnippet, 'cURL command copied', 'curl')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                        >
                          {copiedKey === 'curl' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Terminal className="w-3.5 h-3.5" />}
                          Copy cURL
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-zinc-100 dark:border-[#1E1E22]">
                      <div>
                        <label htmlFor="tok-project" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Project / tool
                        </label>
                        <input
                          id="tok-project"
                          list="project-suggestions"
                          type="text"
                          maxLength={LIMITS.projectMax}
                          placeholder="Spring Boot, Postman, DBeaver…"
                          value={form.project}
                          onChange={(e) => setForm((prev) => ({ ...prev, project: e.target.value }))}
                          className={inputCls}
                        />
                        <datalist id="project-suggestions">
                          {projectOptions.map((p) => (
                            <option key={p} value={p} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label htmlFor="tok-env" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Environment
                        </label>
                        <select
                          id="tok-env"
                          value={form.environment}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, environment: e.target.value as TokenEnvironment }))
                          }
                          className={inputCls}
                        >
                          {(Object.keys(ENVIRONMENT_LABELS) as TokenEnvironment[]).map((env) => (
                            <option key={env} value={env}>
                              {ENVIRONMENT_LABELS[env]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="tok-type" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Token type
                        </label>
                        <select
                          id="tok-type"
                          value={form.authType}
                          onChange={(e) => {
                            const nextType = e.target.value as TokenAuthType;
                            setForm((prev) => ({
                              ...prev,
                              authType: nextType,
                              headerName:
                                nextType === 'api_key' && prev.headerName === 'Authorization'
                                  ? 'X-API-Key'
                                  : nextType === 'bearer_jwt' && !prev.headerName
                                    ? 'Authorization'
                                    : prev.headerName,
                            }));
                          }}
                          className={inputCls}
                        >
                          {(Object.keys(AUTH_TYPE_LABELS) as TokenAuthType[]).map((type) => (
                            <option key={type} value={type}>
                              {AUTH_TYPE_LABELS[type]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="tok-header" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Header key
                        </label>
                        <input
                          id="tok-header"
                          type="text"
                          maxLength={LIMITS.headerNameMax}
                          placeholder="Authorization"
                          value={form.headerName}
                          onChange={(e) => setForm((prev) => ({ ...prev, headerName: e.target.value }))}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="tok-account" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Login email / username
                        </label>
                        <input
                          id="tok-account"
                          type="text"
                          maxLength={LIMITS.accountLabelMax}
                          placeholder="admin@local.dev"
                          value={form.accountLabel}
                          onChange={(e) => setForm((prev) => ({ ...prev, accountLabel: e.target.value }))}
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="tok-expiry" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Expires at
                          </label>
                          {form.expiresAtISO && (
                            <button
                              type="button"
                              onClick={() => setForm((prev) => ({ ...prev, expiresAtISO: '' }))}
                              className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <input
                          id="tok-expiry"
                          type="datetime-local"
                          value={form.expiresAtISO}
                          onChange={(e) => setForm((prev) => ({ ...prev, expiresAtISO: e.target.value }))}
                          className={`${inputCls} font-mono tabular-nums`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="tok-endpoint" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Endpoint / DB host
                        </label>
                        <input
                          id="tok-endpoint"
                          type="text"
                          maxLength={LIMITS.endpointMax}
                          placeholder="http://localhost:8080/api"
                          value={form.endpoint}
                          onChange={(e) => setForm((prev) => ({ ...prev, endpoint: e.target.value }))}
                          className={`${inputCls} font-mono`}
                        />
                      </div>

                      <div>
                        <label htmlFor="tok-roles" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Roles / scopes
                        </label>
                        <input
                          id="tok-roles"
                          type="text"
                          maxLength={LIMITS.rolesMax}
                          placeholder="ROLE_ADMIN, read:orders"
                          value={form.roles}
                          onChange={(e) => setForm((prev) => ({ ...prev, roles: e.target.value }))}
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="tok-tags" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Tags (comma-separated, up to 10)
                      </label>
                      <input
                        id="tok-tags"
                        type="text"
                        placeholder="auth, sprint-12, postgres"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label htmlFor="tok-notes" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Notes
                      </label>
                      <textarea
                        id="tok-notes"
                        rows={3}
                        maxLength={LIMITS.notesMax}
                        placeholder="How to refresh this token, test credentials context, Postman collection folder…"
                        value={form.notes}
                        onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                        className={`${inputCls} resize-y`}
                      />
                    </div>
                  </motion.div>
                )}

                {activeTab === 'login' && (
                  <motion.div
                    key="login"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-5"
                  >
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Save your login endpoint to refresh this token in one click and store the new value as <span className="font-mono text-zinc-900 dark:text-zinc-200">v+1</span> in History. Requests run directly from your browser, so the API must allow CORS or run on <span className="font-mono text-zinc-900 dark:text-zinc-200">localhost</span>.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3">
                      <div>
                        <label htmlFor="tok-login-method" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Method
                        </label>
                        <select
                          id="tok-login-method"
                          value={form.loginMethod}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, loginMethod: e.target.value as LoginMethod }))
                          }
                          className={`${inputCls} font-mono`}
                        >
                          <option value="POST">POST</option>
                          <option value="PUT">PUT</option>
                          <option value="GET">GET</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="tok-login-url" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Login endpoint URL
                        </label>
                        <input
                          id="tok-login-url"
                          type="url"
                          maxLength={LIMITS.loginUrlMax}
                          placeholder="http://localhost:8080/api/auth/login"
                          value={form.loginUrl}
                          onChange={(e) => setForm((prev) => ({ ...prev, loginUrl: e.target.value }))}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="tok-login-headers" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Headers template (optional JSON)
                      </label>
                      <textarea
                        id="tok-login-headers"
                        rows={2}
                        spellCheck={false}
                        maxLength={LIMITS.loginHeadersMax}
                        placeholder='{"X-Tenant-Id": "local"}'
                        value={form.loginHeadersTemplate}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, loginHeadersTemplate: e.target.value }))
                        }
                        className={`${inputCls} font-mono text-xs resize-y`}
                      />
                    </div>

                    {form.loginMethod !== 'GET' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="tok-login-body" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Request body template (JSON)
                          </label>
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-500">
                            Use {'{{password}}'} to prompt
                          </span>
                        </div>
                        <textarea
                          id="tok-login-body"
                          rows={5}
                          spellCheck={false}
                          maxLength={LIMITS.loginBodyMax}
                          placeholder={'{\n  "email": "{{email}}",\n  "password": "{{password}}"\n}'}
                          value={form.loginBodyTemplate}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, loginBodyTemplate: e.target.value }))
                          }
                          className="w-full rounded-lg border border-zinc-300 dark:border-[#27272C] bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-xs font-mono leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 dark:focus:border-amber-400 transition-colors resize-y"
                        />
                        {plaintextPasswordDetected && (
                          <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              Avoid saving real passwords in templates. Replace the value with{' '}
                              <code className="font-mono font-semibold">{'"{{password}}"'}</code> so Kestrel prompts you privately only when refreshing.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-zinc-100 dark:border-[#1E1E22]">
                      <div>
                        <label htmlFor="tok-login-token-path" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Access token JSON path
                        </label>
                        <input
                          id="tok-login-token-path"
                          type="text"
                          maxLength={LIMITS.loginPathMax}
                          placeholder="Auto-detect (e.g. data.accessToken)"
                          value={form.loginTokenPath}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, loginTokenPath: e.target.value }))
                          }
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </div>

                      <div>
                        <label htmlFor="tok-login-refresh-path" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                          Refresh token JSON path
                        </label>
                        <input
                          id="tok-login-refresh-path"
                          type="text"
                          maxLength={LIMITS.loginPathMax}
                          placeholder="Optional (e.g. data.refreshToken)"
                          value={form.loginRefreshPath}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, loginRefreshPath: e.target.value }))
                          }
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </div>
                    </div>

                    {mode === 'edit' && token && onOpenRefresh && (
                      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#141417] px-4 py-3">
                        <span className="text-xs text-zinc-600 dark:text-zinc-400">
                          {!form.loginUrl.trim()
                            ? 'Add a login URL and save to enable one-click refresh.'
                            : loginTemplateDirty
                              ? 'Save changes first to test your updated login template.'
                              : 'Ready to fetch a fresh token from your saved template.'}
                        </span>
                        <button
                          type="button"
                          disabled={!token.loginUrl?.trim() || loginTemplateDirty}
                          onClick={() => onOpenRefresh(token)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Test &amp; refresh now
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {activeTab === 'jwt' && (
                  <motion.div
                    key="jwt"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          Ready-to-run cURL snippet
                        </h3>
                        <button
                          type="button"
                          onClick={() => triggerLocalCopy(curlSnippet, 'cURL copied', 'curl-tab')}
                          className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                        >
                          {copiedKey === 'curl-tab' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy
                        </button>
                      </div>
                      <pre className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] p-4 text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                        {curlSnippet}
                      </pre>
                    </div>

                    {decoded ? (
                      <>
                        <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-zinc-200 dark:border-[#1E1E22] text-xs">
                          <div>
                            <p className="text-zinc-500 dark:text-zinc-400">Issued at (iat)</p>
                            <p className="font-mono text-zinc-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                              {formatExactDate(decoded.issuedAt)}
                            </p>
                          </div>
                          <div>
                            <p className="text-zinc-500 dark:text-zinc-400">Expires at (exp)</p>
                            <p className="font-mono text-zinc-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                              {formatExactDate(decoded.expiresAt)}
                            </p>
                          </div>
                          {decoded.subject && (
                            <div className="col-span-2">
                              <p className="text-zinc-500 dark:text-zinc-400">Subject (sub)</p>
                              <p className="font-mono text-zinc-900 dark:text-zinc-100 mt-0.5 break-all">
                                {decoded.subject}
                              </p>
                            </div>
                          )}
                          {decoded.issuer && (
                            <div className="col-span-2">
                              <p className="text-zinc-500 dark:text-zinc-400">Issuer (iss)</p>
                              <p className="font-mono text-zinc-900 dark:text-zinc-100 mt-0.5 break-all">
                                {decoded.issuer}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                            <Code2 className="w-3.5 h-3.5 text-zinc-500" />
                            Header
                          </h3>
                          <JsonCodeView data={decoded.header} />
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                              <Code2 className="w-3.5 h-3.5 text-zinc-500" />
                              Payload claims
                            </h3>
                            <button
                              type="button"
                              onClick={() =>
                                triggerLocalCopy(JSON.stringify(decoded.payload, null, 2), 'JWT payload JSON copied', 'payload')
                              }
                              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                            >
                              {copiedKey === 'payload' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              Copy JSON
                            </button>
                          </div>
                          <JsonCodeView data={decoded.payload} />
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#141417] p-5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        This value is not a 3-segment JWT, so automatic claim decoding is skipped. You can still set a manual expiration date in Details and copy it as a cURL snippet above.
                      </div>
                    )}
                  </motion.div>
                )}

                {activeTab === 'history' && mode === 'edit' && token && (
                  <motion.div
                    key="history"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                  >
                    {tokenHistory.length === 0 ? (
                      <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                        <History className="w-6 h-6 mx-auto mb-2 text-zinc-400" />
                        No revision history recorded yet for this token.
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-200 dark:divide-[#1E1E22]">
                        {tokenHistory.map((item) => {
                          const snapshot = item.previousValue || item.newValue;
                          const isRevealed = Boolean(revealedHistoryIds[item.id]);
                          const canRestoreValue =
                            Boolean(item.previousValue) &&
                            item.previousValue !== token.value &&
                            !token.isDeleted;

                          return (
                            <div key={item.id} className="py-4 first:pt-1 space-y-2.5">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                    {HISTORY_ACTION_LABELS[item.action]}
                                    <span className="ml-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 font-normal">
                                      v{item.version}
                                    </span>
                                  </p>
                                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">{item.summary}</p>
                                </div>
                                <span className="text-xs font-mono text-zinc-500 dark:text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
                                  {formatExactDate(item.createdAt)}
                                </span>
                              </div>

                              {snapshot && (
                                <div className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] p-3.5 space-y-2">
                                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                                    <span>{item.previousValue ? 'Previous value snapshot' : 'Saved value snapshot'}</span>
                                    <div className="flex items-center gap-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRevealedHistoryIds((prev) => ({
                                            ...prev,
                                            [item.id]: !prev[item.id],
                                          }))
                                        }
                                        className="hover:text-zinc-900 dark:hover:text-white"
                                      >
                                        {isRevealed ? 'Hide' : 'Reveal'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onCopy(snapshot, 'Snapshot token copied')}
                                        className="text-amber-700 dark:text-amber-400 font-medium hover:underline"
                                      >
                                        Copy
                                      </button>
                                      {canRestoreValue && (
                                        <button
                                          type="button"
                                          disabled={restoringId === item.id}
                                          onClick={async () => {
                                            setRestoringId(item.id);
                                            try {
                                              await onRestoreVersion(
                                                token,
                                                item.previousValue,
                                                Math.max(1, item.version - 1)
                                              );
                                            } finally {
                                              setRestoringId(null);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                          {restoringId === item.id ? 'Restoring…' : 'Restore'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <code className="block text-xs font-mono text-zinc-700 dark:text-zinc-300 break-all">
                                    {isRevealed ? snapshot : maskToken(snapshot)}
                                  </code>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </form>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-zinc-200 dark:border-[#1E1E22] bg-zinc-50/80 dark:bg-[#09090B]/90 flex items-center justify-between gap-3 shrink-0">
              {mode === 'edit' && token ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onTrash(token);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  Move to Trash
                </button>
              ) : (
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  Saved verbatim with history.
                </span>
              )}

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="token-drawer-form"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-colors disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save token'}
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
