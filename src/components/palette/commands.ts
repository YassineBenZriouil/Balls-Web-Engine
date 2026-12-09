import { DEFAULTS, LABELS, PRESET_NAMES, RANGES, SLIDER_KEYS, clamp } from '../../config/defaults';
import { isTheme } from '../../config/storage';
import type { Simulation } from '../../engine/simulation';
import type { Theme } from '../../types/config';
import type { PaletteCommand } from '../../types/ui';

function themeCommand(sim: Simulation, theme: Theme): PaletteCommand {
  return {
    label: 'Theme: ' + theme,
    keyword: 'theme',
    // An unknown argument (e.g. "theme foo") falls back to this command's own theme.
    run: (v) => {
      sim.change('theme', isTheme(v) ? v : theme);
    },
  };
}

export function buildCommands(sim: Simulation): PaletteCommand[] {
  const toggle = (label: string, keyword: string, key: 'grid' | 'reducedMotion' | 'highContrast' | 'trails' | 'sound' | 'sticky' | 'split'): PaletteCommand => ({
    label,
    keyword,
    run: () => {
      sim.change(key, !sim.getState().config[key]);
    },
  });

  return [
    { label: 'Reset scene', keyword: 'reset', run: sim.reset },
    { label: 'Pause / play', keyword: 'pause', run: sim.togglePause },
    { label: 'HOP all balls', keyword: 'hop', run: sim.hop },
    ...PRESET_NAMES.map((name) => ({ label: 'Preset: ' + name, keyword: name, run: () => { sim.preset(name); } })),
    ...SLIDER_KEYS.map((key) => ({
      label: 'Set ' + LABELS[key] + ' to …',
      keyword: key,
      run: (v: string) => {
        const n = parseFloat(v.replace(/[^0-9.]/g, ''));
        sim.change(key, Number.isFinite(n) ? clamp(n, RANGES[key][0], RANGES[key][1]) : DEFAULTS[key], true);
      },
    })),
    themeCommand(sim, 'light'),
    themeCommand(sim, 'dark'),
    themeCommand(sim, 'auto'),
    { label: 'Rainbow on', keyword: 'rainbow', run: () => { sim.change('rainbow', true); } },
    { label: 'Rainbow off', keyword: 'rainbow', run: () => { sim.change('rainbow', false); } },
    toggle('Toggle grid', 'grid', 'grid'),
    toggle('Toggle reduced motion', 'reduced', 'reducedMotion'),
    toggle('Toggle high contrast', 'contrast', 'highContrast'),
    toggle('Toggle trails', 'trails', 'trails'),
    toggle('Toggle sound', 'sound', 'sound'),
    toggle('Toggle sticky', 'sticky', 'sticky'),
    toggle('Toggle split & merge', 'split', 'split'),
    { label: 'Layout: circle', keyword: 'circle', run: () => { sim.layout('circle'); } },
    { label: 'Layout: grid', keyword: 'grid2', run: () => { sim.layout('grid'); } },
    { label: 'Layout: pyramid', keyword: 'pyramid', run: () => { sim.layout('pyramid'); } },
    { label: 'Layout: explosion', keyword: 'explosion', run: () => { sim.layout('explosion'); } },
    { label: 'Physics: moon', keyword: 'moon', run: () => { sim.physPreset('moon'); } },
    { label: 'Physics: slime', keyword: 'slime', run: () => { sim.physPreset('slime'); } },
    { label: 'Physics: pinball', keyword: 'pinball', run: () => { sim.physPreset('pinball'); } },
    { label: 'Export PNG', keyword: 'export', run: sim.exportPng },
  ];
}

/**
 * Keywords are compared case-insensitively: the query is lowercased, so a
 * camelCase keyword like `timeScale` could never match otherwise.
 */
function keywordIs(c: PaletteCommand, kw: string): boolean {
  return c.keyword.toLowerCase() === kw;
}

/** Commands listed for a query: exact keyword hits first, else label substring matches. */
export function matchCommands(commands: readonly PaletteCommand[], query: string): PaletteCommand[] {
  const qq = query.trim().toLowerCase();
  const kw = qq.split(/\s+/)[0] ?? '';
  const byKeyword = kw ? commands.filter((c) => keywordIs(c, kw)) : [];
  if (byKeyword.length) return byKeyword;
  return commands.filter((c) => c.label.toLowerCase().includes(qq));
}

/** Command chosen on Enter: keyword match, narrowed by the argument when several share it. */
export function pickCommand(commands: readonly PaletteCommand[], kw: string, value: string): PaletteCommand | undefined {
  let list = commands.filter((c) => keywordIs(c, kw));
  if (list.length > 1 && value) {
    const v = value.toLowerCase();
    list = list.filter((c) => c.label.toLowerCase().includes(v));
  }
  return list[0];
}
