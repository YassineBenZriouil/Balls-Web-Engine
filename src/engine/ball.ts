/** Ball sprite drawing: a radial-gradient disc cached per color and radius. */

type Rgb = readonly [number, number, number];

export interface Shades {
  highlight: string;
  base: string;
  shade: string;
}

interface GradientStop {
  offset: number;
  key: keyof Shades;
}

/** Gradient geometry, as fractions of the sprite size (was ball.html's SVG). */
const GRADIENT = {
  cx: 0.35,
  cy: 0.3,
  r: 0.75,
  stops: [
    { offset: 0, key: 'highlight' },
    { offset: 0.55, key: 'base' },
    { offset: 1, key: 'shade' },
  ] satisfies readonly GradientStop[],
} as const;

export function parseColor(hex: string): Rgb {
  const m = hex.replace('#', '');
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  const at = (i: number): number => parseInt(full.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
}

export function mix(hex: string, target: Rgb, t: number): string {
  const c = parseColor(hex);
  const out = c.map((v, i) => Math.round(v + ((target[i] ?? v) - v) * t));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function shades(color: string, hue?: number): Shades {
  if (hue !== undefined) {
    return {
      highlight: `hsl(${hue} 92% 82%)`,
      base: `hsl(${hue} 85% 60%)`,
      shade: `hsl(${hue} 80% 42%)`,
    };
  }
  return {
    highlight: mix(color, [255, 255, 255], 0.55),
    base: color,
    shade: mix(color, [0, 0, 0], 0.35),
  };
}

export function sprite(color: string, r: number, hue?: number): HTMLCanvasElement {
  const cols = shades(color, hue);
  const size = Math.max(2, Math.ceil(r * 2));
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const { cx, cy, r: rad } = GRADIENT;
  const grad = ctx.createRadialGradient(cx * size, cy * size, 0, cx * size, cy * size, rad * size);
  for (const s of GRADIENT.stops) grad.addColorStop(s.offset, cols[s.key]);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r - 0.5, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  return c;
}
