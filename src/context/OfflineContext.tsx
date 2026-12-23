import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import {
  clearOfflineQueueForUser,
  enqueueOfflineAction,
  readOfflineQueue,
  syncOfflineQueue,
  writeOfflineQueue,
  type OfflineQueuedAction,
  type ReportCardDraftRemarkPayload,
} from '../lib/offlineSync';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface OfflineContextValue {
  isOnline: boolean;
  isStandaloneDesktop: boolean;
  canInstallApp: boolean;
  installDesktopApp: () => Promise<void>;
  queue: OfflineQueuedAction[];
  pendingCount: number;
  conflictCount: number;
  syncing: boolean;
  lastSyncedAt: string | null;
  queueReportCardRemarkOffline: (params: {
    label: string;
    payload: ReportCardDraftRemarkPayload;
    baseServerUpdatedAt: string | null;
  }) => OfflineQueuedAction | null;
  syncNow: (forceItemId?: string) => Promise<{
    syncedCount: number;
    conflictCount: number;
    failedCount: number;
  }>;
  discardQueuedItem: (itemId: string) => void;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mqStandalone = window.matchMedia?.(
      '(display-mode: standalone)',
    )?.matches;
    const mqWco = window.matchMedia?.(
      '(display-mode: window-controls-overlay)',
    )?.matches;
    const navStandalone = Boolean(
      (window.navigator as Navigator & { standalone?: boolean }).standalone,
    );
    return Boolean(mqStandalone || mqWco || navStandalone);
  } catch {
    return false;
  }
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { user, isSignedIn } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isStandaloneDesktop, setIsStandaloneDesktop] = useState<boolean>(() =>
    detectStandaloneMode(),
  );
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [queue, setQueue] = useState<OfflineQueuedAction[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Load user-scoped queue on sign-in, clear on sign-out for privacy on shared machines
  useEffect(() => {
    if (!isSignedIn || !user?.id) {
      setQueue([]);
      return;
    }
    setQueue(readOfflineQueue(user.id));
  }, [isSignedIn, user?.id]);

  // Listen for PWA standalone display-mode & install prompt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandaloneDesktop(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => setIsStandaloneDesktop(detectStandaloneMode());
    mq?.addEventListener?.('change', onMqChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  const syncNow = useCallback(
    async (forceItemId?: string) => {
      if (!user?.id || !isOnline) {
        return { syncedCount: 0, conflictCount: 0, failedCount: 0 };
      }
      setSyncing(true);
      try {
        const res = await syncOfflineQueue(user.id, { forceItemId });
        setQueue(res.remainingQueue);
        if (res.syncedCount > 0) {
          setLastSyncedAt(new Date().toISOString());
        }
        return {
          syncedCount: res.syncedCount,
          conflictCount: res.conflictCount,
          failedCount: res.failedCount,
        };
      } finally {
        setSyncing(false);
      }
    },
    [user?.id, isOnline],
  );

  // Track online/offline transitions and auto-sync queued edits when connectivity returns
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOnline(true);
      if (user?.id && readOfflineQueue(user.id).length > 0) {
        void syncOfflineQueue(user.id).then((res) => {
          setQueue(res.remainingQueue);
          if (res.syncedCount > 0) setLastSyncedAt(new Date().toISOString());
        });
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user?.id]);

  // Clear queue on sign-out event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSignOut = () => {
      if (user?.id) clearOfflineQueueForUser(user.id);
      setQueue([]);
    };
    window.addEventListener('cfpmi-user-signout', onSignOut);
    return () => window.removeEventListener('cfpmi-user-signout', onSignOut);
  }, [user?.id]);

  const queueReportCardRemarkOffline = useCallback(
    (params: {
      label: string;
      payload: ReportCardDraftRemarkPayload;
      baseServerUpdatedAt: string | null;
    }) => {
      if (!user?.id) return null;
      const entry = enqueueOfflineAction({
        userId: user.id,
        kind: 'report_card_draft_remark',
        label: params.label,
        payload: params.payload,
        baseServerUpdatedAt: params.baseServerUpdatedAt,
      });
      setQueue(readOfflineQueue(user.id));
      return entry;
    },
    [user?.id],
  );

  const discardQueuedItem = useCallback(
    (itemId: string) => {
      if (!user?.id) return;
      const next = readOfflineQueue(user.id).filter((i) => i.id !== itemId);
      writeOfflineQueue(user.id, next);
      setQueue(next);
    },
    [user?.id],
  );

  const installDesktopApp = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const value = useMemo<OfflineContextValue>(
    () => ({
      isOnline,
      isStandaloneDesktop,
      canInstallApp: Boolean(installPrompt) && !isStandaloneDesktop,
      installDesktopApp,
      queue,
      pendingCount: queue.filter(
        (i) => i.status === 'pending_sync' || i.status === 'failed',
      ).length,
      conflictCount: queue.filter((i) => i.status === 'conflict').length,
      syncing,
      lastSyncedAt,
      queueReportCardRemarkOffline,
      syncNow,
      discardQueuedItem,
    }),
    [
      isOnline,
      isStandaloneDesktop,
      installPrompt,
      installDesktopApp,
      queue,
      syncing,
      lastSyncedAt,
      queueReportCardRemarkOffline,
      syncNow,
      discardQueuedItem,
    ],
  );

  return (
    <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
  );
}

const DEFAULT_OFFLINE_CONTEXT: OfflineContextValue = {
  isOnline: true,
  isStandaloneDesktop: false,
  canInstallApp: false,
  installDesktopApp: async () => undefined,
  queue: [],
  pendingCount: 0,
  conflictCount: 0,
  syncing: false,
  lastSyncedAt: null,
  queueReportCardRemarkOffline: () => null,
  syncNow: async () => ({ syncedCount: 0, conflictCount: 0, failedCount: 0 }),
  discardQueuedItem: () => undefined,
};

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  return ctx ?? DEFAULT_OFFLINE_CONTEXT;
}
