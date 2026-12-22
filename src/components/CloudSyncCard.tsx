import { useState } from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  Check,
  Copy,
  AlertCircle,
  UploadCloud,
  DownloadCloud,
  Unlink,
  Smartphone,
} from 'lucide-react';
import {
  SUPABASE_SETUP_SQL,
  SupabaseSyncConfig,
  SyncStatus,
} from '../utils/supabaseSync';

export interface SyncController {
  config: SupabaseSyncConfig;
  isConfigured: boolean;
  status: SyncStatus;
  lastSyncedAt: string | null;
  error: string | null;
  saveAndConnect: (cfg: SupabaseSyncConfig) => void;
  disconnect: () => void;
  forcePush: () => Promise<{ ok: boolean; error?: string }>;
  forcePull: () => Promise<{ ok: boolean; error?: string }>;
}

const STATUS_META: Record<
  SyncStatus,
  { label: string; colorClass: string; dotClass: string }
> = {
  local: {
    label: 'Local only',
    colorClass: 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300',
    dotClass: 'bg-slate-400',
  },
  connecting: {
    label: 'Connecting…',
    colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
    dotClass: 'bg-amber-400 animate-pulse',
  },
  syncing: {
    label: 'Syncing…',
    colorClass: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',
    dotClass: 'bg-cyan-400 animate-pulse',
  },
  synced: {
    label: 'Live Synced',
    colorClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  offline: {
    label: 'Offline',
    colorClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
    dotClass: 'bg-orange-400',
  },
  error: {
    label: 'Sync Error',
    colorClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

export function CloudSyncCard({ sync }: { sync: SyncController }) {
  const [url, setUrl] = useState(sync.config.url);
  const [anonKey, setAnonKey] = useState(sync.config.anonKey);
  const [syncKey, setSyncKey] = useState(sync.config.syncKey);
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const meta = STATUS_META[sync.status];

  function showToast(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  }

  function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim().startsWith('https://')) {
      showToast('Project URL must start with https://');
      return;
    }
    if (anonKey.trim().length < 20) {
      showToast('Please paste a valid Supabase anon / publishable key.');
      return;
    }
    if (syncKey.trim().length < 4) {
      showToast('Sync Code must be at least 4 characters.');
      return;
    }
    sync.saveAndConnect({ url, anonKey, syncKey });
    showToast('Connected! Syncing with Supabase…');
  }

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      setShowSql(true);
    }
  }

  async function handlePush() {
    setBusy(true);
    const res = await sync.forcePush();
    setBusy(false);
    showToast(res.ok ? 'Pushed latest data to cloud!' : res.error || 'Push failed.');
  }

  async function handlePull() {
    setBusy(true);
    const res = await sync.forcePull();
    setBusy(false);
    showToast(res.ok ? 'Pulled latest data from cloud!' : res.error || 'Pull failed.');
  }

  return (
    <div className="glass-card rounded-3xl p-5 space-y-5 border border-cyan-500/20 bg-gradient-to-br from-cyan-500/[0.05] via-transparent to-violet-500/[0.04]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-violet-600 text-white shadow-md">
            {sync.isConfigured ? (
              <Cloud className="h-5 w-5" />
            ) : (
              <CloudOff className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold">
              Supabase Real-Time Cloud Sync
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatic live sync across laptop &amp; phone — no manual JSON exports
            </p>
          </div>
        </div>

        <span
          className={`self-start sm:self-center inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${meta.colorClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
          {meta.label}
        </span>
      </div>

      {/* Error banner */}
      {sync.error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{sync.error}</span>
        </div>
      )}

      {/* Credentials Form */}
      <form onSubmit={handleConnect} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Supabase Project URL
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xxxxx.supabase.co"
              className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Private Sync Code (same on phone &amp; laptop)
            </label>
            <input
              type="text"
              value={syncKey}
              onChange={(e) => setSyncKey(e.target.value)}
              placeholder="e.g. my-goal-secret-2026"
              className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">
            Supabase Anon / Publishable Key
          </label>
          <input
            type="password"
            value={anonKey}
            onChange={(e) => setAnonKey(e.target.value)}
            placeholder="eyJhbGciOiJIUzI1NiIs..."
            className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 px-4 py-2 text-xs font-semibold text-white shadow-md transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {sync.isConfigured ? 'Update & Reconnect' : 'Connect Cloud Sync'}
          </button>

          {sync.isConfigured && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handlePush}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
              >
                <UploadCloud className="h-3.5 w-3.5 text-cyan-500" />
                Push Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handlePull}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
              >
                <DownloadCloud className="h-3.5 w-3.5 text-violet-500" />
                Pull Now
              </button>
              <button
                type="button"
                onClick={() => {
                  sync.disconnect();
                  setUrl('');
                  setAnonKey('');
                  setSyncKey('');
                  showToast('Disconnected. Back to local-only mode.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-500 transition cursor-pointer"
              >
                <Unlink className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </>
          )}
        </div>

        {(feedback || sync.lastSyncedAt) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {feedback && (
              <span className="font-semibold text-emerald-500">{feedback}</span>
            )}
            {sync.lastSyncedAt && (
              <span className="font-mono-num text-slate-400">
                Last synced:{' '}
                {new Date(sync.lastSyncedAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                })}
              </span>
            )}
          </div>
        )}
      </form>

      {/* One-time SQL Setup & PWA tip */}
      <div className="rounded-2xl border border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Smartphone className="h-4 w-4 text-cyan-500" />
            <span>3-Step Setup (Free)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 px-2.5 py-1 text-[11px] font-semibold text-violet-600 dark:text-violet-300 transition cursor-pointer"
            >
              {copiedSql ? (
                <>
                  <Check className="h-3 w-3" /> SQL Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy SQL Table Script
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSql((s) => !s)}
              className="text-[11px] font-medium text-slate-500 hover:underline cursor-pointer"
            >
              {showSql ? 'Hide SQL' : 'View SQL'}
            </button>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <li>
            Create a free project at <strong>supabase.com</strong> → open{' '}
            <strong>SQL Editor</strong> → paste &amp; run the SQL script above (also saved in{' '}
            <code className="font-mono-num">SUPABASE_SETUP.sql</code>).
          </li>
          <li>
            Go to <strong>Project Settings → API</strong>, copy your{' '}
            <strong>Project URL</strong> &amp; <strong>anon key</strong>, and paste them above with a long private <strong>Sync Code</strong>.
          </li>
          <li>
            Deploy this folder free on <strong>Vercel / Netlify</strong> (add the same 3 values in env vars if you want it pre-connected), then open on your phone &amp; tap <strong>Add to Home Screen</strong> to install it like a native app!
          </li>
        </ol>

        {showSql && (
          <pre className="max-h-56 overflow-auto rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] font-mono-num leading-relaxed">
            {SUPABASE_SETUP_SQL}
          </pre>
        )}
      </div>
    </div>
  );
}
