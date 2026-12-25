import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something unexpected happened while loading your vault.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          message = 'Daily database quota has been reached. Quota resets automatically at midnight Pacific time.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          message = 'Permission denied while accessing your vault. Please verify your Google account is signed in and verified.';
        } else {
          message = parsed.error;
        }
      }
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Kestrel ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]">
          <div className="w-full max-w-md surface-raised rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-semibold">Vault ran into an issue</h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Your saved tokens remain safe in your account.</p>
              </div>
            </div>
            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-[#09090B] border border-zinc-200 dark:border-[#222226] rounded-lg p-3">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-zinc-950 text-white dark:bg-amber-400 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-amber-300 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Kestrel
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
