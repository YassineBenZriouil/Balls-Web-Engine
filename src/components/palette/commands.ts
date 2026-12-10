import { DEFAULTS, ENVIRONMENTS, LABELS, MATERIALS, PRESET_NAMES, QUALITIES, SLIDER_KEYS } from '../../config/defaults';
import type { Simulation } from '../../engine/simulation';
import type { PaletteCommand } from '../../types/ui';
import { parseValue } from '../controls/units';
import { parseThemeChoice, setThemeChoice, type ThemeChoice } from '../theme/theme';

/** A command may answer to several keywords, space-separated; the first is the one shown. */
const RANDOM_KEYWORDS = 'randomize random surprise shuffle dice';

/** The UI theme lives in localStorage.theme (see theme.ts), not in the simulation config. */
function themeCommand(theme: ThemeChoice): PaletteCommand {
  return {
    label: 'Theme: ' + (theme === 'system' ? 'auto' : theme),
    keyword: 'theme',
    // An unknown argument (e.g. "theme foo") falls back to this command's own theme.
    run: (v) => {
      setThemeChoice(parseThemeChoice(v) ?? theme);
    },
  };
}

export function buildCommands(sim: Simulation): PaletteCommand[] {
  const toggle = (label: string, keyword: string, key: 'grid' | 'reducedMotion' | 'highContrast' | 'shadows' | 'sound' | 'sticky' | 'split'): PaletteCommand => ({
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
      // Typed in display units (time scale 0.1–2.0), like the slider readouts.
      run: (v: string) => {
        sim.change(key, parseValue(key, v) ?? DEFAULTS[key], true);
      },
    })),
    themeCommand('light'),
    themeCommand('dark'),
    themeCommand('system'),
    { label: 'Rainbow on', keyword: 'rainbow', run: () => { sim.change('rainbow', true); } },
    { label: 'Rainbow off', keyword: 'rainbow', run: () => { sim.change('rainbow', false); } },
    toggle('Toggle wall grid', 'grid', 'grid'),
    toggle('Toggle reduced motion', 'reduced', 'reducedMotion'),
    toggle('Toggle high contrast', 'contrast', 'highContrast'),
    toggle('Toggle shadows', 'shadows', 'shadows'),
    ...ENVIRONMENTS.map((name) => ({
      label: 'Lighting: ' + name,
      keyword: name + ' lighting light environment',
      run: () => {
        sim.lighting(name);
      },
    })),
    ...MATERIALS.map((name) => ({
      label: 'Material: ' + (name === 'metal' ? 'chrome' : name),
      keyword: (name === 'metal' ? 'chrome metal' : name) + ' material',
      run: () => {
        sim.change('material', name);
      },
    })),
    ...QUALITIES.map((q) => ({
      label: 'Quality: ' + q,
      keyword: 'quality',
      run: () => {
        sim.change('quality', q);
      },
    })),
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
    { label: 'Copy share link', keyword: 'share', run: sim.copyLink },
    { label: 'Slow-motion hop', keyword: 'slowmo', run: sim.slowHop },
    { label: 'Randomize everything', keyword: RANDOM_KEYWORDS, run: () => { sim.randomize({ world: true }); } },
    { label: 'Randomize settings only', keyword: RANDOM_KEYWORDS, run: () => { sim.randomize(); } },
    { label: 'Undo', keyword: 'undo', run: sim.undo },
    { label: 'Redo', keyword: 'redo', run: sim.redo },
  ];
}

/**
 * Keywords are compared case-insensitively: the query is lowercased, so a
 * camelCase keyword like `timeScale` could never match otherwise.
 */
function keywordIs(c: PaletteCommand, kw: string): boolean {
  return c.keyword.toLowerCase().split(' ').includes(kw);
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
