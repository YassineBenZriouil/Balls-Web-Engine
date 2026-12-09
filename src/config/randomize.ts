/**
 * "Randomize all": a pure, seedable shuffle of every scene and physics setting.
 *
 * Ranges are biased so the result stays watchable (no 300 giant balls, no
 * 0.1x time), colours come from tasteful hue schemes with enough ball/background
 * contrast, and toggles flip with modest probabilities. Accessibility and app
 * settings (theme, reduced motion, high contrast, sound, volume, profiler,
 * grab-and-throw, click-to-spawn) are always carried over from `current`.
 */
import type { BallTypeMode, Config, FollowTheme } from '../types/config';
import type { LayoutName, Obstacle, Pocket, Trampoline } from '../types/engine';
import { RANGES, clamp } from './defaults';

/** Returns a float in [0, 1), like Math.random. */
export type Rng = () => number;

/** Randomized colours count as explicitly chosen: neither key follows the theme. */
export const RANDOM_FOLLOW: Readonly<FollowTheme> = { color: false, bg: false };

/** Ball/background contrast floor (WCAG ratio); a ball must read clearly on its background. */
const MIN_CONTRAST = 4.5;
/** Ball count x size^2 budget: keeps the canvas from filling up (default 80 x 16^2 = 20480). */
const AREA_BUDGET = 24000;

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
 * A ball colour and a background from a random hue scheme (complementary,
 * split-complementary, triadic, analogous or monochrome), on a dark (65%) or
 * light background, with at least MIN_CONTRAST between them.
 */
export function randomPalette(rng: Rng): { color: string; bg: string } {
  for (let attempt = 0; attempt < 12; attempt++) {
    const dark = chance(rng, 0.65);
    const bgHue = uniform(rng, 0, 360);
    const ballHue = bgHue + pick(rng, SCHEMES) + uniform(rng, -12, 12);
    const bg = dark
      ? hslToHex(bgHue, uniform(rng, 25, 65), uniform(rng, 4, 12))
      : hslToHex(bgHue, uniform(rng, 30, 85), uniform(rng, 92, 97));
    const color = dark
      ? hslToHex(ballHue, uniform(rng, 70, 100), uniform(rng, 55, 72))
      : hslToHex(ballHue, uniform(rng, 65, 95), uniform(rng, 32, 46));
    if (contrastRatio(color, bg) >= MIN_CONTRAST) return { color, bg };
  }
  // Fallback: a bright accent on near-black always clears the floor.
  return { color: hslToHex(uniform(rng, 0, 360), 90, 65), bg: '#0a0a0a' };
}

// ---- config ----
const BALL_TYPE_MODES: readonly (readonly [BallTypeMode, number])[] = [
  ['normal', 0.5],
  ['mixed', 0.3],
  ['random', 0.2],
];

/**
 * A new config with every scene/physics setting randomized within its range.
 * Pass a seeded `rng` for reproducible results. `current` is not modified.
 * Pair the result with `RANDOM_FOLLOW` (colours are explicitly chosen).
 */
export function randomizeConfig(current: Readonly<Config>, rng: Rng = Math.random): Config {
  // Count: log-uniform 20..200, so small and large scenes are equally likely.
  const count = inRange('count', Math.exp(uniform(rng, Math.log(20), Math.log(200))));
  // Size: 6..36, capped so count x size^2 stays within the area budget.
  const maxSize = clamp(Math.sqrt(AREA_BUDGET / count), 8, 36);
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
    trails: chance(rng, 0.3),
    grid: chance(rng, 0.2),
  };
}

// ---- world ----
export interface WorldPlan {
  layout: LayoutName;
  trampolines: Trampoline[];
  pockets: Pocket[];
  obstacles: Obstacle[];
}

const LAYOUTS: readonly LayoutName[] = ['circle', 'grid', 'pyramid', 'explosion'];

/**
 * A random spawn layout plus a few bounce pads (1-3, along the lower third),
 * vortices (0-2) and blocks (0-3), all inside a `w` x `h` canvas with a margin.
 */
export function randomizeWorld(w: number, h: number, rng: Rng = Math.random): WorldPlan {
  const m = Math.min(w, h) * 0.06;
  const trampolines: Trampoline[] = [];
  for (let i = int(rng, 1, 3); i > 0; i--) {
    const tw = uniform(rng, Math.min(80, w * 0.2), Math.min(220, w * 0.35));
    const th = uniform(rng, 12, 22);
    trampolines.push({
      x: uniform(rng, m, Math.max(m, w - m - tw)),
      y: uniform(rng, h * 0.62, Math.max(h * 0.62, h - m - th)),
      w: tw,
      h: th,
      power: uniform(rng, 1.4, 2),
    });
  }
  const pockets: Pocket[] = [];
  for (let i = int(rng, 0, 2); i > 0; i--) {
    pockets.push({
      x: uniform(rng, w * 0.2, w * 0.8),
      y: uniform(rng, h * 0.2, h * 0.6),
      strength: uniform(rng, 600, 1100),
      radius: uniform(rng, 70, Math.max(70, Math.min(160, Math.min(w, h) * 0.25))),
    });
  }
  const obstacles: Obstacle[] = [];
  for (let i = int(rng, 0, 3); i > 0; i--) {
    const ow = uniform(rng, 30, Math.max(30, Math.min(110, w * 0.15)));
    const oh = uniform(rng, 30, Math.max(30, Math.min(110, h * 0.15)));
    obstacles.push({
      x: uniform(rng, m, Math.max(m, w - m - ow)),
      y: uniform(rng, h * 0.3, Math.max(h * 0.3, h * 0.6 - oh)),
      w: ow,
      h: oh,
    });
  }
  return { layout: pick(rng, LAYOUTS), trampolines, pockets, obstacles };
}
