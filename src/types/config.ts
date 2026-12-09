/** User-facing configuration, persisted as JSON under the `balls-config` key. */

import type { BallTypeMode } from './engine';

/**
 * Legacy persisted theme. The UI now owns the theme (localStorage.theme + the
 * `light` class on <html>) and tells the simulation via `setTheme`; this value is
 * still read from old saves but nothing depends on it once `setTheme` is called.
 */
export type Theme = 'auto' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

/** The two canvas colour keys that can follow the theme. */
export type ColorKey = 'color' | 'bg';
export type CanvasColors = Record<ColorKey, string>;
/** `true` = the key follows the theme's monochrome default; `false` = the user picked it. */
export type FollowTheme = Record<ColorKey, boolean>;

export interface Config {
  count: number;
  size: number;
  gravity: number;
  jiggle: number;
  bounce: number;
  friction: number;
  color: string;
  rainbow: boolean;
  bg: string;
  grid: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  /** Legacy: kept readable for old saves; see `Theme`. */
  theme: Theme;
  wind: number;
  turbulence: number;
  timeScale: number;
  volume: number;
  sound: boolean;
  trails: boolean;
  sticky: boolean;
  split: boolean;
  personality: boolean;
  massVary: boolean;
  ballTypeMode: BallTypeMode;
  clickSpawn: boolean;
  grabThrow: boolean;
  profiler: boolean;
}

export type ConfigKey = keyof Config;

/** Keys whose values are driven by a range slider. */
export type SliderKey =
  | 'count'
  | 'size'
  | 'gravity'
  | 'jiggle'
  | 'bounce'
  | 'friction'
  | 'wind'
  | 'turbulence'
  | 'timeScale'
  | 'volume';

/** Keys backed by a checkbox. */
export type ToggleKey = {
  [K in ConfigKey]: Config[K] extends boolean ? K : never;
}[ConfigKey];

export type PresetName = 'neon' | 'pastel' | 'ocean' | 'fire';
export type Preset = Partial<Config>;

export type PhysPresetName = 'moon' | 'slime' | 'pinball';
export type { BallTypeMode };
export type PhysPreset = Pick<Config, 'gravity' | 'bounce' | 'jiggle' | 'friction' | 'wind' | 'turbulence'>;
