import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  History,
  KeyRound,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ThemeToggle } from './ThemeToggle';
import { BrandMark } from './BrandMark';
import { JsonCodeView } from './JsonCodeView';

type PreviewTab = 'vault' | 'inspector' | 'history' | 'trash';

const SAMPLE_ROWS = [
  {
    id: 'row-1',
    name: 'Auth Service Admin',
    project: 'Spring Boot',
    env: 'Local',
    type: 'JWT',
    masked: 'sample_hdr••••demo9a',
    status: 'active' as const,
    time: '5h 18m left',
    pct: 74,
  },
  {
    id: 'row-2',
    name: 'Orders API Tester',
    project: 'Postman',
    env: 'Staging',
    type: 'JWT',
    masked: 'sample_hdr••••demo4c',
    status: 'expiring' as const,
    time: '42m left',
    pct: 14,
  },
  {
    id: 'row-3',
    name: 'Analytics Read-Only',
    project: 'DBeaver',
    env: 'Dev',
    type: 'DB Cred',
    masked: 'pg_sample_••••8812',
    status: 'expired' as const,
    time: '2d ago',
    pct: 100,
  },
  {
    id: 'row-4',
    name: 'Gateway Service Key',
    project: 'Keycloak',
    env: 'Prod',
    type: 'API Key',
    masked: 'k_sample_••••20f7',
    status: 'active' as const,
    time: 'No expiry',
    pct: 100,
  },
];

const SAMPLE_JWT_PAYLOAD = {
  sub: 'dev_admin_01',
  iss: 'https://auth.example.local/realms/backend',
  email: 'admin@example.local',
  roles: ['ROLE_ADMIN', 'orders:write'],
  iat: 1766619600,
  exp: 1766641200,
};

export function LandingView() {
  const { signInWithGoogle, signingIn, authError } = useApp();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('vault');
  const [copiedRow, setCopiedRow] = useState<string | null>(null);

  const handleSampleCopy = (id: string) => {
    setCopiedRow(id);
    window.setTimeout(() => setCopiedRow((prev) => (prev === id ? null : prev)), 1500);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] overflow-x-clip">
      {/* Atmospheric top horizon glow + crisp architectural dot grid */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[680px] hero-glow" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[640px] kestrel-grid [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
        aria-hidden="true"
      />

      {/* Top Bar: Clean 3-zone contract */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <a href="#top" className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group">
          <BrandMark size="md" status="inactive" ringClassName="ring-[#F7F7F5] dark:ring-[#09090B]" />
          <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
            Kestrel
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400">
          <a href="#preview" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Console
          </a>
          <a href="#workflows" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Workflows
          </a>
          <a href="#recovery" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Recovery
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 pt-12 pb-20 lg:pt-16 flex flex-col gap-24">
        {/* Centered Editorial Hero + Floating Console Showcase */}
        <section className="flex flex-col items-center text-center gap-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl space-y-5 flex flex-col items-center"
          >
            <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-bold tracking-[-0.035em] leading-[1.03] text-zinc-950 dark:text-white [text-wrap:balance]">
              Every API token, out of your{' '}
              <span className="text-amber-600 dark:text-amber-400">Notepad</span>.
            </h1>
            <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              Built for Spring Boot, Postman, and DBeaver testing. Store tokens verbatim, watch live JWT expirations, roll back replaced keys, and recover accidental deletes from Trash.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-3"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="group inline-flex items-center justify-center gap-3 px-6 py-3 text-sm font-semibold rounded-xl bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 transition-all shadow-md hover:shadow-lg active:scale-[0.985] disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.05 3.06v2.54h3.31c1.94-1.78 3.06-4.4 3.06-7.53 0-.65-.06-1.27-.17-1.88z"
                  />
                  <path
                    fill="currentColor"
                    d="M12.17 22c2.77 0 5.1-.92 6.8-2.49l-3.31-2.54c-.92.62-2.1.99-3.49.99-2.69 0-4.96-1.81-5.77-4.25H2.98v2.62C4.67 19.69 8.15 22 12.17 22z"
                    opacity="0.85"
                  />
                  <path
                    fill="currentColor"
                    d="M6.4 13.71a6.03 6.03 0 0 1 0-3.42V7.67H2.98a9.99 9.99 0 0 0 0 8.66l3.42-2.62z"
                    opacity="0.7"
                  />
                  <path
                    fill="currentColor"
                    d="M12.17 6.04c1.51 0 2.86.52 3.93 1.54l2.94-2.94C17.27 2.98 14.94 2 12.17 2 8.15 2 4.67 4.31 2.98 7.67l3.42 2.62c.81-2.44 3.08-4.25 5.77-4.25z"
                    opacity="0.9"
                  />
                </svg>
                <span>{signingIn ? 'Connecting Google…' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <a
                href="#preview"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-xl border border-zinc-300/90 dark:border-[#27272C] bg-white/80 dark:bg-[#111113]/80 text-zinc-800 dark:text-zinc-200 hover:bg-white dark:hover:bg-[#18181B] transition-colors"
              >
                Explore preview
              </a>
            </div>

            {authError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{authError}</p>
            )}

            <p className="text-xs text-zinc-500 dark:text-zinc-500 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Private to your Google account · Zero third-party sharing</span>
            </p>
          </motion.div>

          {/* Elevated Interactive Console Showcase */}
          <motion.div
            id="preview"
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-5xl mt-4 text-left"
          >
            <div className="relative rounded-2xl surface-raised overflow-hidden">
              {/* Top chrome bar */}
              <div className="px-4 sm:px-6 h-12 border-b border-zinc-200 dark:border-[#222226] bg-zinc-50/90 dark:bg-[#0D0D10] flex items-center justify-between gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                </div>

                {/* Animated Interactive Segmented Control */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-[#17171B] overflow-x-auto">
                  {([
                    { id: 'vault', label: 'Vault' },
                    { id: 'inspector', label: 'JWT Inspector' },
                    { id: 'history', label: 'History' },
                    { id: 'trash', label: 'Trash' },
                  ] as const).map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id)}
                        className={`relative px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'text-zinc-950 dark:text-white'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="preview-tab-bg"
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-md bg-white dark:bg-[#242429] shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-500 whitespace-nowrap">
                  Interactive sample
                </span>
              </div>

              {/* Console Body */}
              <div className="min-h-[320px] bg-white dark:bg-[#111113]">
                <AnimatePresence mode="wait">
                  {previewTab === 'vault' && (
                    <motion.div
                      key="vault"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {/* Health bar strip */}
                      <div className="px-6 py-4 border-b border-zinc-100 dark:border-[#1E1E22] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-6 text-xs">
                          <span className="tabular-nums">
                            <span className="font-semibold text-zinc-900 dark:text-white">2</span>{' '}
                            <span className="text-zinc-500 dark:text-zinc-400">Active</span>
                          </span>
                          <span className="tabular-nums">
                            <span className="font-semibold text-amber-600 dark:text-amber-400">1</span>{' '}
                            <span className="text-zinc-500 dark:text-zinc-400">Expiring soon</span>
                          </span>
                          <span className="tabular-nums">
                            <span className="font-semibold text-rose-600 dark:text-rose-400">1</span>{' '}
                            <span className="text-zinc-500 dark:text-zinc-400">Expired</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full sm:w-48 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex gap-0.5">
                          <div className="h-full bg-emerald-500 rounded-l-full" style={{ width: '50%' }} />
                          <div className="h-full bg-amber-400" style={{ width: '25%' }} />
                          <div className="h-full bg-rose-500/80 rounded-r-full" style={{ width: '25%' }} />
                        </div>
                      </div>

                      <div className="divide-y divide-zinc-100 dark:divide-[#1D1D21]">
                        {SAMPLE_ROWS.map((row) => (
                          <div
                            key={row.id}
                            className="px-6 py-3.5 grid grid-cols-1 md:grid-cols-12 items-center gap-3 hover:bg-zinc-50 dark:hover:bg-[#17171B] transition-colors"
                          >
                            <div className="md:col-span-5 min-w-0">
                              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {row.name}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                                {row.project} · {row.env} · {row.type}
                              </p>
                            </div>

                            <div className="md:col-span-3">
                              <code className="text-xs font-mono text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-[#09090B] border border-zinc-200/80 dark:border-[#222226] px-2.5 py-1 rounded-md inline-block">
                                {row.masked}
                              </code>
                            </div>

                            <div className="md:col-span-3 space-y-1.5">
                              <span
                                className={`text-xs font-medium tabular-nums inline-flex items-center gap-1.5 ${
                                  row.status === 'active'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : row.status === 'expiring'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {row.status === 'active' && <CheckCircle2 className="w-3.5 h-3.5" />}
                                {row.status === 'expiring' && <Clock className="w-3.5 h-3.5" />}
                                {row.status === 'expired' && <AlertTriangle className="w-3.5 h-3.5" />}
                                <span>
                                  {row.status === 'active'
                                    ? 'Active'
                                    : row.status === 'expiring'
                                      ? 'Expiring'
                                      : 'Expired'}
                                </span>
                                <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                                <span className="font-mono font-normal">{row.time}</span>
                              </span>
                              <div className="h-1 w-28 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    row.status === 'active'
                                      ? 'bg-emerald-500'
                                      : row.status === 'expiring'
                                        ? 'bg-amber-400'
                                        : 'bg-rose-500/40'
                                  }`}
                                  style={{ width: `${row.pct}%` }}
                                />
                              </div>
                            </div>

                            <div className="md:col-span-1 flex md:justify-end">
                              <button
                                type="button"
                                onClick={() => handleSampleCopy(row.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-[#27272C] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                              >
                                {copiedRow === row.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span className="md:hidden">Copy</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {previewTab === 'inspector' && (
                    <motion.div
                      key="inspector"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
                    >
                      <div className="md:col-span-7 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-900 dark:text-white">
                            Decoded Payload (sample)
                          </span>
                          <span className="font-mono text-zinc-500 dark:text-zinc-400">HS256 · JWT</span>
                        </div>
                        <JsonCodeView data={SAMPLE_JWT_PAYLOAD} />
                      </div>
                      <div className="md:col-span-5 space-y-4">
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white">Lifetime</p>
                          <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                            <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-emerald-500 to-amber-400" />
                          </div>
                          <div className="flex justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                            <span>Issued 1h 42m ago</span>
                            <span>Expires in 5h 18m</span>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            Auto-generated cURL
                          </p>
                          <pre className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] p-3.5 text-xs font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto leading-relaxed">
{`curl http://localhost:8080/api/me \\
  -H "Authorization: Bearer <token>"`}
                          </pre>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {previewTab === 'history' && (
                    <motion.div
                      key="history"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="p-6 divide-y divide-zinc-100 dark:divide-[#1E1E22]"
                    >
                      {[
                        {
                          action: 'Token replaced',
                          detail: 'Auth Service Admin · v3 → v4',
                          note: 'Previous token snapshot kept for one-click rollback.',
                          when: '10m ago',
                        },
                        {
                          action: 'Imported from notes',
                          detail: 'Orders API Tester · Staging',
                          note: 'Parsed label, environment, and expiry claim on paste.',
                          when: 'Yesterday',
                        },
                        {
                          action: 'Restored from Trash',
                          detail: 'Analytics Read-Only · DBeaver',
                          note: 'Recovered cleanly with original metadata intact.',
                          when: '3 days ago',
                        },
                      ].map((item) => (
                        <div key={item.action} className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-4">
                          <div>
                            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.action}
                            </p>
                            <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">{item.detail}</p>
                            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.note}</p>
                          </div>
                          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap tabular-nums">
                            {item.when}
                          </span>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {previewTab === 'trash' && (
                    <motion.div
                      key="trash"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="p-6 flex flex-col justify-center min-h-[300px] gap-5"
                    >
                      <div className="rounded-xl border border-zinc-200 dark:border-[#222226] bg-zinc-50 dark:bg-[#09090B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                            Local Keycloak Admin Token
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Spring Boot · Local · Moved to Trash 2 hours ago
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-950 text-white dark:bg-amber-400 dark:text-zinc-950 self-start sm:self-auto">
                          <RotateCcw className="w-3.5 h-3.5" /> Restore
                        </span>
                      </div>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xl leading-relaxed">
                        Every delete lands in Trash first with an instant Undo toast. Restore accidentally deleted credentials in one click, or purge them permanently when you are ready.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Asymmetric Bento Workflow Grid */}
        <section id="workflows" className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-7 surface-card rounded-2xl p-7 flex flex-col justify-between gap-6">
            <div className="space-y-2.5">
              <KeyRound className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Verbatim token storage, zero surprises.
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-lg">
                Your tokens save character-for-character with whitespace detection, live JWT decoding inside your browser, and one-click Raw, Bearer, and cURL copying.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-zinc-100 dark:border-[#1E1E22] text-xs">
              <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <Terminal className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>Spring Boot</span>
              </div>
              <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <Send className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>Postman</span>
              </div>
              <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                <Database className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>DBeaver</span>
              </div>
            </div>
          </div>

          <div id="recovery" className="md:col-span-5 surface-card rounded-2xl p-7 flex flex-col justify-between gap-6">
            <div className="space-y-2.5">
              <History className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                History on every edit.
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Re-logged into an expired session and pasted over the old JWT? Kestrel keeps every previous snapshot so you can compare, copy, or restore in one click.
              </p>
            </div>
            <div className="pt-4 border-t border-zinc-100 dark:border-[#1E1E22] flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
              <span>v1 → v2 → v3</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">Rollback ready</span>
            </div>
          </div>

          <div className="md:col-span-5 surface-card rounded-2xl p-7 space-y-2.5">
            <Trash2 className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Recoverable Trash bin
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Deleting never destroys immediately. Undo from the toast or restore anytime from Trash with all metadata intact.
            </p>
          </div>

          <div className="md:col-span-7 surface-card rounded-2xl p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-md">
              <h2 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Paste straight from your Notepad
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Already have a messy text file full of old tokens? Paste it into Kestrel&apos;s importer to preview parsed names, projects, and expiration dates before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
            >
              Get started
            </button>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 py-8 border-t border-zinc-200/80 dark:border-[#1E1E22] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-500">
        <div className="inline-flex items-center gap-2">
          <BrandMark size="sm" />
          <span className="font-semibold text-zinc-800 dark:text-zinc-300">Kestrel</span>
        </div>
        <span>Built for Spring Boot, Postman, and DBeaver API testing</span>
      </footer>
    </div>
  );
}
