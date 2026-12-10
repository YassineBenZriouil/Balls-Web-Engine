import type { Config, FollowTheme, Theme } from '../types/config';
import { DEFAULTS, ENVIRONMENTS, LEGACY_CANVAS, MATERIALS, QUALITIES, RANGES, clamp, isSliderKey } from './defaults';

export const STORAGE_KEY = 'balls-config';
export const ONBOARD_KEY = 'balls-onboard';

const THEMES: readonly Theme[] = ['auto', 'light', 'dark'];

/** String keys that take one of a fixed set of values. */
type EnumKey = 'theme' | 'ballTypeMode' | 'material' | 'environment' | 'quality';
const ENUMS: Readonly<Record<EnumKey, readonly string[]>> = {
  theme: THEMES,
  ballTypeMode: ['normal', 'mixed', 'random'],
  material: MATERIALS,
  environment: ENVIRONMENTS,
  quality: QUALITIES,
};

function isEnumKey(key: string): key is EnumKey {
  return Object.hasOwn(ENUMS, key);
}
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** A share hash longer than this is ignored (a full config is ~900 characters). */
const MAX_HASH_LENGTH = 4096;

export function isTheme(v: unknown): v is Theme {
  return typeof v === 'string' && (THEMES as readonly string[]).includes(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Keep only the keys of `raw` that are valid config values. Unknown keys (such
 * as `trails` from the 2D version) and wrongly typed values are dropped so they
 * fall back to the defaults; old saves without the 3D keys get their defaults; slider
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
    if (isEnumKey(key)) {
      if (typeof v === 'string' && ENUMS[key].includes(v)) out[key] = v;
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

export interface SavedConfig {
  /** Validated keys only; missing keys fall back to the defaults. */
  config: Partial<Config>;
  /** Which colour keys follow the theme (absent, or a legacy default value). */
  follow: FollowTheme;
  /** True when the config came from a `#cfg=` share link rather than localStorage. */
  fromHash: boolean;
}

/** Splits out the colour keys that should follow the theme. Mutates and returns `config`. */
function extractFollow(config: Partial<Config>): FollowTheme {
  // Old saves stored the old defaults verbatim: those were never chosen by the user.
  const follow: FollowTheme = {
    color: config.color === undefined || config.color.toLowerCase() === LEGACY_CANVAS.color,
    bg: config.bg === undefined || config.bg.toLowerCase() === LEGACY_CANVAS.bg,
  };
  if (follow.color) delete config.color;
  if (follow.bg) delete config.bg;
  return follow;
}

/** Parses a `#cfg=` hash (the current one by default). Returns null when there is none or it is invalid. */
export function readHashConfig(hash: string = location.hash): SavedConfig | null {
  if (hash.length > MAX_HASH_LENGTH) return null;
  const hashMatch = /cfg=([^&]*)/.exec(hash);
  if (hashMatch?.[1] === undefined) return null;
  const parsed = parseJson(decodeHashValue(hashMatch[1]));
  if (!isRecord(parsed)) return null;
  const config = sanitizeConfig(parsed);
  return { config, follow: extractFollow(config), fromHash: true };
}

/** Initial config source: URL hash `#cfg=` first, then localStorage. */
export function loadSaved(): SavedConfig | null {
  const fromHash = readHashConfig();
  if (fromHash) return fromHash;
  const parsed = parseJson(readStored());
  if (!isRecord(parsed)) return null;
  const config = sanitizeConfig(parsed);
  return { config, follow: extractFollow(config), fromHash: false };
}

/** Legacy shape of `loadSaved` (config only, without the follow-theme flags). */
export function loadSavedConfig(): Partial<Config> | null {
  return loadSaved()?.config ?? null;
}

/** The persisted/shared form: colour keys that follow the theme are left out. */
function serialize(config: Config, follow?: FollowTheme): string {
  const out: Partial<Config> = { ...config };
  if (follow?.color) delete out.color;
  if (follow?.bg) delete out.bg;
  return JSON.stringify(out);
}

/**
 * Writes the config to localStorage. The URL is no longer rewritten on every
 * change; if the page was opened from a share link, its `#cfg=` hash is dropped
 * once the visitor changes something, so a reload shows their own config.
 */
export function saveConfig(config: Config, follow?: FollowTheme): void {
  try {
    localStorage.setItem(STORAGE_KEY, serialize(config, follow));
  } catch {
    /* storage full or blocked */
  }
  try {
    if (location.hash.includes('cfg=')) history.replaceState(history.state, '', location.pathname + location.search);
  } catch {
    /* ignore */
  }
}

export function shareUrl(config: Config, follow?: FollowTheme): string {
  return location.origin + location.pathname + '#cfg=' + encodeURIComponent(serialize(config, follow));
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
