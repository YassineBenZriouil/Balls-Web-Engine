/**
 * "Randomize all": a pure, seedable shuffle of every scene, physics, material
 * and lighting setting.
 *
 * Ranges are biased so the result stays watchable (no 300 giant balls, no
 * 0.1x time, never a pitch-black box), colours come from tasteful hue schemes
 * with enough ball/wall contrast, and toggles flip with modest probabilities.
 * Accessibility and app settings (theme, reduced motion, high contrast, sound,
 * volume, profiler, grab-and-throw, click-to-spawn, shadows, quality) are always
 * carried over from `current`.
 */
import type { BallTypeMode, Config, EnvironmentName, FollowTheme, MaterialName } from '../types/config';
import type { BlockPlan, LayoutName, PadPlan, VortexPlan } from '../types/engine';
import { LIGHTING_PRESETS, RANGES, clamp } from './defaults';

/** Returns a float in [0, 1), like Math.random. */
export type Rng = () => number;

/** Randomized colours count as explicitly chosen: neither key follows the theme. */
export const RANDOM_FOLLOW: Readonly<FollowTheme> = { color: false, bg: false };

/** Ball/background contrast floor (WCAG ratio); a ball must read clearly on its background. */
const MIN_CONTRAST = 4.5;
/**
 * Ball count x size^3 budget (the balls' total volume): keeps a randomized box
 * from filling up. About 0.6 x the default scene (80 x 16^3 = 327680).
 */
const VOLUME_BUDGET = 200000;

// ---- small rng helpers ----
function uniform(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
function int(rng: Rng, min: number, max: number): number {
  return Math.floor(uniform(rng, min, max + 1));
}
function chance(rng: Rng, p: number): boolean {
  return rng() < p;
}
function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
  if (item === undefined) throw new Error('pick from empty list');
  return item;
}
/** Weighted choice; weights need not sum to 1. */
function weighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r < 0) return item;
  }
  const last = items[items.length - 1];
  if (!last) throw new Error('weighted pick from empty list');
  return last[0];
}
/** Clamped and rounded to an integer inside the slider range. */
function inRange(key: keyof typeof RANGES, v: number): number {
  return clamp(Math.round(v), RANGES[key][0], RANGES[key][1]);
}

// ---- colour ----
function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n: number): string => {
    const k = (n + hh / 30) % 12;
    const c = ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}

function luminance(hex: string): number {
  const ch = (i: number): number => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
}

/** WCAG contrast ratio between two `#rrggbb` colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Hue offsets from the background hue to the ball hue. */
const SCHEMES: readonly number[] = [180, 150, 210, 120, 240, 30, -30, 0];

/**
 * A ball colour and a wall paint from a random hue scheme (complementary,
 * split-complementary, triadic, analogous or monochrome), in a dark (65%) or
 * light box, with at least MIN_CONTRAST between them. Dark walls stay above
 * 12% lightness: under the key light anything darker reads as a black void.
 */
export function randomPalette(rng: Rng): { color: string; bg: string } {
  for (let attempt = 0; attempt < 12; attempt++) {
    const dark = chance(rng, 0.65);
    const bgHue = uniform(rng, 0, 360);
    const ballHue = bgHue + pick(rng, SCHEMES) + uniform(rng, -12, 12);
    const bg = dark
      ? hslToHex(bgHue, uniform(rng, 18, 45), uniform(rng, 12, 20))
      : hslToHex(bgHue, uniform(rng, 25, 70), uniform(rng, 86, 95));
    const color = dark
      ? hslToHex(ballHue, uniform(rng, 70, 100), uniform(rng, 55, 72))
      : hslToHex(ballHue, uniform(rng, 65, 95), uniform(rng, 32, 46));
    if (contrastRatio(color, bg) >= MIN_CONTRAST) return { color, bg };
  }
  // Fallback: a bright accent on near-black always clears the floor.
  return { color: hslToHex(uniform(rng, 0, 360), 90, 65), bg: '#1f1f1f' };
}

// ---- config ----
const BALL_TYPE_MODES: readonly (readonly [BallTypeMode, number])[] = [
  ['normal', 0.5],
  ['mixed', 0.3],
  ['random', 0.2],
];

const MATERIAL_WEIGHTS: readonly (readonly [MaterialName, number])[] = [
  ['plastic', 0.24],
  ['rubber', 0.1],
  ['metal', 0.14],
  ['brushed', 0.1],
  ['glass', 0.14],
  ['marble', 0.12],
  ['mixed', 0.16],
];

const ENVIRONMENT_WEIGHTS: readonly (readonly [EnvironmentName, number])[] = [
  ['studio', 0.35],
  ['daylight', 0.25],
  ['dusk', 0.2],
  ['night', 0.2],
];

/**
 * Light settings around an environment's preset. Watchable by construction:
 * the key light never drops below 40 (night 55), the fill never below 20, the
 * light never comes from behind the back wall, and it stays above 12 degrees.
 */
function randomLighting(rng: Rng, environment: EnvironmentName): Pick<Config, 'environment' | 'lightAzimuth' | 'lightElevation' | 'lightIntensity' | 'kelvin' | 'ambient' | 'softness'> {
  const base = LIGHTING_PRESETS[environment];
  const night = environment === 'night';
  return {
    environment,
    lightAzimuth: inRange('lightAzimuth', clamp(base.lightAzimuth + uniform(rng, -45, 45), -80, 80)),
    lightElevation: inRange('lightElevation', clamp(base.lightElevation + uniform(rng, -15, 20), 12, 80)),
    lightIntensity: inRange('lightIntensity', clamp(base.lightIntensity + uniform(rng, -15, 20), night ? 55 : 40, 95)),
    kelvin: Math.round(clamp(base.kelvin + uniform(rng, -900, 900), 2200, 9000) / 100) * 100,
    ambient: inRange('ambient', clamp(base.ambient + uniform(rng, -12, 18), 20, 85)),
    softness: inRange('softness', uniform(rng, 10, 80)),
  };
}

/**
 * A new config with every scene/physics/material/lighting setting randomized within its range.
 * Pass a seeded `rng` for reproducible results. `current` is not modified.
 * Pair the result with `RANDOM_FOLLOW` (colours are explicitly chosen).
 */
export function randomizeConfig(current: Readonly<Config>, rng: Rng = Math.random): Config {
  // Count: log-uniform 20..200, so small and large scenes are equally likely.
  const count = inRange('count', Math.exp(uniform(rng, Math.log(20), Math.log(200))));
  // Size: 6..24, capped so count x size^3 stays within the volume budget.
  const maxSize = clamp(Math.cbrt(VOLUME_BUDGET / count), 8, 24);
  const size = inRange('size', uniform(rng, 6, maxSize));
  const { color, bg } = randomPalette(rng);
  return {
    // Accessibility and app settings are carried over untouched.
    ...current,
    count,
    size,
    gravity: inRange('gravity', uniform(rng, 10, 90)),
    jiggle: inRange('jiggle', uniform(rng, 10, 95)),
    bounce: inRange('bounce', uniform(rng, 25, 95)),
    friction: inRange('friction', uniform(rng, 0, 55)),
    wind: chance(rng, 0.3) ? inRange('wind', uniform(rng, 5, 45)) : 0,
    turbulence: chance(rng, 0.4) ? inRange('turbulence', uniform(rng, 5, 50)) : 0,
    timeScale: inRange('timeScale', uniform(rng, 50, 150)),
    color,
    bg,
    rainbow: chance(rng, 0.4),
    ballTypeMode: weighted(rng, BALL_TYPE_MODES),
    massVary: chance(rng, 0.4),
    personality: chance(rng, 0.4),
    split: chance(rng, 0.2),
    sticky: chance(rng, 0.15),
    grid: chance(rng, 0.15),
    material: weighted(rng, MATERIAL_WEIGHTS),
    ...randomLighting(rng, weighted(rng, ENVIRONMENT_WEIGHTS)),
  };
}

// ---- world ----
export interface WorldPlan {
  layout: LayoutName;
  pads: PadPlan[];
  vortices: VortexPlan[];
  blocks: BlockPlan[];
}

const LAYOUTS: readonly LayoutName[] = ['circle', 'grid', 'pyramid', 'explosion'];

/**
 * A random spawn layout plus a few bounce pads (1-3, on the floor), vortices
 * (0-2, floating in the box) and blocks (0-3, standing on the floor). Positions
 * are box fractions (see `PadPlan`), so the plan fits any box size.
 */
export function randomizeWorld(rng: Rng = Math.random): WorldPlan {
  const pads: PadPlan[] = [];
  for (let i = int(rng, 1, 3); i > 0; i--) {
    pads.push({ u: uniform(rng, 0.15, 0.85), v: uniform(rng, 0.25, 0.75), w: uniform(rng, 0.14, 0.28), d: uniform(rng, 0.2, 0.4), power: uniform(rng, 1.4, 2) });
  }
  const vortices: VortexPlan[] = [];
  for (let i = int(rng, 0, 2); i > 0; i--) {
    vortices.push({ u: uniform(rng, 0.2, 0.8), y: uniform(rng, 0.4, 0.7), v: uniform(rng, 0.3, 0.7), radius: uniform(rng, 0.16, 0.28), strength: uniform(rng, 0.5, 1) });
  }
  const blocks: BlockPlan[] = [];
  for (let i = int(rng, 0, 3); i > 0; i--) {
    blocks.push({ u: uniform(rng, 0.12, 0.88), v: uniform(rng, 0.3, 0.8), w: uniform(rng, 0.06, 0.14), d: uniform(rng, 0.12, 0.3), h: uniform(rng, 0.08, 0.3) });
  }
  return { layout: pick(rng, LAYOUTS), pads, vortices, blocks };
}
