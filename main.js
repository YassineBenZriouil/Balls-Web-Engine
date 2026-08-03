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
};

const RANGES = {
  count: [1, 300],
  size: [4, 60],
  gravity: [1, 100],
  jiggle: [0, 100],
  bounce: [0, 100],
  friction: [0, 100],
};

const SLIDER_KEYS = Object.keys(RANGES);

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

async function loadTemplate(path) {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error('Could not load "' + path + '" (' + res.status + '). Serve this folder over HTTP, e.g. `python3 -m http.server` in the Balls folder.');
  }
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tpl = doc.querySelector('template');
  if (!tpl) throw new Error('No <template> found in "' + path + '".');
  return tpl;
}

function showError(err) {
  const el = document.createElement('div');
  el.className = 'fatal-error';
  el.innerHTML = '<h2>Balls failed to start</h2><p>' + escapeHtml(String(err && err.message || err)) + '</p>' +
    '<p class="small">If you opened this via file://, run <code>python3 -m http.server</code> in the project folder and open <code>http://localhost:8000</code>.</p>';
  document.body.appendChild(el);
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

(async () => {
  try {
    const [ballTpl, sceneTpl, physicsTpl, controlsTpl] = await Promise.all([
      loadTemplate('components/ball/ball.html'),
      loadTemplate('components/scene/scene.html'),
      loadTemplate('components/physics/physics.html'),
      loadTemplate('components/controls/controls.html'),
    ]);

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
      else if (e.key === 'Escape') { closePalette(); closeOnboarding(); }
    });

    // ---- gestures: tap poke, drag fling, pinch size ----
    const pointers = new Map();
    let dragStart = null;
    let pinchDist = null;

    scene.el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { scene.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const rect = scene.el.getBoundingClientRect();
      engine.poke(e.clientX - rect.left, e.clientY - rect.top, 130, 160);
      if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });

    scene.el.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = null;
      if (dragStart && e.pointerId === dragStart.id) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) > 50) {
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

    function frame(now) {
      const dt = Math.min((now - (frame.last ?? now)) / 1000, 0.033);
      frame.last = now;

      if (state.running) {
        engine.resize(scene.width, scene.height);
        engine.step(dt);
      }

      scene.clear(state.config.bg);

      const ctx = scene.ctx;
      const balls = engine.balls;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const sprite = engine.spriteFor(b);
        const sx = 1 + b.s;
        const sy = 1 - b.s;
        const d = b.r * 2;
        ctx.drawImage(sprite, b.x - b.r * sx, b.y - b.r * sy, d * sx, d * sy);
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
