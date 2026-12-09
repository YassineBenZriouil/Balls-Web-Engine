import { RANGES, clamp } from '../../config/defaults';
import type { SliderKey } from '../../types/config';

/**
 * Sliders store raw config numbers; some show a different unit. Time scale is stored
 * as 10–200 (percent) but shown and typed as 0.1–2.0 (a multiplier), so a typed value
 * has to be converted back before it is clamped to the raw range.
 */
const SCALE: Partial<Record<SliderKey, number>> = { timeScale: 100 };

export function formatValue(key: SliderKey, raw: number): string {
  const scale = SCALE[key];
  if (scale) return (raw / scale).toFixed(1);
  return String(Math.round(raw));
}

/** Parses a typed value in display units; null when it is not a number. */
export function parseValue(key: SliderKey, text: string): number | null {
  const n = parseFloat(text.replace(/[^0-9.+-]/g, ''));
  if (!Number.isFinite(n)) return null;
  const raw = n * (SCALE[key] ?? 1);
  return clamp(raw, RANGES[key][0], RANGES[key][1]);
}
