import { useSyncExternalStore } from 'react';

/**
 * The UI theme (YBZ Design System): one shared store for the whole app.
 * The saved choice lives in localStorage.theme ("dark" | "light" | "system");
 * what is on screen is the `light` class on <html> (dark has no class).
 * index.html applies the saved theme before first paint; this module keeps it in sync,
 * follows the OS while the choice is "system", and lets non-React code (the command
 * palette) change it.
 *
 * The engine still writes `data-theme` on <html> from `config.theme`; no CSS reads it.
 */
export type ThemeChoice = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

const KEY = 'theme';
const LIGHT_QUERY = '(prefers-color-scheme: light)';
const META_DARK = '#000000';
const META_LIGHT = '#f5f5f7';

const listeners = new Set<() => void>();

export function parseThemeChoice(raw: string | null | undefined): ThemeChoice | null {
  const t = raw?.trim().toLowerCase();
  if (t === 'dark' || t === 'light') return t;
  if (t === 'system' || t === 'auto') return 'system';
  return null;
}

function readSaved(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(KEY)) ?? 'dark';
  } catch {
    return 'dark';
  }
}

let choice: ThemeChoice = readSaved();
const media = window.matchMedia(LIGHT_QUERY);

function resolve(c: ThemeChoice): ResolvedTheme {
  if (c === 'system') return media.matches ? 'light' : 'dark';
  return c;
}

let resolved: ResolvedTheme = resolve(choice);

function apply(): void {
  const root = document.documentElement;
  // Swap every colour at once: transitions come back two frames later.
  root.classList.add('theme-switching');
  root.classList.toggle('light', resolved === 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? META_LIGHT : META_DARK);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
  });
}

function emit(): void {
  for (const l of listeners) l();
}

function refresh(): void {
  const next = resolve(choice);
  if (next === resolved && document.documentElement.classList.contains('light') === (next === 'light')) return;
  resolved = next;
  apply();
  emit();
}

media.addEventListener('change', () => {
  if (choice === 'system') refresh();
});

// Another tab changed the theme.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  choice = parseThemeChoice(e.newValue) ?? 'dark';
  emit();
  refresh();
});

export function getThemeChoice(): ThemeChoice {
  return choice;
}

export function getResolvedTheme(): ResolvedTheme {
  return resolved;
}

export function setThemeChoice(next: ThemeChoice): void {
  choice = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  emit();
  refresh();
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The saved choice and the theme on screen, re-rendering on any change. */
export function useTheme(): { choice: ThemeChoice; resolved: ResolvedTheme } {
  const c = useSyncExternalStore(subscribeTheme, getThemeChoice);
  const r = useSyncExternalStore(subscribeTheme, getResolvedTheme);
  return { choice: c, resolved: r };
}

// Make sure the class matches the store even if the pre-paint script did not run.
refresh();
