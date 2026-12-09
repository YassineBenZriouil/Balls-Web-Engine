/**
 * Simulation controller: owns the physics engine, the canvas loop, pointer
 * gestures, config history and persistence. Framework-free; the React UI reads
 * a `UiState` snapshot through `subscribe`/`getState` and calls the actions.
 * Per-frame data (stats, profiler text) never goes through React state.
 */
import {
  DEFAULTS,
  FOLLOW_ALL,
  LABELS,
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
import type { Config, ConfigKey, FollowTheme, PhysPresetName, PresetName, ResolvedTheme, Theme } from '../types/config';
import type { Ball, LayoutName, ToolName } from '../types/engine';
import type { Stats, ToastType, UiState } from '../types/ui';
import { createImpactAudio } from './audio';
import { setFavicon } from './favicon';
import { createPhysics } from './physics';
import { drawBackground, drawBalls, drawThrowPreview, drawWorld, type DragRect } from './render';
import { createScene, type SceneSurface } from './scene';

export const INITIAL_HINT = 'Drag to shove, grab a ball to throw it, or pick a tool from the panel.';

const THEME_ORDER: readonly Theme[] = ['dark', 'light', 'auto'];
const TOOL_HINTS: Readonly<Record<ToolName, string>> = {
  trampoline: 'Drag to paint a bounce pad. Right-click a pad to delete.',
  pocket: 'Drag to place a vortex (pull). Right-click to delete.',
  obstacle: 'Drag to place a block. Right-click a block to delete.',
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
  /** Bind the canvas: starts the render loop and gestures. Returns the teardown. */
  attach: (el: HTMLElement, canvas: HTMLCanvasElement) => () => void;

  change: <K extends ConfigKey>(key: K, value: Config[K], forceHistory?: boolean) => void;
  commit: (key: ConfigKey) => void;
  resetOne: (key: ConfigKey) => void;
  preset: (name: PresetName) => void;
  physPreset: (name: PhysPresetName) => void;
  /**
   * Randomizes every scene and physics setting (count, size, physics sliders,
   * colours, rainbow, ball types and the scene toggles) as one undo step, and
   * persists it. Theme, reduced motion, high contrast, sound, volume, profiler,
   * grab-and-throw and click-to-spawn are kept. Randomized colours are pinned
   * (they stop following the theme). See `randomizeConfig`.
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
   * Tells the canvas which theme the chrome is in. Colour keys that follow the
   * theme (see `UiState.follow`) switch to that theme's monochrome default;
   * user-picked colours are kept. Not recorded in undo history, not persisted.
   * After the first call the simulation stops writing `data-theme` on <html>.
   */
  setTheme: (theme: ResolvedTheme) => void;
  /**
   * Tears down the canvas loop and every global listener, flushes a pending save
   * and closes audio. Idempotent; `attach` can be called again afterwards.
   * Don't call it from a component effect cleanup (StrictMode runs those on the
   * dev double-mount); the `attach` teardown already covers unmount.
   */
  destroy: () => void;
  setHint: (text: string) => void;
  toast: (msg: string, type?: ToastType) => void;
  dismissToast: (id: number) => void;
}

function smartCount(): number {
  const w = Math.max(300, window.innerWidth - 320);
  const h = Math.max(200, window.innerHeight - 100);
  return Math.max(10, Math.min(200, Math.round((w * h) / 5000)));
}

function resolveTheme(t: Theme): ResolvedTheme {
  if (t === 'auto') return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return t;
}

export function createSimulation(): Simulation {
  const engine = createPhysics();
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
  };
  /** Last config pushed into the engine, to apply only what changed. */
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

  let scene: SceneSurface | null = null;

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

  function applyPhysics(c: Config, reducedMotion: boolean): void {
    engine.setParams({
      gravity: lerp(300, 2800, c.gravity / 100),
      bounce: (c.bounce / 100) * 0.96,
      jiggle: c.jiggle / 100,
      friction: (c.friction / 100) * 6,
      calm: reducedMotion ? 1 : 0,
      wind: (c.wind / 100) * 700,
      turbulence: (c.turbulence / 100) * 420,
      timeScale: c.timeScale / 100,
      sticky: c.sticky,
      split: c.split,
      personality: c.personality,
      massVary: c.massVary ? 1.8 : 0,
      ballTypeMode: c.ballTypeMode,
      trails: c.trails,
      sound: c.sound ? c.volume / 100 : 0,
    });
  }

  /** Pushes only what changed into the engine (re-styling re-rolls rainbow hues, setCount drops spawned balls). */
  function applyVisuals(c: Config, prev: Config | null): void {
    if (prev?.color !== c.color || prev.rainbow !== c.rainbow) engine.setStyle({ color: c.color, rainbow: c.rainbow });
    if (prev?.size !== c.size) engine.setRadius(c.size);
    if (prev?.color !== c.color) setFavicon(c.color);
  }

  /**
   * Applies a config to the engine and page. Colour keys that follow the theme
   * are filled from the current canvas theme. Persists unless `save` is false.
   */
  function applyConfig(conf: Config, follow: FollowTheme = ui.follow, save = true): void {
    if (!themeOwnedByUi) canvasTheme = legacyCanvasTheme(conf);
    const config = withThemeColors(conf, follow, canvasTheme);
    const reducedMotion = config.reducedMotion || ui.systemReducedMotion;
    const prev = applied;
    applyPhysics(config, reducedMotion);
    applyVisuals(config, prev);
    // Ball count waits for the canvas so spawn positions use its real size.
    if (scene && prev?.count !== config.count) engine.setCount(config.count);
    applied = config;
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
    applyConfig(
      { ...DEFAULTS, ...p, theme: c.theme, reducedMotion: c.reducedMotion, highContrast: c.highContrast },
      { color: p.color === undefined, bg: p.bg === undefined },
    );
    setHint('Applied the ' + name + ' preset.');
    toast(name + ' preset applied', 'ok');
  }

  function physPreset(name: PhysPresetName): void {
    pushHistory();
    applyConfig({ ...ui.config, ...PHYS_PRESETS[name] });
    setHint('Applied the ' + name + ' physics preset.');
    toast(name + ' physics preset', 'ok');
  }

  function randomize(options: RandomizeOptions = {}): void {
    const rng = options.rng ?? Math.random;
    pushHistory();
    applyConfig(randomizeConfig(ui.config, rng), RANDOM_FOLLOW);
    // After applyConfig, so the layout arranges the new ball count.
    if (options.world && scene) {
      const plan = randomizeWorld(scene.width, scene.height, rng);
      engine.clearWorld();
      setTool(null);
      for (const t of plan.trampolines) engine.addTrampoline(t);
      for (const p of plan.pockets) engine.addPocket(p);
      for (const o of plan.obstacles) engine.addObstacle(o);
      engine.layout(plan.layout);
    }
    setHint('Randomized every setting. Undo brings the last scene back.');
    toast('Randomized everything', 'ok');
  }

  function setTool(tool: ToolName | null): void {
    update({ tool });
    if (tool) setHint(TOOL_HINTS[tool]);
  }

  function reset(): void {
    pushHistory();
    engine.clearWorld();
    setTool(null);
    applyConfig({ ...DEFAULTS, count: smartCount() }, FOLLOW_ALL);
    setHint('Scene reset to defaults.');
    toast('Scene reset', 'info');
  }

  function togglePause(): void {
    update({ paused: !ui.paused });
    setHint(ui.paused ? 'Paused.' : 'Resumed.');
  }

  function hop(): void {
    engine.hop(500 + ui.config.gravity * 22);
    setHint('HOP! All balls launched.');
  }

  function slowHop(): void {
    engine.slowHop(900 + ui.config.gravity * 30);
    setHint('Slow motion… then HOP!');
  }

  function layout(name: LayoutName): void {
    engine.layout(name);
    setHint('Arranged balls in a ' + name + ' layout.');
  }

  function exportPng(): void {
    try {
      if (!scene) throw new Error('Scene not ready');
      const a = document.createElement('a');
      a.href = scene.canvas.toDataURL('image/png');
      a.download = 'balls-scene.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setHint('Exported scene as PNG.');
      toast('PNG exported', 'ok');
    } catch {
      toast('Could not export PNG', 'error');
    }
  }

  function clearWorld(): void {
    engine.clearWorld();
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
      applyConfig(
        { ...DEFAULTS, ...shared.config, theme: c.theme, reducedMotion: c.reducedMotion, highContrast: c.highContrast },
        shared.follow,
        false,
      );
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

  // ---- canvas, gestures and loop ----
  function attach(el: HTMLElement, canvas: HTMLCanvasElement): () => void {
    detach?.();
    const surface = createScene(el, canvas);
    scene = surface;
    engine.resize(surface.width, surface.height);
    engine.setCount(ui.config.count);
    const unbindGlobals = bindGlobals();

    // gestures: tap poke, drag fling, pinch size, grab-throw, tools
    const pointers = new Map<number, { x: number; y: number }>();
    let dragStart: { x: number; y: number; id: number } | null = null;
    let pinchDist: number | null = null;
    let grabBall: Ball | null = null;
    let grabLast: { x: number; y: number; t: number; pid: number } | null = null;
    let toolDrag: DragRect | null = null;

    function sceneXY(e: PointerEvent): { x: number; y: number } {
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

      if (tool) {
        if (rightClick) {
          engine.removeWorldAt(p.x, p.y);
          return;
        }
        toolDrag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }

      if (rightClick) {
        if (engine.removeAt(p.x, p.y)) setHint('Ball removed.');
        return;
      }

      // grab-and-throw
      if (ui.config.grabThrow) {
        const b = engine.grab(p.x, p.y);
        if (b) {
          grabBall = b;
          grabLast = { x: p.x, y: p.y, t: performance.now(), pid: e.pointerId };
          return;
        }
      }

      engine.poke(p.x, p.y, 130, 160);
      if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    }

    function onPointerMove(e: PointerEvent): void {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = sceneXY(e);

      if (grabBall && grabLast?.pid === e.pointerId) {
        const now = performance.now();
        const dt = Math.max(1, now - grabLast.t);
        grabBall.vx = ((p.x - grabLast.x) / dt) * 1000 * 0.5;
        grabBall.vy = ((p.y - grabLast.y) / dt) * 1000 * 0.5;
        engine.moveGrab(p.x, p.y);
        grabLast = { x: p.x, y: p.y, t: now, pid: e.pointerId };
        return;
      }

      if (toolDrag && e.pointerId === dragStart?.id) {
        toolDrag.x1 = p.x;
        toolDrag.y1 = p.y;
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

      if (grabBall && grabLast?.pid === e.pointerId) {
        const b = engine.releaseGrab();
        if (b) {
          const now = performance.now();
          const dt = Math.max(1, now - grabLast.t);
          b.vx = ((p.x - grabLast.x) / dt) * 1000;
          b.vy = ((p.y - grabLast.y) / dt) * 1000;
          setHint('Thrown!');
        }
        grabBall = null;
        grabLast = null;
        return;
      }

      const tool = ui.tool;
      if (toolDrag && e.pointerId === dragStart?.id) {
        const x = Math.min(toolDrag.x0, toolDrag.x1);
        const y = Math.min(toolDrag.y0, toolDrag.y1);
        const w = Math.abs(toolDrag.x1 - toolDrag.x0);
        const h = Math.abs(toolDrag.y1 - toolDrag.y0);
        if (w < 4 && h < 4) {
          // click instead of drag
          if (tool === 'pocket') {
            engine.addPocket({ x: toolDrag.x0, y: toolDrag.y0, strength: 900, radius: 90 });
            setHint('Vortex placed.');
          } else if (tool === 'obstacle') {
            engine.addObstacle({ x, y, w: 60, h: 60 });
            setHint('Block placed.');
          }
        } else if (tool === 'trampoline') {
          engine.addTrampoline({ x, y, w, h, power: 1.7 });
          setHint('Bounce pad painted.');
        } else if (tool === 'pocket') {
          engine.addPocket({ x: x + w / 2, y: y + h / 2, strength: 900, radius: Math.max(w, h) });
          setHint('Vortex placed.');
        } else if (tool === 'obstacle') {
          engine.addObstacle({ x, y, w, h });
          setHint('Block placed.');
        }
        toolDrag = null;
        return;
      }

      if (dragStart?.id === e.pointerId) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) < 10 && ui.config.clickSpawn && !grabBall) {
          engine.spawnAt(p.x, p.y);
          setHint('Ball spawned.');
        } else if (Math.hypot(dx, dy) > 50) {
          engine.fling(dx * 6, dy * 6);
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
      if (grabBall) {
        engine.releaseGrab();
        grabBall = null;
        grabLast = null;
      }
      toolDrag = null;
    }

    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerCancel);

    // ---- stats + main loop ----
    let frames = 0;
    let fpsTime = performance.now();
    let last: number | null = null;
    const ballHist: number[] = [];
    const fpsHist: number[] = [];
    let raf = 0;

    function frame(now: number): void {
      const raw = (now - (last ?? now)) / 1000;
      const dt = Number.isFinite(raw) && raw > 0 ? Math.min(raw, MAX_DT) : 0;
      last = now;
      const t0 = performance.now();
      const { config, paused } = ui;

      if (!paused) {
        engine.resize(surface.width, surface.height);
        engine.step(dt);
      }
      const tPhys = performance.now() - t0;

      const ctx = surface.ctx;
      drawBackground(ctx, surface.width, surface.height, config.bg, config.trails);
      drawWorld(ctx, engine, toolDrag);
      drawBalls(ctx, engine, config.personality);
      if (grabBall && grabLast) drawThrowPreview(ctx, grabBall, grabLast.x, grabLast.y);

      // sound impacts
      const hits = engine.consumeImpacts();
      if (config.sound && !paused && hits.length) {
        const voices = hits.length > MAX_VOICES_PER_FRAME ? [...hits].sort((a, b) => b.inten - a.inten).slice(0, MAX_VOICES_PER_FRAME) : hits;
        for (const h of voices) audio.play(h.inten, config.volume / 100);
      }

      const tRender = performance.now() - t0;
      const balls = engine.balls.length;

      if (config.profiler && profilerSink) {
        profilerSink.textContent =
          'physics ' + tPhys.toFixed(2) + ' ms · render ' + tRender.toFixed(2) + ' ms · balls ' + String(balls);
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
    function stop(): void {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function onVisibility(): void {
      if (document.hidden) {
        stop();
        flushSave();
      } else start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    start();

    let torn = false;
    const teardown = (): void => {
      if (torn) return;
      torn = true;
      if (detach === teardown) detach = null;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      unbindGlobals();
      flushSave();
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerCancel);
      if (grabBall) engine.releaseGrab();
      surface.destroy();
      if (scene === surface) scene = null;
    };
    detach = teardown;
    return teardown;
  }

  function destroy(): void {
    detach?.();
    flushSave();
    audio.close();
  }

  // Apply the starting config to the engine and page (count follows on attach).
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
    commit,
    resetOne,
    preset,
    physPreset,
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
