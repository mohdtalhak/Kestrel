import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { ThemeMode, UserProfile } from '../types/token';
import { ensureUserProfile, saveUserTheme } from '../lib/vaultService';

const THEME_STORAGE_KEY = 'kestrel_theme';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const stored =
    window.localStorage.getItem(THEME_STORAGE_KEY) ??
    window.localStorage.getItem('tokenshelf_theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  theme: ThemeMode;
  toggleTheme: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  retryProfileSync: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Apply .dark class to <html> immediately on change
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const duration = toast.onAction ? 6000 : 3200;
      window.setTimeout(() => {
        dismissToast(id);
      }, duration);
    },
    [dismissToast]
  );

  const syncUserProfile = useCallback(async (nextUser: User) => {
    try {
      const initialTheme = getInitialTheme();
      const ensured = await ensureUserProfile(nextUser, initialTheme);
      setProfile(ensured);
      if (ensured.theme === 'light' || ensured.theme === 'dark') {
        setTheme(ensured.theme);
      }
      setAuthError(null);
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      if (raw.includes('permission-denied-on-the-service')) {
        setAuthError(
          'Firebase denied access from this domain or service. Check your Google Cloud API key HTTP referrers and enabled APIs (Identity Toolkit API, Token Service API, Cloud Firestore API).'
        );
      } else if (raw.toLowerCase().includes('offline')) {
        setAuthError(
          'Could not reach Cloud Firestore from this browser. Check your internet connection and verify this site URL is allowed in your Google Cloud API key referrer restrictions.'
        );
      } else {
        setAuthError('Signed in, but could not load your profile settings.');
      }
      console.error('Failed to sync user profile:', raw);
    }
  }, []);

  const retryProfileSync = useCallback(async () => {
    if (!user) return;
    setAuthError(null);
    await syncUserProfile(user);
  }, [user, syncUserProfile]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await syncUserProfile(nextUser);
      } else {
        setProfile(null);
        setAuthError(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncUserProfile]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      if (user) {
        saveUserTheme(user.uid, next).catch((err) => {
          console.error('Could not save theme preference:', err);
        });
      }
      return next;
    });
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else {
        setAuthError('Unable to sign in with Google right now. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      setProfile(null);
      pushToast({ title: 'Signed out', tone: 'info' });
    } catch {
      pushToast({ title: 'Could not sign out', tone: 'error' });
    }
  }, [pushToast]);

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        authError,
        theme,
        toggleTheme,
        signInWithGoogle,
        signOutUser,
        toasts,
        pushToast,
        dismissToast,
        retryProfileSync,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
