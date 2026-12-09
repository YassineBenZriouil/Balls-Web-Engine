import { useEffect, useState, type ReactNode } from 'react';
import { RANGES } from '../../config/defaults';
import { shades } from '../../engine/ball';
import { useSimulation, useUiState } from '../../simulation-context';
import type { BallTypeMode, Config, PhysPresetName, PresetName, SliderKey, Theme, ToggleKey } from '../../types/config';
import type { LayoutName, ToolName } from '../../types/engine';
import { ripple } from './ripple';
import Slider from './Slider';
import { useTip, type TipProps } from './tip';
import Tooltip from './Tooltip';

// ---- icons ----
const ICONS = {
  count: (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <circle cx="6" cy="12" r="2.4" />
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="18" cy="12" r="2.4" />
    </svg>
  ),
  size: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  ),
  color: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12v-1a4 4 0 0 0-4-4H6.5A2.5 2.5 0 0 1 4 8.5 8.9 8.9 0 0 1 12 3z" />
      <circle cx="17" cy="6.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="14" cy="4" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  ),
  ballTypes: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="7" cy="6" r="2.6" />
      <circle cx="17" cy="8" r="2.6" />
      <circle cx="12" cy="17" r="2.6" />
    </svg>
  ),
  wind: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 8h11a3 3 0 1 0-3-3" />
      <path d="M3 12h13a3 3 0 1 1-3 3" />
      <path d="M3 16h6" />
    </svg>
  ),
  turbulence: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 12c2 0 2-6 4-6s2 12 4 12 2-12 4-12 2 6 4 6" />
    </svg>
  ),
  timeScale: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  volume: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  ),
  layout: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="6" cy="6" r="2.4" />
      <circle cx="18" cy="6" r="2.4" />
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="6" cy="18" r="2.4" />
      <circle cx="18" cy="18" r="2.4" />
    </svg>
  ),
  draw: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19l7-7 3 3-7 7-3-3z" />
      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
    </svg>
  ),
  presets: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 3v18" />
      <path d="M5 8h14l-7 6 7 6H5z" />
    </svg>
  ),
  gravity: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 3v12" />
      <path d="M6 11l6 6 6-6" />
    </svg>
  ),
  jiggle: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 12c2 0 2-6 4-6s2 12 4 12 2-12 4-12 2 6 4 6 2-6 2-6" />
    </svg>
  ),
  bounce: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 17c4 0 4-10 8-10s4 10 8 10" />
    </svg>
  ),
  friction: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M5 5v14M19 5v14M5 8h14M5 16h14" />
    </svg>
  ),
  bg: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="3" />
    </svg>
  ),
  theme: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
    </svg>
  ),
} as const;

// ---- field definitions ----
interface SliderDef {
  key: SliderKey;
  id: string;
  label: string;
  tip: string;
  icon: ReactNode;
}

const SLIDERS: Readonly<Record<SliderKey, SliderDef>> = {
  count: { key: 'count', id: 'count', label: 'Ball count', icon: ICONS.count, tip: 'How many balls are bouncing. Use [ and ] on the keyboard to change quickly.' },
  size: { key: 'size', id: 'size', label: 'Ball size', icon: ICONS.size, tip: 'Radius of every ball in pixels. Double-click the number to type an exact value.' },
  wind: { key: 'wind', id: 'wind', label: 'Wind', icon: ICONS.wind, tip: 'Horizontal wind pushing all balls.' },
  turbulence: { key: 'turbulence', id: 'turbulence', label: 'Turbulence', icon: ICONS.turbulence, tip: 'Noise field that makes motion lively and non-uniform.' },
  timeScale: { key: 'timeScale', id: 'timescale', label: 'Time scale', icon: ICONS.timeScale, tip: 'Slow motion to study big bounces, or speed up the chaos.' },
  volume: { key: 'volume', id: 'volume', label: 'Volume', icon: ICONS.volume, tip: 'Sound effects from impacts (via WebAudio, no assets).' },
  gravity: { key: 'gravity', id: 'gravity', label: 'Weight (gravity)', icon: ICONS.gravity, tip: 'Weight = how strongly gravity pulls the balls down.' },
  jiggle: { key: 'jiggle', id: 'jiggle', label: 'Jiggliness', icon: ICONS.jiggle, tip: 'How wobbly and squishy the balls are when they bounce.' },
  bounce: { key: 'bounce', id: 'bounce', label: 'Bounciness', icon: ICONS.bounce, tip: 'How high the balls rebound off the floor and each other.' },
  friction: { key: 'friction', id: 'friction', label: 'Friction', icon: ICONS.friction, tip: 'Grip between balls. Higher stops touching balls from sliding around.' },
};

function formatSlider(key: SliderKey): (v: number) => string {
  if (key === 'timeScale') return (v) => (v / 100).toFixed(1);
  return (v) => String(Math.round(v));
}

interface CheckDef {
  key: ToggleKey;
  id: string;
  label: string;
  tip: string;
}

const CHECKS = {
  rainbow: { key: 'rainbow', id: 'c-rainbow', label: 'Rainbow balls', tip: 'Give every ball its own random color.' },
  massVary: { key: 'massVary', id: 'c-massvary', label: 'Vary mass', tip: "Randomize each ball's mass so small ones can crush big ones." },
  personality: { key: 'personality', id: 'c-personality', label: 'Personality', tip: 'Per-ball spin and wobble so no two behave identically.' },
  split: { key: 'split', id: 'c-split', label: 'Split & merge', tip: 'A ball hitting hard enough splits into two; gentle balls merge back.' },
  sound: { key: 'sound', id: 'c-sound', label: 'Impact sounds', tip: 'Soft, pitch-scaled thumps when balls hit hard.' },
  trails: { key: 'trails', id: 'c-trails', label: 'Motion trails', tip: 'Fading trails behind fast-moving balls.' },
  sticky: { key: 'sticky', id: 'c-sticky', label: 'Sticky surfaces', tip: 'Balls that touch the floor or each other stick together.' },
  clickSpawn: { key: 'clickSpawn', id: 'c-click', label: 'Click to spawn', tip: 'Click empty space to drop a ball, right-click a ball to delete it.' },
  grabThrow: { key: 'grabThrow', id: 'c-grab', label: 'Grab & throw', tip: 'Grab any ball, drag it around, release to fling it.' },
  profiler: { key: 'profiler', id: 'c-profiler', label: 'Profiler', tip: 'Show a live physics vs render timing breakdown.' },
  grid: { key: 'grid', id: 'c-grid', label: 'Show grid', tip: 'Draw a faint grid over the scene.' },
  reducedMotion: { key: 'reducedMotion', id: 'c-reduced', label: 'Reduced motion', tip: 'Calm the motion down for comfort and accessibility.' },
  highContrast: { key: 'highContrast', id: 'c-contrast', label: 'High contrast', tip: 'Stronger borders and text for high contrast.' },
} as const satisfies Readonly<Record<string, CheckDef>>;

const BALL_SWATCHES = ['#ff5b5b', '#38bdf8', '#22c55e', '#facc15', '#a855f7', '#ff7a1a'] as const;
const BG_SWATCHES = ['#0f1115', '#1a1f2b', '#062033', '#fff6f9', '#f4f6fa'] as const;

const PRESET_BUTTONS: readonly [PresetName, string][] = [
  ['neon', 'Neon'],
  ['pastel', 'Pastel'],
  ['ocean', 'Ocean'],
  ['fire', 'Fire'],
];

type SectionId = 'balls' | 'world' | 'tools' | 'export' | 'physics' | 'appearance' | 'a11y';

function colorPreview(color: string, rainbow: boolean): string {
  if (rainbow) return 'conic-gradient(#ff5b5b, #facc15, #22c55e, #38bdf8, #a855f7, #ff5b5b)';
  const cols = shades(color);
  return 'radial-gradient(circle at 35% 30%, ' + cols.highlight + ' 0%, ' + cols.base + ' 55%, ' + cols.shade + ' 100%)';
}

// ---- small building blocks ----
interface SectionProps {
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function Section({ title, open, onToggle, children }: SectionProps) {
  return (
    <section className={open ? 'section open' : 'section'}>
      <h3 className="section-head" onClick={onToggle}>
        <span className="chev">&#9662;</span> {title}
      </h3>
      <div className="section-body">{children}</div>
    </section>
  );
}

interface CheckFieldProps {
  def: CheckDef;
  config: Readonly<Config>;
  tipProps: (text: string) => TipProps;
  onChange: (key: ToggleKey, value: boolean) => void;
}

function CheckField({ def, config, tipProps, onChange }: CheckFieldProps) {
  return (
    <label className="field check" {...tipProps(def.tip)}>
      <span>{def.label}</span>
      <input
        type="checkbox"
        id={def.id}
        checked={config[def.key]}
        onChange={(e) => {
          onChange(def.key, e.target.checked);
        }}
      />
    </label>
  );
}

interface SegOption<V extends string> {
  value: V;
  label: string;
}

interface SegProps<V extends string> {
  id: string;
  cols: 3 | 4;
  /** Name of the data attribute the original markup carried (data-type, data-tool, …). */
  dataAttr: string;
  options: readonly SegOption<V>[];
  active: V | null;
  onPick: (v: V) => void;
}

function Seg<V extends string>({ id, cols, dataAttr, options, active, onPick }: SegProps<V>) {
  return (
    <div className={'seg seg-' + String(cols)} id={id}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          {...{ ['data-' + dataAttr]: o.value }}
          className={o.value === active ? 'active' : undefined}
          onClick={() => {
            onPick(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---- panel ----
export default function Controls({ activeTool }: { activeTool: ToolName | null }) {
  const sim = useSimulation();
  const { config, paused } = useUiState();
  const { tip, tipProps } = useTip();
  const [collapsed, setCollapsed] = useState(false);
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    balls: true,
    world: true,
    tools: true,
    export: true,
    physics: true,
    appearance: true,
    a11y: true,
  });
  // Layout and physics-preset buttons stay highlighted after a click.
  const [layout, setLayout] = useState<LayoutName | null>(null);
  const [physPreset, setPhysPreset] = useState<PhysPresetName | null>(null);
  const [shiftHeld, setShiftHeld] = useState(false);

  // Shift = fine tuning for every slider.
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.key === 'Shift') setShiftHeld(true);
    };
    const up = (e: KeyboardEvent): void => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const step = shiftHeld ? 0.2 : 1;

  const sectionProps = (id: SectionId) => ({
    open: openSections[id],
    onToggle: () => {
      setOpenSections((s) => ({ ...s, [id]: !s[id] }));
    },
  });

  const onSlider = (key: SliderKey, value: number, forceHistory?: boolean): void => {
    sim.change(key, value, forceHistory);
  };
  const onToggle = (key: ToggleKey, value: boolean): void => {
    sim.change(key, value);
  };

  const slider = (key: SliderKey) => {
    const def = SLIDERS[key];
    const [min, max] = RANGES[key];
    return (
      <Slider
        configKey={key}
        id={def.id}
        label={def.label}
        icon={def.icon}
        min={min}
        max={max}
        step={step}
        value={config[key]}
        format={formatSlider(key)}
        tipProps={tipProps(def.tip)}
        onChange={onSlider}
        onCommit={sim.commit}
        onReset={sim.resetOne}
      />
    );
  };

  const check = (def: CheckDef) => <CheckField def={def} config={config} tipProps={tipProps} onChange={onToggle} />;

  return (
    <aside id="controls-mount" className={collapsed ? 'sheet-collapsed' : undefined}>
      <div className="controls">
        <div
          className="sheet-handle"
          onClick={() => {
            setCollapsed((c) => !c);
          }}
        />
        <h2>Controls</h2>

        <div className="btn-row">
          <button
            type="button"
            id="btn-reset"
            className="primary"
            onClick={(e) => {
              ripple(e);
              sim.reset();
            }}
          >
            Reset
          </button>
          <button
            type="button"
            id="btn-pause"
            onClick={(e) => {
              ripple(e);
              sim.togglePause();
            }}
          >
            {paused ? 'Play' : 'Pause'}
          </button>
          <button
            type="button"
            id="btn-hop"
            onClick={(e) => {
              ripple(e);
              sim.hop();
            }}
          >
            HOP!
          </button>
        </div>

        <div className="preset-row">
          {PRESET_BUTTONS.map(([name, label]) => (
            <button
              key={name}
              type="button"
              data-preset={name}
              onClick={() => {
                sim.preset(name);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <Section title="Balls" {...sectionProps('balls')}>
          {slider('count')}
          {slider('size')}

          <label className="field" {...tipProps('Fill color of the balls. (Deselect Rainbow to use this.)')}>
            <span className="label">
              {ICONS.color}Ball color
            </span>
            <button
              type="button"
              className="reset-val"
              data-key="color"
              title="Reset to default"
              onClick={() => {
                sim.resetOne('color');
              }}
            >
              &#8635;
            </button>
            <span
              className="ball-preview"
              id="color-preview"
              title="Ball color preview"
              style={{ background: colorPreview(config.color, config.rainbow) }}
            />
            <input
              type="color"
              id="c-color"
              value={config.color}
              onChange={(e) => {
                sim.change('color', e.target.value);
              }}
            />
            <span className="swatches">
              {BALL_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="swatch"
                  data-key="color"
                  data-color={c}
                  title={c}
                  onClick={() => {
                    sim.change('color', c);
                  }}
                />
              ))}
            </span>
          </label>

          {check(CHECKS.rainbow)}

          <div className="field" {...tipProps('Ball behaviour mix. Mixed = even spread, Random = chaos.')}>
            <span className="label">
              {ICONS.ballTypes}Ball types
            </span>
            <Seg<BallTypeMode>
              id="c-balltype"
              cols={3}
              dataAttr="type"
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'mixed', label: 'Mixed' },
                { value: 'random', label: 'Random' },
              ]}
              active={config.ballTypeMode}
              onPick={(v) => {
                sim.change('ballTypeMode', v);
              }}
            />
          </div>

          {check(CHECKS.massVary)}
          {check(CHECKS.personality)}
          {check(CHECKS.split)}
        </Section>

        <Section title="World" {...sectionProps('world')}>
          {slider('wind')}
          {slider('turbulence')}
          {slider('timeScale')}
          {slider('volume')}
          {check(CHECKS.sound)}
          {check(CHECKS.trails)}
          {check(CHECKS.sticky)}
        </Section>

        <Section title="Scene tools" {...sectionProps('tools')}>
          <div className="field" {...tipProps('Arrange all balls into a new layout.')}>
            <span className="label">
              {ICONS.layout}Layout
            </span>
            <Seg<LayoutName>
              id="c-layout"
              cols={4}
              dataAttr="layout"
              options={[
                { value: 'circle', label: 'Circle' },
                { value: 'grid', label: 'Grid' },
                { value: 'pyramid', label: 'Pyramid' },
                { value: 'explosion', label: 'Boom' },
              ]}
              active={layout}
              onPick={(v) => {
                setLayout(v);
                sim.layout(v);
              }}
            />
          </div>

          <div className="field" {...tipProps('Pick a tool, then drag on the canvas. Right-click a shape to delete it.')}>
            <span className="label">
              {ICONS.draw}Draw
            </span>
            <Seg<ToolName>
              id="c-tool"
              cols={3}
              dataAttr="tool"
              options={[
                { value: 'trampoline', label: 'Bounce pad' },
                { value: 'pocket', label: 'Vortex' },
                { value: 'obstacle', label: 'Block' },
              ]}
              active={activeTool}
              onPick={sim.setTool}
            />
          </div>

          <button
            type="button"
            id="btn-clearworld"
            className="wide"
            onClick={(e) => {
              ripple(e);
              sim.clearWorld();
            }}
          >
            Clear drawn objects
          </button>

          {check(CHECKS.clickSpawn)}
          {check(CHECKS.grabThrow)}
        </Section>

        <Section title="Export & profile" {...sectionProps('export')}>
          <div className="field" {...tipProps('Instant physics engine profiles.')}>
            <span className="label">
              {ICONS.presets}Presets
            </span>
            <Seg<PhysPresetName>
              id="c-physpreset"
              cols={3}
              dataAttr="physpreset"
              options={[
                { value: 'moon', label: 'Moon' },
                { value: 'slime', label: 'Slime' },
                { value: 'pinball', label: 'Pinball' },
              ]}
              active={physPreset}
              onPick={(v) => {
                setPhysPreset(v);
                sim.physPreset(v);
              }}
            />
          </div>

          <div className="btn-row">
            <button
              type="button"
              id="btn-export"
              onClick={(e) => {
                ripple(e);
                sim.exportPng();
              }}
            >
              Export PNG
            </button>
            <button
              type="button"
              id="btn-slowhop"
              className="wide"
              onClick={(e) => {
                ripple(e);
                sim.slowHop();
              }}
            >
              Slow-mo HOP!
            </button>
          </div>

          {check(CHECKS.profiler)}
        </Section>

        <Section title="Physics" {...sectionProps('physics')}>
          {slider('gravity')}
          {slider('jiggle')}
          {slider('bounce')}
          {slider('friction')}
        </Section>

        <Section title="Appearance" {...sectionProps('appearance')}>
          <label className="field" {...tipProps('Scene background color.')}>
            <span className="label">
              {ICONS.bg}Background
            </span>
            <button
              type="button"
              className="reset-val"
              data-key="bg"
              title="Reset to default"
              onClick={() => {
                sim.resetOne('bg');
              }}
            >
              &#8635;
            </button>
            <input
              type="color"
              id="c-bg"
              value={config.bg}
              onChange={(e) => {
                sim.change('bg', e.target.value);
              }}
            />
            <span className="swatches">
              {BG_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="swatch"
                  data-key="bg"
                  data-color={c}
                  title={c}
                  onClick={() => {
                    sim.change('bg', c);
                  }}
                />
              ))}
            </span>
          </label>

          {check(CHECKS.grid)}

          <div className="field" {...tipProps('Panel theme. Auto follows your operating system.')}>
            <span className="label">
              {ICONS.theme}Theme
            </span>
            <Seg<Theme>
              id="c-theme"
              cols={3}
              dataAttr="theme"
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
              active={config.theme}
              onPick={(v) => {
                sim.change('theme', v);
              }}
            />
          </div>
        </Section>

        <Section title="Accessibility" {...sectionProps('a11y')}>
          {check(CHECKS.reducedMotion)}
          {check(CHECKS.highContrast)}
        </Section>

        <button
          type="button"
          id="btn-copy"
          className="wide"
          onClick={(e) => {
            ripple(e);
            sim.copyLink();
          }}
        >
          Copy share link
        </button>
      </div>
      <Tooltip tip={tip} />
    </aside>
  );
}
