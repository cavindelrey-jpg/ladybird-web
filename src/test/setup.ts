import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// @testing-library/react's automatic afterEach cleanup only registers
// itself when it detects Jest-style global test hooks, which Vitest
// doesn't expose unless `test.globals: true` is set — this project
// imports `describe`/`it`/`expect` explicitly instead, so cleanup needs
// to be wired up by hand or DOM from one test leaks into the next.
afterEach(() => {
  cleanup();
});

// jsdom has no matchMedia implementation — useMediaQuery (used by Modal,
// QuizRunner, AppShell's nav split) needs one to not throw in tests.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
