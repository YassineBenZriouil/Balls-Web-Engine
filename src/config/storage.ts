import type { BallTypeMode, Config, Theme } from '../types/config';
import { DEFAULTS, RANGES, clamp, isSliderKey } from './defaults';

export const STORAGE_KEY = 'balls-config';
export const ONBOARD_KEY = 'balls-onboard';

const THEMES: readonly Theme[] = ['auto', 'light', 'dark'];
const BALL_TYPE_MODES: readonly BallTypeMode[] = ['normal', 'mixed', 'random'];
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isTheme(v: unknown): v is Theme {
  return typeof v === 'string' && (THEMES as readonly string[]).includes(v);
}

function isBallTypeMode(v: unknown): v is BallTypeMode {
  return typeof v === 'string' && (BALL_TYPE_MODES as readonly string[]).includes(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Keep only the keys of `raw` that are valid config values. Unknown keys and
 * wrongly typed values are dropped so they fall back to the defaults; slider
 * numbers are clamped to their range (fractions are allowed, since pinch and
 * Shift fine-tuning produce them).
 */
export function sanitizeConfig(raw: unknown): Partial<Config> {
  if (!isRecord(raw)) return {};
  const out: Partial<Record<keyof Config, unknown>> = {};
  for (const key of Object.keys(DEFAULTS) as (keyof Config)[]) {
    const v = raw[key];
    if (v === undefined) continue;
    const def = DEFAULTS[key];
    if (key === 'theme') {
      if (isTheme(v)) out.theme = v;
    } else if (key === 'ballTypeMode') {
      if (isBallTypeMode(v)) out.ballTypeMode = v;
    } else if (key === 'color' || key === 'bg') {
      if (typeof v === 'string' && HEX_COLOR.test(v)) out[key] = v;
    } else if (typeof def === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[key] = isSliderKey(key) ? clamp(v, RANGES[key][0], RANGES[key][1]) : v;
      }
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') out[key] = v;
    }
  }
  // Each key above was only set after checking its value against that key's type.
  return out as Partial<Config>;
}

function parseJson(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function decodeHashValue(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Initial config source: URL hash `#cfg=` first, then localStorage. */
export function loadSavedConfig(): Partial<Config> | null {
  const hashMatch = /cfg=([^&]*)/.exec(location.hash);
  if (hashMatch?.[1] !== undefined) {
    const parsed = parseJson(decodeHashValue(hashMatch[1]));
    if (isRecord(parsed)) return sanitizeConfig(parsed);
  }
  const parsed = parseJson(readStored());
  if (isRecord(parsed)) return sanitizeConfig(parsed);
  return null;
}

export function saveConfig(config: Config): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    /* storage full or blocked */
  }
  try {
    history.replaceState(null, '', '#cfg=' + encodeURIComponent(JSON.stringify(config)));
  } catch {
    /* ignore */
  }
}

export function shareUrl(config: Config): string {
  return location.origin + location.pathname + '#cfg=' + encodeURIComponent(JSON.stringify(config));
}

export function hasSeenOnboarding(): boolean {
  try {
    return !!localStorage.getItem(ONBOARD_KEY);
  } catch {
    return false;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARD_KEY, '1');
  } catch {
    /* ignore */
  }
}
