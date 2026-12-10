/** User-facing configuration, persisted as JSON under the `balls-config` key. */

import type { BallTypeMode } from './engine';

/**
 * Legacy persisted theme. The UI now owns the theme (localStorage.theme + the
 * `light` class on <html>) and tells the simulation via `setTheme`; this value is
 * still read from old saves but nothing depends on it once `setTheme` is called.
 */
export type Theme = 'auto' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

/** The two scene colour keys that can follow the theme (ball albedo and wall paint). */
export type ColorKey = 'color' | 'bg';
export type CanvasColors = Record<ColorKey, string>;
/** `true` = the key follows the theme's monochrome default; `false` = the user picked it. */
export type FollowTheme = Record<ColorKey, boolean>;

/** Ball surface. `mixed` gives every ball a random one of the others. */
export type MaterialName = 'plastic' | 'rubber' | 'metal' | 'brushed' | 'glass' | 'marble' | 'mixed';
/** A single (non-mixed) ball material. */
export type BallMaterial = Exclude<MaterialName, 'mixed'>;
/** Image-based lighting around the box: what the balls reflect and the overall light. */
export type EnvironmentName = 'studio' | 'daylight' | 'dusk' | 'night';
/** Render quality: pixel-ratio cap, shadow-map size, sphere detail and real glass refraction. */
export type Quality = 'low' | 'medium' | 'high';

export interface Config {
  count: number;
  size: number;
  gravity: number;
  jiggle: number;
  bounce: number;
  friction: number;
  /** Ball albedo (tint for metal and glass). */
  color: string;
  rainbow: boolean;
  /** Wall paint inside the box. */
  bg: string;
  /** Faint measuring grid painted on the box walls. */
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
  sticky: boolean;
  split: boolean;
  personality: boolean;
  massVary: boolean;
  ballTypeMode: BallTypeMode;
  clickSpawn: boolean;
  grabThrow: boolean;
  profiler: boolean;
  material: MaterialName;
  /** Key light direction around the box, degrees (-180..180, 0 = from the viewer). */
  lightAzimuth: number;
  /** Key light height above the floor plane, degrees (5..90). */
  lightElevation: number;
  /** Key light strength, 0..100. */
  lightIntensity: number;
  /** Key light colour temperature in Kelvin. */
  kelvin: number;
  /** Environment (fill) light level, 0..100. */
  ambient: number;
  environment: EnvironmentName;
  /** Shadow softness, i.e. the key light's apparent size, 0..100. */
  softness: number;
  shadows: boolean;
  quality: Quality;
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
  | 'volume'
  | 'lightAzimuth'
  | 'lightElevation'
  | 'lightIntensity'
  | 'kelvin'
  | 'ambient'
  | 'softness';

/** Keys backed by a checkbox. */
export type ToggleKey = {
  [K in ConfigKey]: Config[K] extends boolean ? K : never;
}[ConfigKey];

export type PresetName = 'neon' | 'pastel' | 'ocean' | 'fire';
export type Preset = Partial<Config>;

export type PhysPresetName = 'moon' | 'slime' | 'pinball';
export type { BallTypeMode };
export type PhysPreset = Pick<Config, 'gravity' | 'bounce' | 'jiggle' | 'friction' | 'wind' | 'turbulence'>;

/** The light settings an environment preset sets together. */
export type LightingPreset = Pick<
  Config,
  'environment' | 'lightAzimuth' | 'lightElevation' | 'lightIntensity' | 'kelvin' | 'ambient' | 'softness'
>;
