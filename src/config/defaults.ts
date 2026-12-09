import type {
  CanvasColors,
  ColorKey,
  Config,
  ConfigKey,
  FollowTheme,
  PhysPreset,
  PhysPresetName,
  Preset,
  PresetName,
  ResolvedTheme,
  SliderKey,
} from '../types/config';

/**
 * Monochrome canvas defaults per theme, taken from the YBZ Design System tokens
 * (YBZ-Design-System/dist/css/tokens.css):
 * - dark:  background --c-surface-1 (dark) #0a0a0a, balls --c-bg (light) #f5f5f7
 * - light: background --c-bg (light) #f5f5f7, balls --c-text-1 (light) #1d1d1f
 * A colour key that "follows the theme" takes its value from here.
 */
export const THEME_CANVAS: Readonly<Record<ResolvedTheme, Readonly<CanvasColors>>> = {
  dark: { color: '#f5f5f7', bg: '#0a0a0a' },
  light: { color: '#1d1d1f', bg: '#f5f5f7' },
};

/** The pre-monochrome defaults. Old saves wrote the whole config, so these values mean "never chosen". */
export const LEGACY_CANVAS: Readonly<CanvasColors> = { color: '#ff5b5b', bg: '#0f1115' };

export const COLOR_KEYS: readonly ColorKey[] = ['color', 'bg'];

/** Both colour keys follow the theme (the default state). */
export const FOLLOW_ALL: Readonly<FollowTheme> = { color: true, bg: true };

/** Writes the theme's colours into every followed key. Explicit (user-picked) colours are kept. */
export function withThemeColors(config: Config, follow: FollowTheme, theme: ResolvedTheme): Config {
  const out = { ...config };
  for (const k of COLOR_KEYS) if (follow[k]) out[k] = THEME_CANVAS[theme][k];
  return out;
}

export const DEFAULTS: Readonly<Config> = {
  count: 80,
  size: 16,
  gravity: 50,
  jiggle: 50,
  bounce: 70,
  friction: 20,
  // Monochrome, dark theme; follows the theme until the user picks a colour (see THEME_CANVAS).
  color: THEME_CANVAS.dark.color,
  rainbow: false,
  bg: THEME_CANVAS.dark.bg,
  grid: false,
  reducedMotion: false,
  highContrast: false,
  theme: 'dark',
  wind: 0,
  turbulence: 0,
  timeScale: 100,
  volume: 0,
  sound: false,
  trails: false,
  sticky: false,
  split: false,
  personality: false,
  massVary: false,
  ballTypeMode: 'normal',
  clickSpawn: false,
  grabThrow: true,
  profiler: false,
};

export const PRESETS: Readonly<Record<PresetName, Preset>> = {
  neon: { count: 120, size: 14, color: '#ff2df7', rainbow: true, bg: '#0a0014', jiggle: 70, bounce: 80, gravity: 60, friction: 10 },
  pastel: { count: 100, size: 22, color: '#ffb3c6', rainbow: true, bg: '#fff6f9', jiggle: 40, bounce: 55, gravity: 35, friction: 30 },
  ocean: { count: 90, size: 18, color: '#38bdf8', rainbow: false, bg: '#062033', jiggle: 30, bounce: 60, gravity: 45, friction: 25 },
  fire: { count: 140, size: 12, color: '#ff7a1a', rainbow: true, bg: '#1c0500', jiggle: 90, bounce: 90, gravity: 75, friction: 5 },
};

export const PRESET_NAMES = Object.keys(PRESETS) as PresetName[];

/** Config-level physics presets (slider values, 0..100 scale). */
export const PHYS_PRESETS: Readonly<Record<PhysPresetName, PhysPreset>> = {
  moon: { gravity: 8, bounce: 75, jiggle: 40, friction: 15, wind: 0, turbulence: 0 },
  slime: { gravity: 30, bounce: 15, jiggle: 95, friction: 60, wind: 0, turbulence: 25 },
  pinball: { gravity: 80, bounce: 95, jiggle: 50, friction: 5, wind: 0, turbulence: 5 },
};

export const LABELS: Readonly<Record<ConfigKey, string>> = {
  count: 'ball count',
  size: 'ball size',
  gravity: 'weight',
  jiggle: 'jiggliness',
  bounce: 'bounciness',
  friction: 'friction',
  color: 'ball color',
  bg: 'background',
  rainbow: 'rainbow',
  grid: 'background grid',
  theme: 'theme',
  reducedMotion: 'reduced motion',
  highContrast: 'high contrast',
  wind: 'wind',
  turbulence: 'turbulence',
  timeScale: 'time scale',
  volume: 'sound volume',
  sound: 'impact sounds',
  trails: 'motion trails',
  sticky: 'sticky surfaces',
  split: 'split and merge',
  personality: 'personality',
  massVary: 'mass variation',
  ballTypeMode: 'ball types',
  clickSpawn: 'click to spawn',
  grabThrow: 'grab and throw',
  profiler: 'profiler',
};

export const RANGES: Readonly<Record<SliderKey, readonly [min: number, max: number]>> = {
  count: [1, 300],
  size: [4, 60],
  gravity: [1, 100],
  jiggle: [0, 100],
  bounce: [0, 100],
  friction: [0, 100],
  wind: [0, 100],
  turbulence: [0, 100],
  timeScale: [10, 200],
  volume: [0, 100],
};

export const SLIDER_KEYS = Object.keys(RANGES) as SliderKey[];

export function isSliderKey(key: string): key is SliderKey {
  return Object.hasOwn(RANGES, key);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
