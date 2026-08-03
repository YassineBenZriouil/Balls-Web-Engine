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
};

async function loadTemplate(path) {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(
      'Could not load ' + path +
      ' — serve this folder over HTTP (e.g. `python3 -m http.server`) instead of file://'
    );
  }
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.querySelector('template');
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

(async () => {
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

  function applyPhysics() {
    const c = state.config;
    engine.setParams({
      gravity: lerp(300, 2800, c.gravity / 100),
      bounce: (c.bounce / 100) * 0.96,
      jiggle: c.jiggle / 100,
      friction: (c.friction / 100) * 6,
    });
  }

  function applyVisuals() {
    engine.setStyle({ color: state.config.color, rainbow: state.config.rainbow });
    engine.setRadius(state.config.size);
  }

  function applyCount() {
    engine.setCount(state.config.count);
  }

  function reset() {
    state.config = { ...DEFAULTS };
    controls.set(state.config);
    applyPhysics();
    applyVisuals();
    applyCount();
  }

  const controls = Controls.init(document.getElementById('controls-mount'), controlsTpl, {
    change(key, value) {
      state.config[key] = value;
      if (key === 'gravity' || key === 'jiggle' || key === 'bounce' || key === 'friction') {
        applyPhysics();
      } else if (key === 'color' || key === 'rainbow') {
        applyVisuals();
      } else if (key === 'size') {
        applyVisuals();
      } else if (key === 'count') {
        applyCount();
      }
    },
    reset,
    pause() {
      state.running = !state.running;
      controls.setPaused(!state.running);
    },
    hop() {
      engine.hop(500 + state.config.gravity * 22);
    },
  });

  scene.el.addEventListener('pointerdown', (e) => {
    const rect = scene.el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    engine.poke(x, y, 130, 260);
  });

  reset();

  const statBalls = document.getElementById('stat-balls');
  const statFps = document.getElementById('stat-fps');

  let frames = 0;
  let fpsTime = performance.now();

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
      statFps.textContent = Math.round((frames * 1000) / (now - fpsTime));
      statBalls.textContent = balls.length;
      frames = 0;
      fpsTime = now;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
