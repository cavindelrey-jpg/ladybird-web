import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BRAND } from '../config/brand';
import { saveUiPreferences } from '../lib/offlineSync';

const HISTORY_STORAGE_KEY = `${BRAND.id}_app_nav_history_v1`;
const MAX_HISTORY_ENTRIES = 60;

interface NavHistoryState {
  entries: string[];
  index: number;
}

function fullRouteKey(pathname: string, search: string): string {
  return `${pathname || '/'}${search || ''}`;
}

function loadStoredHistory(initialPath: string): NavHistoryState {
  try {
    const raw = sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NavHistoryState>;
      if (
        Array.isArray(parsed.entries) &&
        parsed.entries.length > 0 &&
        typeof parsed.index === 'number' &&
        parsed.index >= 0 &&
        parsed.index < parsed.entries.length
      ) {
        // Ensure current location aligns with the cursor
        if (parsed.entries[parsed.index] === initialPath) {
          return {
            entries: parsed.entries.map(String),
            index: parsed.index,
          };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return { entries: [initialPath], index: 0 };
}

function persistHistory(state: NavHistoryState): void {
  try {
    sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Tracks real in-app navigation history across routes, records, student profiles,
 * and query transitions so desktop PWA standalone mode has full intrinsic Back /
 * Forward controls without relying on browser chrome or jumping blindly to Home.
 */
export function useAppNavigationHistory() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentKey = fullRouteKey(location.pathname, location.search);

  const [historyState, setHistoryState] = useState<NavHistoryState>(() =>
    loadStoredHistory(currentKey),
  );
  const programmaticNavRef = useRef<'back' | 'forward' | null>(null);

  useEffect(() => {
    saveUiPreferences({ lastVisitedPath: location.pathname });

    setHistoryState((prev) => {
      const currentEntry = prev.entries[prev.index];
      if (currentEntry === currentKey) {
        programmaticNavRef.current = null;
        return prev;
      }

      if (programmaticNavRef.current === 'back') {
        programmaticNavRef.current = null;
        const nextIdx = Math.max(0, prev.index - 1);
        const next = { entries: prev.entries, index: nextIdx };
        persistHistory(next);
        return next;
      }

      if (programmaticNavRef.current === 'forward') {
        programmaticNavRef.current = null;
        const nextIdx = Math.min(prev.entries.length - 1, prev.index + 1);
        const next = { entries: prev.entries, index: nextIdx };
        persistHistory(next);
        return next;
      }

      // Check if browser back/forward moved to an adjacent slot
      if (prev.index > 0 && prev.entries[prev.index - 1] === currentKey) {
        const next = { entries: prev.entries, index: prev.index - 1 };
        persistHistory(next);
        return next;
      }
      if (
        prev.index < prev.entries.length - 1 &&
        prev.entries[prev.index + 1] === currentKey
      ) {
        const next = { entries: prev.entries, index: prev.index + 1 };
        persistHistory(next);
        return next;
      }

      // Standard forward navigation: truncate redo branch and push new entry
      const sliced = prev.entries.slice(0, prev.index + 1);
      sliced.push(currentKey);
      const trimmed =
        sliced.length > MAX_HISTORY_ENTRIES
          ? sliced.slice(sliced.length - MAX_HISTORY_ENTRIES)
          : sliced;
      const next: NavHistoryState = {
        entries: trimmed,
        index: trimmed.length - 1,
      };
      persistHistory(next);
      return next;
    });
  }, [currentKey, location.pathname]);

  const canGoBack = historyState.index > 0;
  const canGoForward = historyState.index < historyState.entries.length - 1;
  const previousPath = canGoBack
    ? historyState.entries[historyState.index - 1]
    : null;
  const nextPath = canGoForward
    ? historyState.entries[historyState.index + 1]
    : null;

  const goBack = useCallback(() => {
    if (!canGoBack || !previousPath) return;
    programmaticNavRef.current = 'back';
    // Navigate explicitly to the recorded previous route so standalone PWA mode
    // always lands on the exact prior in-app view/record rather than leaving the app.
    navigate(previousPath);
  }, [canGoBack, previousPath, navigate]);

  const goForward = useCallback(() => {
    if (!canGoForward || !nextPath) return;
    programmaticNavRef.current = 'forward';
    navigate(nextPath);
  }, [canGoForward, nextPath, navigate]);

  // Native desktop keyboard navigation shortcuts: Alt + ArrowLeft / Alt + ArrowRight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' && canGoBack) {
        e.preventDefault();
        goBack();
      } else if (e.key === 'ArrowRight' && canGoForward) {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canGoBack, canGoForward, goBack, goForward]);

  return {
    canGoBack,
    canGoForward,
    previousPath,
    nextPath,
    goBack,
    goForward,
    historyLength: historyState.entries.length,
  };
}
