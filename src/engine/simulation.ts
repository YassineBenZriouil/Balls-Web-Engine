/**
 * Simulation controller: owns the 3D stage (loaded lazily), the frame loop,
 * pointer gestures, config history and persistence. Framework-free; the React UI
 * reads a `UiState` snapshot through `subscribe`/`getState` and calls the actions.
 * Per-frame data (stats, profiler text) never goes through React state.
 *
 * The config is the single source of truth. The stage arrives asynchronously
 * (three.js and Rapier are separate chunks), so every change is applied to the
 * config at once and pushed to the stage whenever it exists; when it becomes
 * ready it receives the whole current state.
 */
import {
  DEFAULTS,
  FOLLOW_ALL,
  LABELS,
  LIGHTING_PRESETS,
  PHYS_PRESETS,
  PRESETS,
  RANGES,
  clamp,
  isSliderKey,
  lerp,
  withThemeColors,
} from '../config/defaults';
import { RANDOM_FOLLOW, randomizeConfig, randomizeWorld, type Rng } from '../config/randomize';
import { loadSaved, readHashConfig, saveConfig, shareUrl } from '../config/storage';
import type { Config, ConfigKey, EnvironmentName, FollowTheme, PhysPresetName, PresetName, ResolvedTheme, Theme } from '../types/config';
import type { LayoutName, LookParams, PhysicsParams, ScreenPoint, Stage, ToolName } from '../types/engine';
import type { Stats, ToastType, UiState } from '../types/ui';
import { createImpactAudio } from './audio';
import { setFavicon } from './favicon';
import { failureFrom, probeSupport } from './support';

export const INITIAL_HINT = 'Drag to shove, grab a ball to throw it, or pick a tool from the panel.';

const THEME_ORDER: readonly Theme[] = ['dark', 'light', 'auto'];
const TOOL_HINTS: Readonly<Record<ToolName, string>> = {
  trampoline: 'Drag on the floor to lay a bounce pad. Right-click a pad to delete it.',
  pocket: 'Click in the box to place a vortex; drag to size it. Right-click its core to delete it.',
  obstacle: 'Drag on the floor to set down a block. Right-click a block to delete it.',
};
/** Most impact sounds started per frame (hundreds of balls can collide in one frame). */
const MAX_VOICES_PER_FRAME = 4;
/** Most toasts kept at once; older ones are dropped. */
const MAX_TOASTS = 5;
/** Longest frame step in seconds (a hidden tab or a long task must not explode the physics). */
const MAX_DT = 0.033;

export interface RandomizeOptions {
  /**
   * Also clear the drawn world and place a random spawn layout plus a few bounce
   * pads, vortices and blocks. Off by default: drawn objects are not part of the
   * undo history (like `reset`/`clearWorld`), so undo would restore only the config.
   */
  world?: boolean;
  /** Random source in [0, 1) (seed it for reproducible scenes). Defaults to Math.random. */
  rng?: Rng;
}

interface HistoryEntry {
  config: Config;
  follow: FollowTheme;
}

export interface Simulation {
  getState: () => UiState;
  subscribe: (listener: () => void) => () => void;
  /** Stats are emitted twice a second, outside React state. */
  onStats: (listener: (s: Stats) => void) => () => void;
  /** Element whose text receives the per-frame profiler readout. */
  setProfilerSink: (el: HTMLElement | null) => void;
  /**
   * Bind the scene element: loads the 3D stage into it (the stage creates its own
   * canvas), starts the frame loop and gestures. Returns the teardown.
   */
  attach: (el: HTMLElement) => () => void;

  change: <K extends ConfigKey>(key: K, value: Config[K], forceHistory?: boolean) => void;
  /**
   * Several keys as one change. Repeated calls with the same `group` while it is
   * open (a drag) form one undo step; `commit(group)` closes it.
   */
  changeMany: (patch: Partial<Config>, group: ConfigKey) => void;
  commit: (key: ConfigKey) => void;
  resetOne: (key: ConfigKey) => void;
  preset: (name: PresetName) => void;
  physPreset: (name: PhysPresetName) => void;
  /** Environment preset: sets the reflections plus a matching key light, as one undo step. */
  lighting: (name: EnvironmentName) => void;
  /**
   * Randomizes every scene, physics, material and lighting setting as one undo
   * step, and persists it. Theme, reduced motion, high contrast, sound, volume,
   * profiler, grab-and-throw, click-to-spawn, shadows and quality are kept.
   * Randomized colours are pinned (they stop following the theme). See `randomizeConfig`.
   */
  randomize: (options?: RandomizeOptions) => void;
  reset: () => void;
  togglePause: () => void;
  hop: () => void;
  slowHop: () => void;
  layout: (name: LayoutName) => void;
  setTool: (tool: ToolName | null) => void;
  clearWorld: () => void;
  exportPng: () => void;
  copyLink: () => void;
  bumpCount: (delta: number) => void;
  undo: () => void;
  redo: () => void;
  /** Legacy: the UI owns the theme now and should call `setTheme`. This only cycles the old `config.theme`. */
  toggleTheme: () => void;
  /**
   * Tells the scene which theme the chrome is in. Colour keys that follow the
   * theme (see `UiState.follow`) switch to that theme's monochrome default;
   * user-picked colours are kept. Not recorded in undo history, not persisted.
   * After the first call the simulation stops writing `data-theme` on <html>.
   */
  setTheme: (theme: ResolvedTheme) => void;
  /**
   * Tears down the frame loop, the stage (GPU resources and the physics world)
   * and every global listener, flushes a pending save and closes audio.
   * Idempotent; `attach` can be called again afterwards. Don't call it from a
   * component effect cleanup (StrictMode runs those on the dev double-mount);
   * the `attach` teardown already covers unmount.
   */
  destroy: () => void;
  setHint: (text: string) => void;
  toast: (msg: string, type?: ToastType) => void;
  dismissToast: (id: number) => void;
}

function smartCount(): number {
  const w = Math.max(300, window.innerWidth - 320);
  const h = Math.max(200, window.innerHeight - 100);
  return Math.max(30, Math.min(110, Math.round((w * h) / 10000)));
}

function resolveTheme(t: Theme): ResolvedTheme {
  if (t === 'auto') return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return t;
}

/** Settings that belong to the visitor and their device, kept when a preset or a shared scene loads. */
function keptSettings(c: Config): Pick<Config, 'theme' | 'reducedMotion' | 'highContrast' | 'quality' | 'shadows'> {
  return { theme: c.theme, reducedMotion: c.reducedMotion, highContrast: c.highContrast, quality: c.quality, shadows: c.shadows };
}

/** Slider values (0..100 scales) to physical units. */
function physicsParams(c: Config, reducedMotion: boolean): PhysicsParams {
  return {
    gravity: lerp(1, 20, c.gravity / 100),
    bounce: (c.bounce / 100) * 0.95,
    jiggle: (c.jiggle / 100) * (reducedMotion ? 0.15 : 1),
    friction: (c.friction / 100) * 1.2,
    wind: (c.wind / 100) * 8,
    turbulence: (c.turbulence / 100) * 12,
    timeScale: c.timeScale / 100,
    sticky: c.sticky,
    split: c.split,
    personality: c.personality,
    massVary: c.massVary ? 1.8 : 0,
    ballTypeMode: c.ballTypeMode,
    sound: c.sound,
  };
}

function lookParams(c: Config, reducedMotion: boolean): LookParams {
  return {
    wall: c.bg,
    grid: c.grid,
    environment: c.environment,
    azimuth: c.lightAzimuth,
    elevation: c.lightElevation,
    intensity: c.lightIntensity / 100,
    kelvin: c.kelvin,
    ambient: c.ambient / 100,
    softness: c.softness / 100,
    shadows: c.shadows,
    quality: c.quality,
    parallax: !reducedMotion,
  };
}

export function createSimulation(): Simulation {
  const audio = createImpactAudio();

  const saved = loadSaved();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const initialConfig: Config = { ...DEFAULTS, ...(saved?.config ?? { count: smartCount() }) };
  /** False until the UI calls `setTheme`; until then the legacy `config.theme` drives the page. */
  let themeOwnedByUi = false;
  let canvasTheme: ResolvedTheme = legacyCanvasTheme(initialConfig);
  let ui: UiState = {
    config: initialConfig,
    paused: false,
    tool: null,
    hint: { text: INITIAL_HINT, seq: 0 },
    toasts: [],
    theme: canvasTheme,
    follow: saved?.follow ?? FOLLOW_ALL,
    systemReducedMotion: reducedMotionQuery.matches,
    reducedMotion: initialConfig.reducedMotion || reducedMotionQuery.matches,
    stage: 'loading',
    failure: null,
  };
  /** Last config pushed into the stage, to apply only what changed. */
  let applied: Config | null = null;
  const listeners = new Set<() => void>();
  const statsListeners = new Set<(s: Stats) => void>();
  let profilerSink: HTMLElement | null = null;

  const activeKeys = new Set<ConfigKey>();
  const undoStack: HistoryEntry[] = [];
  const redoStack: HistoryEntry[] = [];
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let savePending = false;
  let detach: (() => void) | null = null;
  let toastSeq = 0;

  let stage: Stage | null = null;

  function update(patch: Partial<UiState>): void {
    ui = { ...ui, ...patch };
    for (const l of listeners) l();
  }

  // ---- helpers ----
  function toast(msg: string, type: ToastType = 'info'): void {
    update({ toasts: [...ui.toasts, { id: ++toastSeq, msg, type }].slice(-MAX_TOASTS) });
  }

  function setHint(text: string): void {
    update({ hint: { text, seq: ui.hint.seq + 1 } });
  }

  /** Debounced: a slider drag writes storage once, 250 ms after it settles. */
  function persist(): void {
    clearTimeout(saveTimer);
    savePending = true;
    saveTimer = setTimeout(flushSave, 250);
  }

  function flushSave(): void {
    clearTimeout(saveTimer);
    if (!savePending) return;
    savePending = false;
    saveConfig(ui.config, ui.follow);
  }

  /** Canvas theme before the UI takes over: the `light` class if present, else the legacy config.theme. */
  function legacyCanvasTheme(config: Config): ResolvedTheme {
    if (document.documentElement.classList.contains('light')) return 'light';
    return resolveTheme(config.theme);
  }

  /** Pushes only what changed into the stage (re-styling re-rolls rainbow hues and mixed materials). */
  function applyToStage(s: Stage, c: Config, prev: Config | null, reducedMotion: boolean): void {
    s.setParams(physicsParams(c, reducedMotion));
    if (prev?.color !== c.color || prev.rainbow !== c.rainbow || prev.material !== c.material) {
      s.setStyle({ color: c.color, rainbow: c.rainbow, material: c.material });
    }
    if (prev?.size !== c.size) s.setSize(c.size);
    if (prev?.count !== c.count) s.setCount(c.count);
    s.setLook(lookParams(c, reducedMotion));
  }

  /**
   * Applies a config to the stage and page. Colour keys that follow the theme
   * are filled from the current scene theme. Persists unless `save` is false.
   */
  function applyConfig(conf: Config, follow: FollowTheme = ui.follow, save = true): void {
    if (!themeOwnedByUi) canvasTheme = legacyCanvasTheme(conf);
    const config = withThemeColors(conf, follow, canvasTheme);
    const reducedMotion = config.reducedMotion || ui.systemReducedMotion;
    const prev = applied;
    if (stage) {
      applyToStage(stage, config, prev, reducedMotion);
      applied = config;
    }
    if (prev?.color !== config.color) setFavicon(config.color);
    // Turning sound on happens inside a click/key handler, so the AudioContext may start here.
    // The initial apply (prev null) is skipped: a saved `sound: true` waits for the first gesture.
    if (prev && config.sound && !prev.sound) audio.unlock();
    if (!themeOwnedByUi) document.documentElement.dataset.theme = resolveTheme(config.theme);
    document.body.classList.toggle('reduced-motion', reducedMotion);
    document.body.classList.toggle('high-contrast', config.highContrast);
    update({ config, follow: { ...follow }, theme: canvasTheme, reducedMotion });
    if (save) persist();
  }

  // ---- history ----
  function snapshot(): HistoryEntry {
    return { config: { ...ui.config }, follow: { ...ui.follow } };
  }
  function pushHistory(): void {
    undoStack.push(snapshot());
    if (undoStack.length > 50) undoStack.shift();
    redoStack.length = 0;
  }
  function undo(): void {
    const prev = undoStack.pop();
    if (!prev) {
      setHint('Nothing to undo.');
      return;
    }
    redoStack.push(snapshot());
    applyConfig(prev.config, prev.follow);
    setHint('Undid last change.');
  }
  function redo(): void {
    const next = redoStack.pop();
    if (!next) {
      setHint('Nothing to redo.');
      return;
    }
    undoStack.push(snapshot());
    applyConfig(next.config, next.follow);
    setHint('Redid last change.');
  }

  // ---- actions ----
  function change<K extends ConfigKey>(key: K, value: Config[K], forceHistory = false): void {
    const isSlider = isSliderKey(key);
    if (!isSlider || forceHistory || !activeKeys.has(key)) {
      pushHistory();
      if (isSlider && !forceHistory) activeKeys.add(key);
    }
    // Picking a colour pins it: it no longer follows the theme.
    const follow = key === 'color' || key === 'bg' ? { ...ui.follow, [key]: false } : ui.follow;
    applyConfig({ ...ui.config, [key]: value }, follow);
    setHint('Adjusted ' + LABELS[key] + '.');
  }

  function changeMany(patch: Partial<Config>, group: ConfigKey): void {
    if (!activeKeys.has(group)) {
      pushHistory();
      activeKeys.add(group);
    }
    applyConfig({ ...ui.config, ...patch });
  }

  function commit(key: ConfigKey): void {
    activeKeys.delete(key);
    persist();
  }

  function resetOne(key: ConfigKey): void {
    pushHistory();
    // Resetting a colour returns it to following the theme.
    const follow = key === 'color' || key === 'bg' ? { ...ui.follow, [key]: true } : ui.follow;
    applyConfig({ ...ui.config, [key]: DEFAULTS[key] }, follow);
    setHint('Reset ' + LABELS[key] + ' to default.');
    toast('Reset ' + LABELS[key], 'info');
  }

  function preset(name: PresetName): void {
    const p = PRESETS[name];
    pushHistory();
    const c = ui.config;
    // Presets keep their own colours; a key a preset leaves out follows the theme.
    applyConfig({ ...DEFAULTS, ...p, ...keptSettings(c) }, { color: p.color === undefined, bg: p.bg === undefined });
    setHint('Applied the ' + name + ' preset.');
    toast(name + ' preset applied', 'ok');
  }

  function physPreset(name: PhysPresetName): void {
    pushHistory();
    applyConfig({ ...ui.config, ...PHYS_PRESETS[name] });
    setHint('Applied the ' + name + ' physics preset.');
    toast(name + ' physics preset', 'ok');
  }

  function lighting(name: EnvironmentName): void {
    pushHistory();
    applyConfig({ ...ui.config, ...LIGHTING_PRESETS[name] });
    setHint('Lighting: ' + name + '. Tune the key light below.');
  }

  function placeWorld(rng: Rng): void {
    if (!stage) return;
    const plan = randomizeWorld(rng);
    stage.clearWorld();
    for (const p of plan.pads) stage.addPad(p);
    for (const v of plan.vortices) stage.addVortex(v);
    for (const b of plan.blocks) stage.addBlock(b);
    stage.layout(plan.layout);
  }

  function randomize(options: RandomizeOptions = {}): void {
    const rng = options.rng ?? Math.random;
    pushHistory();
    applyConfig(randomizeConfig(ui.config, rng), RANDOM_FOLLOW);
    // After applyConfig, so the layout arranges the new ball count.
    if (options.world) {
      setTool(null);
      placeWorld(rng);
    }
    setHint('Randomized every setting. Undo brings the last scene back.');
    toast('Randomized everything', 'ok');
  }

  function setTool(tool: ToolName | null): void {
    stage?.cancelTool();
    update({ tool });
    if (tool) setHint(TOOL_HINTS[tool]);
  }

  function reset(): void {
    pushHistory();
    stage?.clearWorld();
    setTool(null);
    // Quality and shadows describe the device, not the scene: they survive a reset.
    applyConfig({ ...DEFAULTS, count: smartCount(), quality: ui.config.quality, shadows: ui.config.shadows }, FOLLOW_ALL);
    setHint('Scene reset to defaults.');
    toast('Scene reset', 'info');
  }

  function togglePause(): void {
    update({ paused: !ui.paused });
    setHint(ui.paused ? 'Paused.' : 'Resumed.');
  }

  function hop(): void {
    stage?.hop(1);
    setHint('HOP! All balls launched.');
  }

  function slowHop(): void {
    stage?.slowHop(1.2);
    setHint('Slow motion… then HOP!');
  }

  function layout(name: LayoutName): void {
    stage?.layout(name);
    setHint('Arranged the balls: ' + name + '.');
  }

  function exportPng(): void {
    if (!stage) {
      toast('Could not export PNG', 'error');
      return;
    }
    stage
      .toBlob()
      .then((blob) => {
        if (!blob) throw new Error('empty');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'balls-scene.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);
        setHint('Exported scene as PNG.');
        toast('PNG exported', 'ok');
      })
      .catch(() => {
        toast('Could not export PNG', 'error');
      });
  }

  function clearWorld(): void {
    stage?.clearWorld();
    setTool(null);
    setHint('Removed all drawn objects.');
    toast('World cleared', 'info');
  }

  function bumpCount(delta: number): void {
    pushHistory();
    applyConfig({ ...ui.config, count: clamp(ui.config.count + delta, RANGES.count[0], RANGES.count[1]) });
    setHint('Ball count: ' + String(Math.round(ui.config.count)));
  }

  function copyLink(): void {
    const url = shareUrl(ui.config, ui.follow);
    const done = (): void => {
      setHint('Share link copied to clipboard.');
      toast('Share link copied', 'ok');
    };
    const fallback = (): void => {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try {
        // Deprecated, but it is the only copy path when the async Clipboard API is
        // missing or refused (e.g. insecure origins); kept as the original fallback.
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        document.execCommand('copy');
        done();
      } catch {
        toast('Could not copy link', 'error');
      }
      ta.remove();
    };
    // The Clipboard API is absent on insecure origins even though the DOM types say otherwise.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(fallback);
    } else fallback();
  }

  function toggleTheme(): void {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(ui.config.theme) + 1) % THEME_ORDER.length] ?? 'dark';
    change('theme', next);
  }

  function setTheme(theme: ResolvedTheme): void {
    const t: ResolvedTheme = theme === 'light' ? 'light' : 'dark';
    const first = !themeOwnedByUi;
    themeOwnedByUi = true;
    if (!first && t === canvasTheme) return;
    canvasTheme = t;
    applyConfig(ui.config, ui.follow, false);
  }

  /** Listeners on window/document/media queries; bound while attached. Returns the unbinder. */
  function bindGlobals(): () => void {
    const unlockAudio = (): void => {
      if (ui.config.sound) audio.unlock();
    };
    const onReducedMotion = (): void => {
      ui = { ...ui, systemReducedMotion: reducedMotionQuery.matches };
      applyConfig(ui.config, ui.follow, false);
    };
    const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: light)');
    const onColorScheme = (): void => {
      if (!themeOwnedByUi && ui.config.theme === 'auto') applyConfig(ui.config, ui.follow, false);
    };
    const onHashChange = (): void => {
      const shared = readHashConfig();
      if (!shared) return;
      pushHistory();
      const c = ui.config;
      // Not persisted: the visitor's own save stays until they change something.
      applyConfig({ ...DEFAULTS, ...shared.config, ...keptSettings(c) }, shared.follow, false);
      toast('Shared scene loaded', 'ok');
    };
    window.addEventListener('pointerdown', unlockAudio, true);
    window.addEventListener('keydown', unlockAudio, true);
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('hashchange', onHashChange);
    reducedMotionQuery.addEventListener('change', onReducedMotion);
    colorSchemeQuery.addEventListener('change', onColorScheme);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio, true);
      window.removeEventListener('keydown', unlockAudio, true);
      window.removeEventListener('pagehide', flushSave);
      window.removeEventListener('hashchange', onHashChange);
      reducedMotionQuery.removeEventListener('change', onReducedMotion);
      colorSchemeQuery.removeEventListener('change', onColorScheme);
    };
  }

  // ---- stage, gestures and loop ----
  function attach(el: HTMLElement): () => void {
    detach?.();
    const unbindGlobals = bindGlobals();
    let torn = false;
    let raf = 0;
    let started = false;
    const unbindLoop: (() => void)[] = [];

    function fail(failure: UiState['failure']): void {
      update({ stage: 'failed', failure });
    }

    update({ stage: 'loading', failure: null });
    const unsupported = probeSupport();
    if (unsupported) fail(unsupported);
    else {
      const reducedMotion = ui.reducedMotion;
      import('./stage')
        .then(({ createStage }) => createStage(el, lookParams(ui.config, reducedMotion)))
        .then((s) => {
          if (torn) {
            s.dispose();
            return;
          }
          stage = s;
          applied = null;
          applyConfig(ui.config, ui.follow, false);
          update({ stage: 'ready', failure: null });
          startLoop(s);
        })
        .catch((err: unknown) => {
          if (!torn) fail(failureFrom(err));
        });
    }

    function startLoop(s: Stage): void {
      started = true;
      // gestures: tap poke, drag fling, pinch size, grab-throw, tools
      const pointers = new Map<number, { x: number; y: number }>();
      let dragStart: { x: number; y: number; id: number } | null = null;
      let pinchDist: number | null = null;
      let grabPid: number | null = null;
      let toolPid: number | null = null;

      function sceneXY(e: PointerEvent): ScreenPoint {
        const rect = el.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }

      function onContextMenu(e: MouseEvent): void {
        e.preventDefault();
      }

      function onPointerDown(e: PointerEvent): void {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        const p = sceneXY(e);
        const rightClick = e.button === 2;
        const tool = ui.tool;

        if (rightClick) {
          const removed = s.removeAt(p);
          if (removed === 'ball') setHint('Ball removed.');
          else if (removed === 'object') setHint('Object removed.');
          return;
        }

        if (tool) {
          s.beginTool(tool, p);
          toolPid = e.pointerId;
          return;
        }

        if (ui.config.grabThrow && pointers.size === 1 && s.grab(p)) {
          grabPid = e.pointerId;
          setHint('Holding a ball. Let go to throw it.');
          return;
        }

        s.poke(p);
        if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }

      function onPointerMove(e: PointerEvent): void {
        if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p = sceneXY(e);

        if (grabPid === e.pointerId) {
          s.moveGrab(p);
          return;
        }
        if (toolPid === e.pointerId) {
          s.moveTool(p);
          return;
        }

        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          if (!a || !b) return;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist === null) {
            pinchDist = d;
            return;
          }
          const delta = (d - pinchDist) * 0.04;
          if (Math.abs(delta) >= 0.5) {
            pinchDist = d;
            if (!activeKeys.has('size')) {
              activeKeys.add('size');
              pushHistory();
            }
            applyConfig({ ...ui.config, size: clamp(ui.config.size + delta, RANGES.size[0], RANGES.size[1]) });
          }
        }
      }

      function onPointerUp(e: PointerEvent): void {
        const p = sceneXY(e);
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchDist = null;

        if (grabPid === e.pointerId) {
          grabPid = null;
          if (s.releaseGrab()) setHint('Thrown!');
          return;
        }

        if (toolPid === e.pointerId) {
          toolPid = null;
          const made = s.endTool();
          if (made === 'pad') setHint('Bounce pad laid on the floor.');
          else if (made === 'vortex') setHint('Vortex placed.');
          else if (made === 'block') setHint('Block placed.');
          return;
        }

        if (dragStart?.id === e.pointerId) {
          const dx = e.clientX - dragStart.x;
          const dy = e.clientY - dragStart.y;
          if (Math.hypot(dx, dy) < 10 && ui.config.clickSpawn) {
            if (s.spawnAt(p)) setHint('Ball spawned.');
          } else if (Math.hypot(dx, dy) > 50) {
            s.fling(dx, dy);
            setHint('Fling! All balls shoved in the swipe direction.');
          }
          dragStart = null;
          activeKeys.delete('size');
          persist();
        }
      }

      function onPointerCancel(e: PointerEvent): void {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchDist = null;
        dragStart = null;
        if (grabPid === e.pointerId) {
          s.releaseGrab();
          grabPid = null;
        }
        if (toolPid === e.pointerId) {
          s.cancelTool();
          toolPid = null;
        }
      }

      /** Head parallax: the pointer anywhere on the page nudges the viewer's eye. */
      function onHeadMove(e: PointerEvent): void {
        if (e.pointerType === 'touch') return;
        const rect = el.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return;
        s.setHead(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
      }

      el.addEventListener('contextmenu', onContextMenu);
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('pointermove', onHeadMove, { passive: true });
      unbindLoop.push(() => {
        el.removeEventListener('contextmenu', onContextMenu);
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('pointermove', onHeadMove);
        if (grabPid !== null) s.releaseGrab();
      });

      // ---- stats + main loop ----
      let frames = 0;
      let fpsTime = performance.now();
      let last: number | null = null;
      const ballHist: number[] = [];
      const fpsHist: number[] = [];

      function frame(now: number): void {
        const raw = (now - (last ?? now)) / 1000;
        const dt = Number.isFinite(raw) && raw > 0 ? Math.min(raw, MAX_DT) : 0;
        last = now;
        const { config, paused } = ui;

        const times = s.frame(dt, paused);

        const hits = s.consumeImpacts();
        if (config.sound && !paused && hits.length) {
          const voices = hits.length > MAX_VOICES_PER_FRAME ? [...hits].sort((a, b) => b.inten - a.inten).slice(0, MAX_VOICES_PER_FRAME) : hits;
          for (const h of voices) audio.play(h.inten, config.volume / 100);
        }

        const balls = s.ballCount;
        if (config.profiler && profilerSink) {
          profilerSink.textContent =
            'physics ' + times.physics.toFixed(2) + ' ms · render ' + times.render.toFixed(2) + ' ms · balls ' + String(balls);
        }

        frames++;
        if (now - fpsTime >= 500) {
          const fps = Math.round((frames * 1000) / (now - fpsTime));
          ballHist.push(balls);
          fpsHist.push(fps);
          if (ballHist.length > 20) ballHist.shift();
          if (fpsHist.length > 20) fpsHist.shift();
          const stats: Stats = { balls, fps, ballHist: [...ballHist], fpsHist: [...fpsHist] };
          for (const l of statsListeners) l(stats);
          frames = 0;
          fpsTime = now;
        }

        raf = requestAnimationFrame(frame);
      }

      // Stop the loop while the tab is hidden; restart with a fresh clock (dt 0 on the first frame back).
      function start(): void {
        if (raf || document.hidden) return;
        last = null;
        frames = 0;
        fpsTime = performance.now();
        raf = requestAnimationFrame(frame);
      }
      function onVisibility(): void {
        if (document.hidden) {
          stop();
          flushSave();
        } else start();
      }
      document.addEventListener('visibilitychange', onVisibility);
      unbindLoop.push(() => {
        document.removeEventListener('visibilitychange', onVisibility);
      });
      start();
    }

    function stop(): void {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    const teardown = (): void => {
      if (torn) return;
      torn = true;
      if (detach === teardown) detach = null;
      stop();
      for (const fn of unbindLoop) fn();
      unbindGlobals();
      flushSave();
      if (started && stage) {
        stage.dispose();
        stage = null;
        applied = null;
      }
    };
    detach = teardown;
    return teardown;
  }

  function destroy(): void {
    detach?.();
    flushSave();
    audio.close();
  }

  // Apply the starting config to the page (the stage receives it when it is ready).
  // Not persisted: opening a share link must not overwrite the visitor's own save.
  applyConfig(ui.config, ui.follow, false);

  return {
    getState: () => ui,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onStats: (listener) => {
      statsListeners.add(listener);
      return () => {
        statsListeners.delete(listener);
      };
    },
    setProfilerSink: (el) => {
      profilerSink = el;
    },
    attach,
    change,
    changeMany,
    commit,
    resetOne,
    preset,
    physPreset,
    lighting,
    randomize,
    reset,
    togglePause,
    hop,
    slowHop,
    layout,
    setTool,
    clearWorld,
    exportPng,
    copyLink,
    bumpCount,
    undo,
    redo,
    toggleTheme,
    setTheme,
    destroy,
    setHint,
    toast,
    dismissToast: (id) => {
      update({ toasts: ui.toasts.filter((t) => t.id !== id) });
    },
  };
}
