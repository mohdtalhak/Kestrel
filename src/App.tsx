import { MotionConfig } from 'framer-motion';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { Workspace } from './components/Workspace';
import { ToastViewport } from './components/ToastViewport';
import { BrandMark } from './components/BrandMark';

function AppShell() {
  const { authReady, user } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] dark:bg-[#09090B]">
        <div className="flex flex-col items-center gap-3.5">
          <div className="animate-pulse">
            <BrandMark size="lg" />
          </div>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Opening Kestrel…</span>
        </div>
      </div>
    );
  }

  return user ? <Workspace /> : <LandingView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppProvider>
          <AppShell />
          <ToastViewport />
        </AppProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
