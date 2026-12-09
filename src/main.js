import './main.css';
import './components/controls/controls.css';
import './components/scene/scene.css';
import './components/ball/ball.css';
import './components/physics/physics.css';

import Ball from './components/ball/ball.js';
import Scene from './components/scene/scene.js';
import Physics from './components/physics/physics.js';
import Controls from './components/controls/controls.js';

import ballHtml from './components/ball/ball.html?raw';
import sceneHtml from './components/scene/scene.html?raw';
import physicsHtml from './components/physics/physics.html?raw';
import controlsHtml from './components/controls/controls.html?raw';

const DEFAULTS = {
  count: 80,
  size: 16,
  gravity: 50,
  jiggle: 50,
  bounce: 70,
  friction: 20,
  color: '#ff5b5b',
  rainbow: false,
  bg: '#0f1115',
  grid: false,
  reducedMotion: false,
  highContrast: false,
  theme: 'dark',
  wind: 0,
  turbulence: 0,
  timeScale: 100,
  volume: 0,
  sound: false,
  trails: false,
  sticky: false,
  split: false,
  personality: false,
  massVary: false,
  ballTypeMode: 'normal',
  clickSpawn: false,
  grabThrow: true,
  profiler: false,
};

const PRESETS = {
  neon: { count: 120, size: 14, color: '#ff2df7', rainbow: true, bg: '#0a0014', jiggle: 70, bounce: 80, gravity: 60, friction: 10 },
  pastel: { count: 100, size: 22, color: '#ffb3c6', rainbow: true, bg: '#fff6f9', jiggle: 40, bounce: 55, gravity: 35, friction: 30 },
  ocean: { count: 90, size: 18, color: '#38bdf8', rainbow: false, bg: '#062033', jiggle: 30, bounce: 60, gravity: 45, friction: 25 },
  fire: { count: 140, size: 12, color: '#ff7a1a', rainbow: true, bg: '#1c0500', jiggle: 90, bounce: 90, gravity: 75, friction: 5 },
};

const STORAGE_KEY = 'balls-config';
const ONBOARD_KEY = 'balls-onboard';

const LABELS = {
  count: 'ball count',
  size: 'ball size',
  gravity: 'weight',
  jiggle: 'jiggliness',
  bounce: 'bounciness',
  friction: 'friction',
  color: 'ball color',
  bg: 'background',
  rainbow: 'rainbow',
  grid: 'background grid',
  theme: 'theme',
  reducedMotion: 'reduced motion',
  highContrast: 'high contrast',
  wind: 'wind',
  turbulence: 'turbulence',
  timeScale: 'time scale',
  volume: 'sound volume',
  sound: 'impact sounds',
  trails: 'motion trails',
  sticky: 'sticky surfaces',
  split: 'split and merge',
  personality: 'personality',
  massVary: 'mass variation',
  ballTypeMode: 'ball types',
  clickSpawn: 'click to spawn',
  grabThrow: 'grab and throw',
  profiler: 'profiler',
};

const RANGES = {
  count: [1, 300],
  size: [4, 60],
  gravity: [1, 100],
  jiggle: [0, 100],
  bounce: [0, 100],
  friction: [0, 100],
  wind: [0, 100],
  turbulence: [0, 100],
  timeScale: [10, 200],
  volume: [0, 100],
};

const SLIDER_KEYS = Object.keys(RANGES);

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

function parseTemplate(html, name) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tpl = doc.querySelector('template');
  if (!tpl) throw new Error('No <template> found in "' + name + '".');
  return tpl;
}

function showError(err) {
  const el = document.createElement('div');
  el.className = 'fatal-error';
  el.innerHTML = '<h2>Balls failed to start</h2><p>' + escapeHtml(String(err && err.message || err)) + '</p>' +
    '<p class="small">Run <code>npm run dev</code> in the project folder and open the URL it prints.</p>';
  document.body.appendChild(el);
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

(async () => {
  try {
    const ballTpl = parseTemplate(ballHtml, 'ball.html');
    const sceneTpl = parseTemplate(sceneHtml, 'scene.html');
    const physicsTpl = parseTemplate(physicsHtml, 'physics.html');
    const controlsTpl = parseTemplate(controlsHtml, 'controls.html');

    Ball.init(ballTpl);
    Physics.init(physicsTpl);

    const scene = Scene.create(document.getElementById('scene-mount'), sceneTpl);
    const engine = Physics.create({ w: scene.width, h: scene.height });

    const state = { running: true, config: { ...DEFAULTS } };
    const activeKeys = new Set();
    const undoStack = [];
    const redoStack = [];
    let saveTimer = 0;

    // ---- helpers ----
    function toast(msg, type = 'info') {
      const wrap = document.getElementById('toasts');
      if (!wrap) return;
      const el = document.createElement('div');
      el.className = 'toast toast-' + type;
      el.textContent = msg;
      wrap.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600);
    }

    function setHint(text) {
      const el = document.getElementById('status-hint');
      if (!el) return;
      el.textContent = text;
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    }

    function persist() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.config)); } catch (e) { /* ignore */ }
        try {
          const h = 'cfg=' + encodeURIComponent(JSON.stringify(state.config));
          history.replaceState(null, '', '#' + h);
        } catch (e) { /* ignore */ }
      }, 250);
    }

    function applyTheme() {
      const t = state.config.theme;
      let resolved = t;
      if (t === 'auto') {
        resolved = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      }
      document.documentElement.dataset.theme = resolved;
    }

    function toggleTheme() {
      const order = ['dark', 'light', 'auto'];
      const next = order[(order.indexOf(state.config.theme) + 1) % order.length];
      change('theme', next);
    }

    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

    function setFavicon(color) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const x = c.getContext('2d');
        x.fillStyle = color;
        x.beginPath();
        x.arc(16, 16, 14, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = 'rgba(255,255,255,0.35)';
        x.beginPath();
        x.arc(11, 10, 4, 0, Math.PI * 2);
        x.fill();
        let link = document.querySelector('link[rel="icon"]');
        if (!link) {
          link = document.createElement('link');
          link.rel = 'icon';
          document.head.appendChild(link);
        }
        link.href = c.toDataURL('image/png');
      } catch (e) { /* ignore */ }
    }

    if (window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: light)');
      const onChange = () => { if (state.config.theme === 'auto') applyTheme(); };
      media.addEventListener ? media.addEventListener('change', onChange) : media.addListener(onChange);
    }

    function applyPhysics() {
      const c = state.config;
      engine.setParams({
        gravity: lerp(300, 2800, c.gravity / 100),
        bounce: (c.bounce / 100) * 0.96,
        jiggle: c.jiggle / 100,
        friction: (c.friction / 100) * 6,
        calm: c.reducedMotion ? 1 : 0,
        wind: (c.wind / 100) * 700,
        turbulence: (c.turbulence / 100) * 420,
        timeScale: c.timeScale / 100,
        sticky: !!c.sticky,
        split: !!c.split,
        personality: !!c.personality,
        massVary: c.massVary ? 1.8 : 0,
        ballTypeMode: c.ballTypeMode || 'normal',
        trails: !!c.trails,
        sound: c.sound ? (c.volume / 100) : 0,
      });
    }

    function applyVisuals() {
      engine.setStyle({ color: state.config.color, rainbow: state.config.rainbow });
      engine.setRadius(state.config.size);
      scene.setGrid(!!state.config.grid);
      setFavicon(state.config.color);
    }

    function applyCount() {
      engine.setCount(state.config.count);
    }

    function applyConfig(conf) {
      state.config = { ...conf };
      applyPhysics();
      applyVisuals();
      applyCount();
      controls.set(state.config);
      applyTheme();
      document.body.classList.toggle('reduced-motion', !!state.config.reducedMotion);
      document.body.classList.toggle('high-contrast', !!state.config.highContrast);
      persist();
    }

    // ---- history ----
    function pushHistory() {
      undoStack.push({ ...state.config });
      if (undoStack.length > 50) undoStack.shift();
      redoStack.length = 0;
    }
    function undoStep() {
      if (!undoStack.length) { setHint('Nothing to undo.'); return; }
      redoStack.push({ ...state.config });
      const prev = undoStack.pop();
      applyConfig(prev);
      setHint('Undid last change.');
    }
    function redoStep() {
      if (!redoStack.length) { setHint('Nothing to redo.'); return; }
      undoStack.push({ ...state.config });
      const next = redoStack.pop();
      applyConfig(next);
      setHint('Redid last change.');
    }

    // ---- actions ----
    function change(key, value, forceHistory = false) {
      const isSlider = SLIDER_KEYS.includes(key);
      if (!isSlider || forceHistory || !activeKeys.has(key)) {
        pushHistory();
        if (isSlider && !forceHistory) activeKeys.add(key);
      }
      state.config[key] = value;
      applyConfig(state.config);
      setHint('Adjusted ' + LABELS[key] + '.');
    }

    function commit(key) {
      activeKeys.delete(key);
      persist();
    }

    function resetOne(key) {
      pushHistory();
      state.config[key] = DEFAULTS[key];
      applyConfig(state.config);
      setHint('Reset ' + LABELS[key] + ' to default.');
      toast('Reset ' + LABELS[key], 'info');
    }

    function preset(name) {
      const p = PRESETS[name];
      if (!p) return;
      pushHistory();
      const keep = { theme: state.config.theme, reducedMotion: state.config.reducedMotion, highContrast: state.config.highContrast };
      applyConfig({ ...DEFAULTS, ...p, ...keep });
      setHint('Applied the ' + name + ' preset.');
      toast(name + ' preset applied', 'ok');
    }

    function reset() {
      pushHistory();
      engine.clearWorld();
      setTool(null);
      applyConfig({ ...DEFAULTS, count: smartCount() });
      setHint('Scene reset to defaults.');
      toast('Scene reset', 'info');
    }

    function togglePause() {
      state.running = !state.running;
      controls.setPaused(!state.running);
      setHint(state.running ? 'Resumed.' : 'Paused.');
    }

    function hop() {
      engine.hop(500 + state.config.gravity * 22);
      setHint('HOP! All balls launched.');
    }

    function slowHop() {
      engine.slowHop(900 + state.config.gravity * 30);
      setHint('Slow motion… then HOP!');
    }

    function layout(name) {
      engine.layout(name);
      setHint('Arranged balls in a ' + name + ' layout.');
    }

    function physPreset(name) {
      const map = {
        moon: { gravity: 8, bounce: 75, jiggle: 40, friction: 15, wind: 0, turbulence: 0 },
        slime: { gravity: 30, bounce: 15, jiggle: 95, friction: 60, wind: 0, turbulence: 25 },
        pinball: { gravity: 80, bounce: 95, jiggle: 50, friction: 5, wind: 0, turbulence: 5 },
      };
      const p = map[name];
      if (!p) return;
      pushHistory();
      state.config = { ...state.config, ...p };
      applyConfig(state.config);
      setHint('Applied the ' + name + ' physics preset.');
      toast(name + ' physics preset', 'ok');
    }

    function exportPng() {
      try {
        const canvas = scene.el.querySelector('canvas');
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = 'balls-scene.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setHint('Exported scene as PNG.');
        toast('PNG exported', 'ok');
      } catch (err) {
        toast('Could not export PNG', 'error');
      }
    }

    function clearWorld() {
      engine.clearWorld();
      setTool(null);
      setHint('Removed all drawn objects.');
      toast('World cleared', 'info');
    }

    let activeTool = null;
    function setTool(tool) {
      activeTool = tool;
      controls.setTool(tool);
      if (tool) setHint(tool === 'trampoline' ? 'Drag to paint a bounce pad. Right-click a pad to delete.' :
        tool === 'pocket' ? 'Drag to place a vortex (pull). Right-click to delete.' :
        'Drag to place a block. Right-click a block to delete.');
    }

    function bumpCount(delta) {
      pushHistory();
      state.config.count = clamp(state.config.count + delta, RANGES.count[0], RANGES.count[1]);
      applyConfig(state.config);
      setHint('Ball count: ' + Math.round(state.config.count));
    }

    function copyLink() {
      const url = location.origin + location.pathname + '#cfg=' + encodeURIComponent(JSON.stringify(state.config));
      const done = () => { setHint('Share link copied to clipboard.'); toast('Share link copied', 'ok'); };
      const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy link', 'error'); }
        ta.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(fallback);
      } else fallback();
    }

    function smartCount() {
      const w = Math.max(300, window.innerWidth - 320);
      const h = Math.max(200, window.innerHeight - 100);
      return Math.max(10, Math.min(200, Math.round((w * h) / 5000)));
    }

    // ---- controls ----
    const controls = Controls.init(document.getElementById('controls-mount'), controlsTpl, {
      change,
      commit,
      resetOne,
      preset,
      reset,
      pause: togglePause,
      hop,
      slowHop,
      layout,
      physPreset,
      tool: setTool,
      exportPng,
      clearWorld,
      copyLink,
    });

    // ---- initial config: URL hash > saved > defaults(+smart count) ----
    let initial = null;
    const hashMatch = location.hash.match(/cfg=([^&]*)/);
    if (hashMatch) {
      try { initial = JSON.parse(decodeURIComponent(hashMatch[1])); } catch (e) { initial = null; }
    }
    if (!initial) {
      try { initial = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { initial = null; }
    }
    if (!initial) initial = { ...DEFAULTS, count: smartCount() };
    applyConfig({ ...DEFAULTS, ...initial });

    // ---- keyboard shortcuts ----
    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); togglePalette(); return; }
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redoStep() : undoStep(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redoStep(); return; }

      if (e.key === ' ') { e.preventDefault(); togglePause(); }
      else if (e.key === 'h' || e.key === 'H') hop();
      else if (e.key === 'r' || e.key === 'R') reset();
      else if (e.key === '[') bumpCount(-10);
      else if (e.key === ']') bumpCount(10);
      else if (e.key === 'Escape') { closePalette(); closeOnboarding(); if (activeTool) setTool(null); }
    });

    // ---- gestures: tap poke, drag fling, pinch size, grab-throw, tools ----
    const pointers = new Map();
    let dragStart = null;
    let pinchDist = null;
    let grabBall = null;
    let grabLast = null;
    let toolDrag = null;

    function sceneXY(e) {
      const rect = scene.el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    scene.el.addEventListener('contextmenu', (e) => e.preventDefault());

    scene.el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { scene.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const p = sceneXY(e);
      const rightClick = e.button === 2;

      if (activeTool) {
        if (rightClick) {
          engine.removeWorldAt(p.x, p.y);
          return;
        }
        toolDrag = { type: activeTool, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }

      if (rightClick) {
        if (engine.removeAt(p.x, p.y)) setHint('Ball removed.');
        return;
      }

      // grab-and-throw
      if (state.config.grabThrow) {
        const b = engine.grab(p.x, p.y);
        if (b) {
          grabBall = b;
          grabLast = { x: p.x, y: p.y, t: performance.now(), pid: e.pointerId };
          return;
        }
      }

      engine.poke(p.x, p.y, 130, 160);
      if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });

    scene.el.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = sceneXY(e);

      if (grabBall && e.pointerId === grabLast?.pid) {
        const now = performance.now();
        const dt = Math.max(1, now - grabLast.t);
        grabBall.vx = (p.x - grabLast.x) / dt * 1000 * 0.5;
        grabBall.vy = (p.y - grabLast.y) / dt * 1000 * 0.5;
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
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist === null) { pinchDist = d; return; }
        const delta = (d - pinchDist) * 0.04;
        if (Math.abs(delta) >= 0.5) {
          pinchDist = d;
          if (!activeKeys.has('size')) { activeKeys.add('size'); pushHistory(); }
          state.config.size = clamp(state.config.size + delta, RANGES.size[0], RANGES.size[1]);
          applyConfig(state.config);
        }
      }
    });

    scene.el.addEventListener('pointerup', (e) => {
      const p = sceneXY(e);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = null;

      if (grabBall && e.pointerId === grabLast?.pid) {
        const b = engine.releaseGrab();
        if (b) {
          const now = performance.now();
          const dt = Math.max(1, now - grabLast.t);
          b.vx = (p.x - grabLast.x) / dt * 1000;
          b.vy = (p.y - grabLast.y) / dt * 1000;
          setHint('Thrown!');
        }
        grabBall = null;
        grabLast = null;
        return;
      }

      if (toolDrag && e.pointerId === dragStart?.id) {
        const x = Math.min(toolDrag.x0, toolDrag.x1);
        const y = Math.min(toolDrag.y0, toolDrag.y1);
        const w = Math.abs(toolDrag.x1 - toolDrag.x0);
        const h = Math.abs(toolDrag.y1 - toolDrag.y0);
        if (w < 4 && h < 4) {
          // click instead of drag
          if (activeTool === 'pocket') {
            engine.addPocket({ x: toolDrag.x0, y: toolDrag.y0, strength: 900, radius: 90 });
            setHint('Vortex placed.');
          } else if (activeTool === 'obstacle') {
            engine.addObstacle({ x: x, y: y, w: 60, h: 60 });
            setHint('Block placed.');
          }
        } else {
          if (activeTool === 'trampoline') {
            engine.addTrampoline({ x, y, w, h, power: 1.7 });
            setHint('Bounce pad painted.');
          } else if (activeTool === 'pocket') {
            engine.addPocket({ x: x + w / 2, y: y + h / 2, strength: 900, radius: Math.max(w, h) });
            setHint('Vortex placed.');
          } else if (activeTool === 'obstacle') {
            engine.addObstacle({ x, y, w, h });
            setHint('Block placed.');
          }
        }
        toolDrag = null;
        return;
      }

      if (dragStart && e.pointerId === dragStart.id) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) < 10 && state.config.clickSpawn && !grabBall) {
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
    });

    scene.el.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = null;
      dragStart = null;
      if (grabBall) { engine.releaseGrab(); grabBall = null; grabLast = null; }
      toolDrag = null;
    });

    // ---- command palette ----
    const paletteEl = document.getElementById('palette');
    const paletteInput = document.getElementById('palette-input');
    const paletteList = document.getElementById('palette-list');
    let paletteMatches = [];

    const paletteCommands = [
      { label: 'Reset scene', keyword: 'reset', run: () => reset() },
      { label: 'Pause / play', keyword: 'pause', run: () => togglePause() },
      { label: 'HOP all balls', keyword: 'hop', run: () => hop() },
      ...Object.keys(PRESETS).map((name) => ({ label: 'Preset: ' + name, keyword: name, run: () => preset(name) })),
      ...SLIDER_KEYS.map((key) => ({
        label: 'Set ' + LABELS[key] + ' to …',
        keyword: key,
        apply: (v) => {
          const n = parseFloat(String(v).replace(/[^0-9.]/g, ''));
          change(key, Number.isFinite(n) ? clamp(n, RANGES[key][0], RANGES[key][1]) : DEFAULTS[key], true);
        },
      })),
      { label: 'Theme: light', keyword: 'theme', apply: (v) => change('theme', v || 'light') },
      { label: 'Theme: dark', keyword: 'theme', apply: (v) => change('theme', v || 'dark') },
      { label: 'Theme: auto', keyword: 'theme', apply: (v) => change('theme', v || 'auto') },
      { label: 'Rainbow on', keyword: 'rainbow', apply: (v) => change('rainbow', true) },
      { label: 'Rainbow off', keyword: 'rainbow', apply: (v) => change('rainbow', false) },
      { label: 'Toggle grid', keyword: 'grid', apply: () => change('grid', !state.config.grid) },
      { label: 'Toggle reduced motion', keyword: 'reduced', apply: () => change('reducedMotion', !state.config.reducedMotion) },
      { label: 'Toggle high contrast', keyword: 'contrast', apply: () => change('highContrast', !state.config.highContrast) },
      { label: 'Toggle trails', keyword: 'trails', apply: () => change('trails', !state.config.trails) },
      { label: 'Toggle sound', keyword: 'sound', apply: () => change('sound', !state.config.sound) },
      { label: 'Toggle sticky', keyword: 'sticky', apply: () => change('sticky', !state.config.sticky) },
      { label: 'Toggle split & merge', keyword: 'split', apply: () => change('split', !state.config.split) },
      { label: 'Layout: circle', keyword: 'circle', run: () => layout('circle') },
      { label: 'Layout: grid', keyword: 'grid2', run: () => layout('grid') },
      { label: 'Layout: pyramid', keyword: 'pyramid', run: () => layout('pyramid') },
      { label: 'Layout: explosion', keyword: 'explosion', run: () => layout('explosion') },
      { label: 'Physics: moon', keyword: 'moon', run: () => physPreset('moon') },
      { label: 'Physics: slime', keyword: 'slime', run: () => physPreset('slime') },
      { label: 'Physics: pinball', keyword: 'pinball', run: () => physPreset('pinball') },
      { label: 'Export PNG', keyword: 'export', run: () => exportPng() },
    ];

    function renderPalette(q) {
      const qq = q.trim().toLowerCase();
      const [kw] = qq.split(/\s+/);
      let matches = kw ? paletteCommands.filter((c) => c.keyword === kw) : [];
      if (!matches.length) matches = paletteCommands.filter((c) => c.label.toLowerCase().includes(qq));
      paletteMatches = matches;
      paletteList.innerHTML = '';
      matches.slice(0, 10).forEach((c) => {
        const li = document.createElement('li');
        li.textContent = c.label;
        li.addEventListener('click', () => runCommand(c, qq.replace(/^\S+\s*/, '')));
        paletteList.appendChild(li);
      });
      if (!matches.length) {
        const li = document.createElement('li');
        li.className = 'empty';
        li.textContent = 'No matching command';
        paletteList.appendChild(li);
      }
    }

    function pickCommand(kw, value) {
      let list = paletteCommands.filter((c) => c.keyword === kw);
      if (list.length > 1 && value) {
        const v = String(value).toLowerCase();
        list = list.filter((c) => c.label.toLowerCase().includes(v));
      }
      return list[0];
    }

    function runCommand(c, value) {
      if (c.apply) c.apply(value);
      else if (c.run) c.run();
      closePalette();
    }

    function openPalette() {
      paletteEl.classList.remove('hidden');
      paletteInput.value = '';
      renderPalette('');
      paletteInput.focus();
    }
    function closePalette() {
      paletteEl.classList.add('hidden');
      paletteInput.blur();
    }
    function togglePalette() {
      paletteEl.classList.contains('hidden') ? openPalette() : closePalette();
    }

    paletteInput.addEventListener('input', () => renderPalette(paletteInput.value));
    paletteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const qq = paletteInput.value.trim().toLowerCase();
        const [kw, ...rest] = qq.split(/\s+/);
        const c = pickCommand(kw, rest.join(' ')) || paletteMatches[0];
        if (c) runCommand(c, rest.join(' '));
      } else if (e.key === 'Escape') {
        closePalette();
      }
    });

    // ---- onboarding ----
    const onboardEl = document.getElementById('onboard');
    function dismissOnboarding() {
      onboardEl.classList.add('hidden');
      try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) { /* ignore */ }
    }
    function closeOnboarding() { onboardEl.classList.add('hidden'); }
    function maybeOnboarding() {
      let seen = false;
      try { seen = !!localStorage.getItem(ONBOARD_KEY); } catch (e) { /* ignore */ }
      if (seen) return;
      onboardEl.classList.remove('hidden');
      document.getElementById('onboard-dismiss').addEventListener('click', dismissOnboarding);
      onboardEl.addEventListener('click', (e) => { if (e.target === onboardEl) dismissOnboarding(); });
    }

    // ---- stats + main loop ----
    const statBalls = document.getElementById('stat-balls');
    const statFps = document.getElementById('stat-fps');
    const sparkBalls = document.getElementById('spark-balls');
    const sparkFps = document.getElementById('spark-fps');
    let frames = 0;
    let fpsTime = performance.now();
    const ballHist = [];
    const fpsHist = [];

    function updateSpark(poly, hist) {
      const max = Math.max(...hist);
      const W = 40, H = 14;
      const pts = hist.map((v, i) => {
        const x = (i / (hist.length - 1)) * W;
        const y = H - (max > 0 ? (v / max) : 1) * (H - 2) - 1;
        return x.toFixed(1) + ',' + y.toFixed(1);
      });
      poly.setAttribute('points', pts.join(' '));
    }

    // ---- audio engine ----
    let audioCtx = null;
    function playImpact(inten) {
      try {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          audioCtx = new AC();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const vol = (state.config.sound ? state.config.volume / 100 : 0) * 0.5;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(90 + inten * 140, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.12);
        gain.gain.setValueAtTime(Math.max(0.001, vol * inten), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      } catch (e) { /* ignore */ }
    }

    // ---- world rendering ----
    function drawWorld(ctx) {
      for (const o of engine.obstacles) {
        ctx.fillStyle = 'rgba(90,120,150,0.35)';
        ctx.strokeStyle = 'rgba(130,170,200,0.8)';
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }
      for (const t of engine.trampolines) {
        ctx.fillStyle = 'rgba(255,170,60,0.3)';
        ctx.strokeStyle = 'rgba(255,190,90,0.9)';
        ctx.lineWidth = 2;
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.strokeRect(t.x, t.y, t.w, t.h);
      }
      for (const p of engine.pockets) {
        const strong = p.strength < 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = strong ? 'rgba(120,80,220,0.25)' : 'rgba(60,200,255,0.25)';
        ctx.fill();
        ctx.strokeStyle = strong ? 'rgba(160,120,255,0.9)' : 'rgba(90,220,255,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
        const r2 = p.radius * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r2, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (toolDrag) {
        const x = Math.min(toolDrag.x0, toolDrag.x1);
        const y = Math.min(toolDrag.y0, toolDrag.y1);
        const w = Math.abs(toolDrag.x1 - toolDrag.x0);
        const h = Math.abs(toolDrag.y1 - toolDrag.y0);
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, Math.max(w, 4), Math.max(h, 4));
        ctx.setLineDash([]);
      }
    }

    function hexToRgb(hex) {
      const m = String(hex).replace('#', '');
      const full = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
      return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
    }

    const profilerEl = document.getElementById('profiler');

    function frame(now) {
      const dt = Math.min((now - (frame.last ?? now)) / 1000, 0.033);
      frame.last = now;
      const t0 = performance.now();

      if (state.running) {
        engine.resize(scene.width, scene.height);
        engine.step(dt);
      }
      const tPhys = performance.now() - t0;

      const ctx = scene.ctx;
      const balls = engine.balls;

      if (state.config.trails) {
        const rgb = hexToRgb(state.config.bg);
        ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.18)`;
        ctx.fillRect(0, 0, scene.width, scene.height);
      } else {
        scene.clear(state.config.bg);
      }

      drawWorld(ctx);

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const sprite = engine.spriteFor(b);
        const sx = 1 + b.s;
        const sy = 1 - b.s;
        const d = b.r * 2;
        if (state.config.personality) {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.spin);
          ctx.drawImage(sprite, -b.r * sx, -b.r * sy, d * sx, d * sy);
          ctx.restore();
        } else {
          ctx.drawImage(sprite, b.x - b.r * sx, b.y - b.r * sy, d * sx, d * sy);
        }
      }

      // grab-and-throw velocity preview
      if (grabBall && grabLast) {
        const g = grabLast;
        const vx = grabBall.vx, vy = grabBall.vy;
        const len = Math.min(140, Math.hypot(vx, vy) * 0.15);
        if (len > 4) {
          const ux = vx / (Math.hypot(vx, vy) || 1);
          const uy = vy / (Math.hypot(vx, vy) || 1);
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(g.x, g.y);
          ctx.lineTo(g.x + ux * len, g.y + uy * len);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(g.x + ux * len, g.y + uy * len, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // sound impacts
      if (state.config.sound && state.running) {
        const hits = engine.consumeImpacts();
        for (const h of hits) playImpact(h.inten);
      } else {
        engine.consumeImpacts();
      }

      const tRender = performance.now() - t0;

      if (state.config.profiler && profilerEl) {
        profilerEl.textContent = 'physics ' + tPhys.toFixed(2) + ' ms · render ' + tRender.toFixed(2) + ' ms · balls ' + balls.length;
      }

      frames++;
      if (now - fpsTime >= 500) {
        const fps = Math.round((frames * 1000) / (now - fpsTime));
        statFps.textContent = fps;
        statBalls.textContent = balls.length;
        ballHist.push(balls.length);
        fpsHist.push(fps);
        if (ballHist.length > 20) ballHist.shift();
        if (fpsHist.length > 20) fpsHist.shift();
        updateSpark(sparkBalls, ballHist);
        updateSpark(sparkFps, fpsHist);
        frames = 0;
        fpsTime = now;
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    maybeOnboarding();

    const loaderEl = document.getElementById('loader');
    if (loaderEl) {
      requestAnimationFrame(() => loaderEl.classList.add('hide'));
      setTimeout(() => { if (loaderEl.parentNode) loaderEl.remove(); }, 400);
    }
  } catch (err) {
    showError(err);
  }
})();
