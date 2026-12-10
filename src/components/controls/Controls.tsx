import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DEFAULTS, RANGES } from '../../config/defaults';
import { useSimulation, useUiState } from '../../simulation-context';
import type { BallTypeMode, ColorKey, EnvironmentName, MaterialName, PhysPresetName, PresetName, Quality, SliderKey, ToggleKey } from '../../types/config';
import type { LayoutName, ToolName } from '../../types/engine';
import Icon, { type IconName } from '../icons/Icon';
import LightPad from './LightPad';
import ResetButton from './ResetButton';
import Sheet from './Sheet';
import Slider from './Slider';
import { useTip, type TipProps } from './tip';
import Tooltip from './Tooltip';

// ---- field definitions ----
interface SliderDef {
  id: string;
  label: string;
  tip: string;
  icon: IconName;
}

const SLIDERS: Readonly<Record<SliderKey, SliderDef>> = {
  count: { id: 'count', label: 'Ball count', icon: 'count', tip: 'How many balls are bouncing. [ and ] change it by 10.' },
  size: { id: 'size', label: 'Ball size', icon: 'size', tip: 'Ball radius. Very large balls in a full box are capped so they still fit. Click the number to type a value.' },
  wind: { id: 'wind', label: 'Wind', icon: 'wind', tip: 'Horizontal wind pushing all balls.' },
  turbulence: { id: 'turbulence', label: 'Turbulence', icon: 'turbulence', tip: 'A noise field that makes the motion lively and uneven.' },
  timeScale: { id: 'timescale', label: 'Time scale', icon: 'timeScale', tip: 'Slow motion below 1.0, fast forward above it (0.1 to 2.0).' },
  volume: { id: 'volume', label: 'Volume', icon: 'volume', tip: 'Loudness of the impact sounds.' },
  gravity: { id: 'gravity', label: 'Gravity', icon: 'gravity', tip: 'How strongly gravity pulls the balls down.' },
  jiggle: { id: 'jiggle', label: 'Jiggle', icon: 'jiggle', tip: 'Small random kicks, so the pile never quite settles.' },
  bounce: { id: 'bounce', label: 'Bounce', icon: 'bounce', tip: 'How high the balls rebound off the floor and each other.' },
  friction: { id: 'friction', label: 'Friction', icon: 'friction', tip: 'Grip between balls and walls. Higher makes balls roll instead of slide.' },
  lightAzimuth: { id: 'azimuth', label: 'Direction', icon: 'azimuth', tip: 'Where the key light stands around the box. 0° is behind you, at the glass.' },
  lightElevation: { id: 'elevation', label: 'Height', icon: 'elevation', tip: 'How high the key light hangs. Low light gives long shadows.' },
  lightIntensity: { id: 'intensity', label: 'Intensity', icon: 'intensity', tip: 'Strength of the key light.' },
  kelvin: { id: 'kelvin', label: 'Temperature', icon: 'kelvin', tip: 'Colour of the key light: 2000 K is candle-warm, 6500 K is daylight, 10000 K is cool blue sky.' },
  ambient: { id: 'ambient', label: 'Ambient', icon: 'ambient', tip: 'Soft fill light from the environment, which also sets how bright the reflections are.' },
  softness: { id: 'softness', label: 'Shadow softness', icon: 'softness', tip: 'Size of the key light: a small light casts crisp shadows, a large one soft ones.' },
};

interface CheckDef {
  key: ToggleKey;
  id: string;
  label: string;
  tip: string;
}

const CHECKS = {
  rainbow: { key: 'rainbow', id: 'c-rainbow', label: 'Rainbow balls', tip: 'Give every ball its own random colour.' },
  massVary: { key: 'massVary', id: 'c-massvary', label: 'Vary mass', tip: "Randomise each ball's mass so small ones can push big ones." },
  personality: { key: 'personality', id: 'c-personality', label: 'Personality', tip: 'Per-ball spin and wobble, so no two behave the same.' },
  split: { key: 'split', id: 'c-split', label: 'Split and merge', tip: 'A hard hit splits a ball in two; gentle touches merge them back.' },
  sound: { key: 'sound', id: 'c-sound', label: 'Impact sounds', tip: 'Soft, pitch-scaled thumps when balls hit hard.' },
  sticky: { key: 'sticky', id: 'c-sticky', label: 'Sticky surfaces', tip: 'Balls that touch the floor or each other stick together.' },
  clickSpawn: { key: 'clickSpawn', id: 'c-click', label: 'Click to spawn', tip: 'Click empty space to drop a ball; right-click a ball to delete it.' },
  grabThrow: { key: 'grabThrow', id: 'c-grab', label: 'Grab and throw', tip: 'Grab a ball, drag it around and let go to fling it.' },
  profiler: { key: 'profiler', id: 'c-profiler', label: 'Profiler', tip: 'Show live physics and render timings over the scene.' },
  grid: { key: 'grid', id: 'c-grid', label: 'Wall grid', tip: 'Paint a faint 10 cm grid on the inside of the box.' },
  shadows: { key: 'shadows', id: 'c-shadows', label: 'Real-time shadows', tip: 'Shadows cast by the key light. Contact shading under the balls stays on.' },
  reducedMotion: { key: 'reducedMotion', id: 'c-reduced', label: 'Reduced motion', tip: 'Calm the simulation and the interface down.' },
  highContrast: { key: 'highContrast', id: 'c-contrast', label: 'High contrast', tip: 'Stronger edges and labels across the interface.' },
} as const satisfies Readonly<Record<string, CheckDef>>;

// Swatches show their own colour: the canvas is the user's, so it may be any colour.
const BALL_SWATCHES = ['#f5f5f7', '#8a8a8a', '#1d1d1f', '#ff5b5b', '#38bdf8', '#22c55e', '#facc15'] as const;
const BG_SWATCHES = ['#2a2a2a', '#111111', '#8a8a8a', '#f5f5f7', '#d8d2c4', '#1a2433'] as const;

const MATERIAL_BUTTONS: readonly [MaterialName, string][] = [
  ['plastic', 'Plastic'],
  ['rubber', 'Rubber'],
  ['metal', 'Chrome'],
  ['brushed', 'Brushed'],
  ['glass', 'Glass'],
  ['marble', 'Marble'],
  ['mixed', 'Mixed'],
];

const ENVIRONMENT_BUTTONS: readonly [EnvironmentName, string][] = [
  ['studio', 'Studio'],
  ['daylight', 'Daylight'],
  ['dusk', 'Dusk'],
  ['night', 'Night'],
];

const QUALITY_BUTTONS: readonly [Quality, string][] = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
];

const PRESET_BUTTONS: readonly [PresetName, string][] = [
  ['neon', 'Neon'],
  ['pastel', 'Pastel'],
  ['ocean', 'Ocean'],
  ['fire', 'Fire'],
];

const LAYOUTS: readonly [LayoutName, string][] = [
  ['circle', 'Circle'],
  ['grid', 'Grid'],
  ['pyramid', 'Pyramid'],
  ['explosion', 'Burst'],
];

const PHYS_PRESETS: readonly [PhysPresetName, string][] = [
  ['moon', 'Moon'],
  ['slime', 'Slime'],
  ['pinball', 'Pinball'],
];

// ---- collapsible sections (open state survives a reload) ----
type SectionId = 'balls' | 'material' | 'lighting' | 'physics' | 'world' | 'tools' | 'appearance' | 'export' | 'a11y';
const SECTIONS_KEY = 'balls-sections';
const DEFAULT_OPEN: Readonly<Record<SectionId, boolean>> = {
  balls: true,
  material: true,
  lighting: true,
  physics: false,
  world: false,
  tools: true,
  appearance: false,
  export: false,
  a11y: false,
};

function readSections(): Record<SectionId, boolean> {
  const out = { ...DEFAULT_OPEN };
  try {
    const raw = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? 'null') as unknown;
    if (typeof raw === 'object' && raw !== null) {
      for (const id of Object.keys(out) as SectionId[]) {
        const v = (raw as Record<string, unknown>)[id];
        if (typeof v === 'boolean') out[id] = v;
      }
    }
  } catch {
    /* ignore: defaults */
  }
  return out;
}

interface SectionProps {
  id: SectionId;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function Section({ id, title, open, onToggle, children }: SectionProps) {
  const bodyId = 'section-' + id;
  return (
    <section className="border-t border-balls-edge" data-section={id}>
      <h3>
        <button
          type="button"
          className="flex min-h-touch-target-min w-full items-center justify-between px-5 text-label uppercase text-balls-label transition-colors duration-(--ybz-motion-duration-hover) hover:text-text-primary"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          {title}
          <Icon
            name="chevron"
            className={
              'size-icon-sm text-text-ghost transition-transform duration-(--ybz-motion-duration-tab) ' + (open ? '' : '-rotate-90')
            }
          />
        </button>
      </h3>
      <div id={bodyId} hidden={!open} className="flex flex-col gap-2 px-5 pt-1 pb-4">
        {children}
      </div>
    </section>
  );
}

function CheckField({ def, checked, tipProps, onChange }: { def: CheckDef; checked: boolean; tipProps: TipProps; onChange: (key: ToggleKey, value: boolean) => void }) {
  return (
    <label className="balls-check" {...tipProps}>
      <input
        type="checkbox"
        id={def.id}
        className="peer sr-only"
        checked={checked}
        onChange={(e) => {
          onChange(def.key, e.target.checked);
        }}
      />
      <span className="balls-check-box">
        <Icon name="check" />
      </span>
      {def.label}
    </label>
  );
}

/** A mode picker (segmented control). Every option is a state, never a one-off action. */
function Seg<V extends string>({ id, label, options, active, onPick }: { id: string; label: string; options: readonly [V, string][]; active: V | null; onPick: (v: V) => void }) {
  return (
    <div className="balls-seg" id={id} role="group" aria-label={label}>
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === active}
          onClick={() => {
            onPick(value);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** A wrapping grid of mutually exclusive choices (materials): same states as Seg, more options. */
function ChoiceGrid<V extends string>({ id, label, options, active, onPick }: { id: string; label: string; options: readonly [V, string][]; active: V; onPick: (v: V) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1.5" id={id} role="group" aria-label={label}>
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          className="balls-btn px-1"
          aria-pressed={value === active}
          onClick={() => {
            onPick(value);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** A row of one-off actions (layouts, physics presets, colour presets). */
function ActionRow<V extends string>({ label, options, onPick, cols }: { label: string; options: readonly [V, string][]; onPick: (v: V) => void; cols: 3 | 4 }) {
  return (
    <div className={cols === 4 ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-3 gap-1.5'} role="group" aria-label={label}>
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          className="balls-btn px-1"
          onClick={() => {
            onPick(value);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function FieldLabel({ htmlFor, icon, children }: { htmlFor?: string; icon: IconName; children: ReactNode }) {
  const inner = (
    <>
      <Icon name={icon} />
      {children}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} className="balls-label mr-auto">
      {inner}
    </label>
  ) : (
    <span className="balls-label mr-auto">{inner}</span>
  );
}

interface ColorFieldProps {
  colorKey: ColorKey;
  inputId: string;
  label: string;
  icon: IconName;
  value: string;
  swatches: readonly string[];
  changed: boolean;
  dimmed?: boolean;
  tipProps: TipProps;
}

function ColorField({ colorKey, inputId, label, icon, value, swatches, changed, dimmed = false, tipProps }: ColorFieldProps) {
  const sim = useSimulation();
  const current = value.toLowerCase();
  return (
    <div className="flex flex-col gap-2 py-1" {...tipProps}>
      <div className="flex items-center gap-1">
        <FieldLabel htmlFor={inputId} icon={icon}>
          {label}
        </FieldLabel>
        <ResetButton
          label={label}
          hidden={!changed}
          onReset={() => {
            sim.resetOne(colorKey);
          }}
        />
      </div>
      <div className={'flex items-center gap-2 ' + (dimmed ? 'opacity-40' : '')}>
        <input
          type="color"
          id={inputId}
          className="balls-color-well"
          value={value}
          onChange={(e) => {
            sim.change(colorKey, e.target.value);
          }}
        />
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label + ' swatches'}>
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              className="balls-swatch"
              style={{ '--swatch': c } as CSSProperties}
              title={c}
              aria-label={`${label} ${c}`}
              aria-pressed={current === c}
              onClick={() => {
                sim.change(colorKey, c);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ---- panel ----
export default function Controls() {
  const sim = useSimulation();
  const { config, paused, tool, hint, follow } = useUiState();
  const { tip, tipProps } = useTip();
  const [openSections, setOpenSections] = useState(readSections);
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

  useEffect(() => {
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(openSections));
    } catch {
      /* ignore */
    }
  }, [openSections]);

  const step = shiftHeld ? 0.2 : 1;

  const section = (id: SectionId, title: string, children: ReactNode) => (
    <Section
      id={id}
      title={title}
      open={openSections[id]}
      onToggle={() => {
        setOpenSections((s) => ({ ...s, [id]: !s[id] }));
      }}
    >
      {children}
    </Section>
  );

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
        changed={config[key] !== DEFAULTS[key]}
        tipProps={tipProps(def.tip)}
        onChange={sim.change}
        onCommit={sim.commit}
        onReset={sim.resetOne}
      />
    );
  };

  const check = (def: CheckDef) => <CheckField def={def} checked={config[def.key]} tipProps={tipProps(def.tip)} onChange={onToggle} />;

  const actions = (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        id="btn-hop"
        className="balls-btn balls-btn-primary"
        title="Launch every ball (H)"
        onClick={() => {
          sim.hop();
        }}
      >
        <Icon name="hop" />
        Hop
      </button>
      <button
        type="button"
        id="btn-pause"
        className="balls-btn"
        title={(paused ? 'Play' : 'Pause') + ' (Space)'}
        aria-pressed={paused}
        onClick={() => {
          sim.togglePause();
        }}
      >
        <Icon name={paused ? 'play' : 'pause'} />
        {paused ? 'Play' : 'Pause'}
      </button>
      <button
        type="button"
        id="btn-reset"
        className="balls-btn"
        title="Reset the scene (R)"
        onClick={() => {
          sim.reset();
        }}
      >
        <Icon name="reset" />
        Reset
      </button>
      <button
        type="button"
        id="btn-randomize"
        className="balls-btn"
        title="Randomize everything, drawn objects included (X)"
        onClick={() => {
          sim.randomize({ world: true });
        }}
      >
        <Icon name="dice" />
        Randomize
      </button>
    </div>
  );

  return (
    <Sheet actions={actions} hint={hint.text}>
      <div className="flex flex-col gap-2 px-5 pt-2 pb-4">
        <span className="text-label uppercase text-balls-label">Colour presets</span>
        <ActionRow<PresetName> label="Colour presets" cols={4} options={PRESET_BUTTONS} onPick={sim.preset} />
      </div>

      {section(
        'balls',
        'Balls',
        <>
          {slider('count')}
          {slider('size')}
          <ColorField
            colorKey="color"
            inputId="c-color"
            label="Ball colour"
            icon="color"
            value={config.color}
            swatches={BALL_SWATCHES}
            changed={!follow.color}
            dimmed={config.rainbow}
            tipProps={tipProps(config.rainbow ? 'Turn off Rainbow balls to use one colour.' : 'Colour of every ball: the paint on plastic, the tint of metal and glass.')}
          />
          {check(CHECKS.rainbow)}
          <div className="flex flex-col gap-2 py-1" {...tipProps('Ball behaviour mix. Mixed is an even spread, Random is chaos.')}>
            <FieldLabel icon="ballTypes">Ball types</FieldLabel>
            <Seg<BallTypeMode>
              id="c-balltype"
              label="Ball types"
              options={[
                ['normal', 'Normal'],
                ['mixed', 'Mixed'],
                ['random', 'Random'],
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
        </>,
      )}

      {section(
        'material',
        'Material',
        <>
          <div
            className="flex flex-col gap-2 py-1"
            {...tipProps('What the balls are made of. Mixed gives every ball its own. Glass refracts the box behind it and costs the most.')}
          >
            <div className="flex items-center gap-1">
              <FieldLabel icon="material">Surface</FieldLabel>
              <ResetButton
                label="Material"
                hidden={config.material === DEFAULTS.material}
                onReset={() => {
                  sim.resetOne('material');
                }}
              />
            </div>
            <ChoiceGrid<MaterialName>
              id="c-material"
              label="Ball material"
              options={MATERIAL_BUTTONS}
              active={config.material}
              onPick={(v) => {
                sim.change('material', v);
              }}
            />
          </div>
        </>,
      )}

      {section(
        'lighting',
        'Lighting',
        <>
          <div className="flex flex-col gap-2 py-1" {...tipProps('The room around the box: what the balls reflect, plus a key light to match. Tune it below.')}>
            <FieldLabel icon="environment">Environment</FieldLabel>
            <Seg<EnvironmentName>
              id="c-environment"
              label="Environment"
              options={ENVIRONMENT_BUTTONS}
              active={config.environment}
              onPick={sim.lighting}
            />
          </div>
          <div className="flex items-center gap-4 py-1" {...tipProps('Drag the dot to move the key light. The rim is low light, the centre is overhead, the glass is at the bottom.')}>
            <LightPad
              azimuth={config.lightAzimuth}
              elevation={config.lightElevation}
              onChange={(a, e) => {
                sim.changeMany({ lightAzimuth: a, lightElevation: e }, 'lightAzimuth');
              }}
              onCommit={() => {
                sim.commit('lightAzimuth');
              }}
            />
            <p className="text-caption text-text-muted">
              Key light
              <br />
              <span className="text-text-secondary tabular-nums">
                {Math.round(config.lightAzimuth)}° around, {Math.round(config.lightElevation)}° high
              </span>
            </p>
          </div>
          {slider('lightAzimuth')}
          {slider('lightElevation')}
          {slider('lightIntensity')}
          {slider('kelvin')}
          {slider('ambient')}
          {slider('softness')}
          {check(CHECKS.shadows)}
          <div className="flex flex-col gap-2 py-1" {...tipProps('Low: 1x pixels, small shadow map, no glass refraction. High: sharpest, real glass.')}>
            <FieldLabel icon="quality">Quality</FieldLabel>
            <Seg<Quality>
              id="c-quality"
              label="Render quality"
              options={QUALITY_BUTTONS}
              active={config.quality}
              onPick={(v) => {
                sim.change('quality', v);
              }}
            />
          </div>
        </>,
      )}

      {section(
        'physics',
        'Physics',
        <>
          {slider('gravity')}
          {slider('bounce')}
          {slider('jiggle')}
          {slider('friction')}
          <div className="flex flex-col gap-2 py-1" {...tipProps('Instant physics profiles: set gravity, bounce, jiggle, friction and wind at once.')}>
            <FieldLabel icon="presets">Physics presets</FieldLabel>
            <ActionRow<PhysPresetName> label="Physics presets" cols={3} options={PHYS_PRESETS} onPick={sim.physPreset} />
          </div>
        </>,
      )}

      {section(
        'world',
        'World',
        <>
          {slider('wind')}
          {slider('turbulence')}
          {slider('timeScale')}
          {check(CHECKS.sticky)}
          {check(CHECKS.sound)}
          {slider('volume')}
        </>,
      )}

      {section(
        'tools',
        'Scene tools',
        <>
          <div className="flex flex-col gap-2 py-1" {...tipProps('Pick a tool, then drag on the floor of the box. Right-click an object to delete it. Esc puts the tool away.')}>
            <FieldLabel icon="draw">Draw</FieldLabel>
            <Seg<ToolName>
              id="c-tool"
              label="Draw tool"
              options={[
                ['trampoline', 'Bounce pad'],
                ['pocket', 'Vortex'],
                ['obstacle', 'Block'],
              ]}
              active={tool}
              onPick={(v) => {
                sim.setTool(tool === v ? null : v);
              }}
            />
          </div>
          <div className="flex flex-col gap-2 py-1" {...tipProps('Arrange all balls into a new layout.')}>
            <FieldLabel icon="layout">Arrange</FieldLabel>
            <ActionRow<LayoutName> label="Arrange balls" cols={4} options={LAYOUTS} onPick={sim.layout} />
          </div>
          <button
            type="button"
            id="btn-clearworld"
            className="balls-btn mt-1 w-full"
            onClick={() => {
              sim.clearWorld();
            }}
          >
            <Icon name="erase" />
            Clear drawn objects
          </button>
          {check(CHECKS.clickSpawn)}
          {check(CHECKS.grabThrow)}
        </>,
      )}

      {section(
        'appearance',
        'Appearance',
        <>
          <ColorField
            colorKey="bg"
            inputId="c-bg"
            label="Wall colour"
            icon="background"
            value={config.bg}
            swatches={BG_SWATCHES}
            changed={!follow.bg}
            tipProps={tipProps('Paint inside the box. Left alone, it follows the theme: a dark box in dark mode, a light one in light mode.')}
          />
          {check(CHECKS.grid)}
        </>,
      )}

      {section(
        'export',
        'Export and share',
        <>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="btn-export"
              className="balls-btn"
              onClick={() => {
                sim.exportPng();
              }}
            >
              <Icon name="image" />
              Export PNG
            </button>
            <button
              type="button"
              id="btn-copy"
              className="balls-btn"
              onClick={() => {
                sim.copyLink();
              }}
            >
              <Icon name="link" />
              Copy link
            </button>
          </div>
          <button
            type="button"
            id="btn-slowhop"
            className="balls-btn w-full"
            onClick={() => {
              sim.slowHop();
            }}
          >
            <Icon name="slowHop" />
            Slow-motion hop
          </button>
          {check(CHECKS.profiler)}
        </>,
      )}

      {section(
        'a11y',
        'Accessibility',
        <>
          {check(CHECKS.reducedMotion)}
          {check(CHECKS.highContrast)}
        </>,
      )}
      <Tooltip tip={tip} />
    </Sheet>
  );
}
