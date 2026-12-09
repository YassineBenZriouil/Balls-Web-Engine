import Ball from '../ball/ball.js';

const Physics = (() => {
  let defaults = {};

  const REST_EPS = 36;   // px/s below which a contact is treated as resting (no bounce)

  const TYPE_MODS = {
    normal: { mass: 1, bounce: 1, sticky: false },
    sticky: { mass: 1, bounce: 0.4, sticky: true },
    bouncy: { mass: 1, bounce: 1.5, sticky: false },
    heavy: { mass: 3, bounce: 0.85, sticky: false },
    light: { mass: 0.4, bounce: 1.2, sticky: false },
  };
  const TYPE_NAMES = Object.keys(TYPE_MODS);

  function init(template) {
    const json = template.content.querySelector('script[type="application/json"]');
    if (json) {
      try { defaults = JSON.parse(json.textContent); } catch (e) { defaults = {}; }
    }
  }

  function create(bounds) {
    const balls = [];
    const params = {
      gravity: defaults.gravity ?? 1250,
      bounce: defaults.bounce ?? 0.72,
      jiggle: defaults.jiggle ?? 0.5,
      friction: defaults.friction ?? 0.3,
      drag: defaults.drag ?? 0.12,
      floorFriction: defaults.floorFriction ?? 0.03,
      calm: 0,
      wind: 0,
      turbulence: 0,
      timeScale: 1,
      sticky: false,
      split: false,
      massVary: 0,
      trails: false,
      personality: false,
      ballTypeMode: 'normal',
    };
    let style = { color: '#ff5b5b', rainbow: false };
    let radius = 16;
    let count = 0;
    const spriteCache = new Map();
    let w = bounds?.w ?? 800, h = bounds?.h ?? 600;
    let simTime = 0;
    let typeSeq = 0;

    // static world objects
    const trampolines = [];
    const pockets = [];
    const obstacles = [];
    const impacts = [];

    // slow-mo HOP timer
    let slowmoT = 0;
    let slowmoF = 0.12;
    let slowmoLaunch = null;

    let grabbed = null;

    function noise(x, y, t) {
      return Math.sin(x * 0.012 + t * 2.1) + Math.sin(y * 0.015 - t * 1.7) + Math.sin((x + y) * 0.007 + t * 2.6);
    }

    function pickColor(b) {
      if (style.rainbow) {
        b.hue = Math.floor(Math.random() * 360);
        return `hsl(${b.hue} 85% 60%)`;
      }
      b.hue = undefined;
      return style.color;
    }

    function pickType() {
      const mode = params.ballTypeMode;
      if (mode === 'normal') return 'normal';
      if (mode === 'random') return TYPE_NAMES[Math.floor(Math.random() * TYPE_NAMES.length)];
      // mixed: cycle through the 5 types evenly
      return TYPE_NAMES[typeSeq++ % TYPE_NAMES.length];
    }

    function massFactor(type) {
      const m = TYPE_MODS[type]?.mass ?? 1;
      const vary = params.massVary;
      if (vary > 0) {
        return m * (1 + (Math.random() - 0.5) * vary);
      }
      return m;
    }

    function spawn() {
      const type = pickType();
      const b = {
        x: Math.random() * w,
        y: Math.random() * (h * 0.5),
        vx: (Math.random() - 0.5) * 600,
        vy: -Math.random() * 500 - 100,
        r: radius,
        mass: radius * radius * massFactor(type),
        color: style.color,
        hue: undefined,
        s: 0,
        sv: 0,
        contact: false,
        type,
        massF: TYPE_MODS[type]?.mass ?? 1,
        spin: 0,
        spinV: (Math.random() - 0.5) * 6,
        wobble: Math.random() * Math.PI * 2,
        charSeed: Math.random(),
        trail: [],
      };
      b.color = pickColor(b);
      balls.push(b);
    }

    // dir = +1 squashes the ball flat (floor/ceiling), -1 squashes sideways (walls)
    function impact(b, speed, dir) {
      if (speed < REST_EPS) return;
      const P = params;
      const amp = P.jiggle * (1 - P.calm * 0.85) * (0.00018 + 0.00005 * Math.min(speed, 2000) / 1000);
      b.sv += dir * Math.min(speed * amp, 0.35);
      if (P.sound > 0) {
        impacts.push({ sp: speed, x: b.x, y: b.y, inten: Math.min(1, speed / 900) });
      }
    }

    function collide(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const rr = a.r + b.r;
      let d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      if (d2 < 0.0001) { d2 = 0.0001; }
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const overlap = rr - d;
      const inv = 1 / (a.mass + b.mass);

      a.x -= nx * overlap * a.mass * inv;
      a.y -= ny * overlap * a.mass * inv;
      b.x += nx * overlap * b.mass * inv;
      b.y += ny * overlap * b.mass * inv;

      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) return;
      a.contact = true;
      b.contact = true;

      const ea = TYPE_MODS[a.type]?.bounce ?? 1;
      const eb = TYPE_MODS[b.type]?.bounce ?? 1;
      const e = rel > REST_EPS ? params.bounce * (ea + eb) * 0.5 : 0;
      const j = -(1 + e) * rel * (a.mass * b.mass * inv);
      a.vx += nx * j / a.mass;
      a.vy += ny * j / a.mass;
      b.vx -= nx * j / b.mass;
      b.vy -= ny * j / b.mass;

      const tx = -ny, ty = nx;
      const relT = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty;
      const mu = params.friction * 0.15;
      const maxJt = mu * Math.abs(j);
      const jt = Math.max(-maxJt, Math.min(maxJt, -relT * (a.mass * b.mass * inv)));
      a.vx += tx * jt / a.mass;
      a.vy += ty * jt / a.mass;
      b.vx -= tx * jt / b.mass;
      b.vy -= ty * jt / b.mass;

      if (rel > REST_EPS) {
        const dir = Math.abs(ny) > 0.5 ? 1 : -1;
        const amp = params.jiggle * (1 - params.calm * 0.85) * (0.00018 + 0.00005 * Math.min(rel, 2000) / 1000);
        const squash = Math.min(rel * amp, 0.3);
        a.sv += dir * squash;
        b.sv += dir * squash;
        if (params.sound > 0) {
          impacts.push({ sp: rel, x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5, inten: Math.min(1, rel / 900) });
        }
      }

      // splitting & merging (deferred)
      if (params.split) {
        if (rel > 900 && a.r > 7 && a.type !== 'sticky') {
          this._splits.push({ b: a, nx, ny, rel });
        }
        if (rel > 900 && b.r > 7 && b.type !== 'sticky') {
          this._splits.push({ b: b, nx, ny, rel });
        }
        if (rel < 30) {
          const tot = a.r + b.r;
          if (tot < 34 && a.type !== 'sticky' && b.type !== 'sticky' &&
              Math.hypot(a.vx - b.vx, a.vy - b.vy) < 60) {
            this._merges.push({ a, b });
          }
        }
      }
    }

    function wallImpact(b, speed) {
      if (speed > REST_EPS) impact(b, speed, 1);
    }

    const engine = {
      balls,
      params,
      trampolines,
      pockets,
      obstacles,
      get style() { return style; },
      get radius() { return radius; },
      get count() { return count; },

      resize(nw, nh) { w = nw; h = nh; },

      setParams(p) { Object.assign(params, p); },

      setStyle(s) {
        style = { ...style, ...s };
        for (const b of balls) b.color = pickColor(b);
        spriteCache.clear();
      },

      setRadius(r) {
        radius = r;
        for (const b of balls) { b.r = r; b.mass = r * r * (b.massF ?? 1); }
        spriteCache.clear();
      },

      setCount(n) {
        n = Math.max(0, Math.floor(n));
        count = n;
        while (balls.length < n) spawn();
        if (balls.length > n) balls.length = n;
      },

      hop(strength) {
        for (const b of balls) {
          b.vy = -strength * (0.8 + Math.random() * 0.6);
        }
      },

      // slow-mo then a big launch
      slowHop(strength) {
        slowmoT = 0.5;
        slowmoF = 0.1;
        slowmoLaunch = () => {
          for (const b of balls) b.vy = -strength * (0.9 + Math.random() * 0.7);
        };
      },

      fling(vx, vy) {
        for (const b of balls) {
          b.vx += vx;
          b.vy += vy;
        }
      },

      poke(x, y, radius, force) {
        const r2 = radius * radius;
        for (const b of balls) {
          const dx = b.x - x, dy = b.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2) {
            const d = Math.sqrt(d2) || 1;
            const f = (1 - d / radius) * force;
            b.vx += (dx / d) * f;
            b.vy += (dy / d) * f - force * 0.12;
          }
        }
      },

      spawnAt(x, y) {
        if (balls.length >= 600) return null;
        const type = pickType();
        const b = {
          x: Math.min(Math.max(x, radius), w - radius),
          y: Math.min(Math.max(y, radius), h - radius),
          vx: (Math.random() - 0.5) * 200,
          vy: (Math.random() - 0.5) * 200,
          r: radius,
          mass: radius * radius * massFactor(type),
          color: style.color,
          hue: undefined,
          s: 0, sv: 0, contact: false,
          type,
          massF: TYPE_MODS[type]?.mass ?? 1,
          spin: 0,
          spinV: (Math.random() - 0.5) * 6,
          wobble: Math.random() * Math.PI * 2,
          charSeed: Math.random(),
          trail: [],
        };
        b.color = pickColor(b);
        balls.push(b);
        return b;
      },

      removeAt(x, y) {
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          if (Math.hypot(b.x - x, b.y - y) <= b.r + 6) {
            balls.splice(i, 1);
            return true;
          }
        }
        return false;
      },

      // grab-and-throw
      grab(x, y) {
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          if (Math.hypot(b.x - x, b.y - y) <= b.r + 4) {
            grabbed = b;
            b.contact = false;
            return b;
          }
        }
        return null;
      },
      moveGrab(x, y) {
        if (!grabbed) return;
        const b = grabbed;
        b.vx = (x - b.x) * 30;
        b.vy = (y - b.y) * 30;
        b.x = x;
        b.y = y;
      },
      releaseGrab() {
        if (!grabbed) return;
        const b = grabbed;
        grabbed = null;
        return b;
      },
      get grabbedBall() { return grabbed; },

      // world objects
      addTrampoline(rect) {
        trampolines.push({ ...rect, power: rect.power ?? 1.7 });
        return trampolines.length;
      },
      addPocket(p) {
        pockets.push({ ...p });
        return pockets.length;
      },
      addObstacle(rect) {
        obstacles.push({ ...rect });
        return obstacles.length;
      },
      clearWorld() {
        trampolines.length = 0;
        pockets.length = 0;
        obstacles.length = 0;
      },
      removeWorldAt(x, y, w2, h2) {
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) obstacles.splice(i, 1);
        }
        for (let i = trampolines.length - 1; i >= 0; i--) {
          const t = trampolines[i];
          if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) trampolines.splice(i, 1);
        }
      },

      // spawn layouts
      layout(name) {
        if (!balls.length) return;
        const cx = w / 2, cy = h / 2;
        const n = balls.length;
        if (name === 'circle') {
          const R = Math.min(w, h) * 0.34;
          balls.forEach((b, i) => {
            const a = (i / n) * Math.PI * 2;
            b.x = cx + Math.cos(a) * R;
            b.y = cy + Math.sin(a) * R;
            b.vx = 0; b.vy = 0;
          });
        } else if (name === 'grid') {
          const cols = Math.ceil(Math.sqrt(n));
          const rows = Math.ceil(n / cols);
          const gap = radius * 2 + 4;
          const gw = (cols - 1) * gap;
          const gh = (rows - 1) * gap;
          balls.forEach((b, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            b.x = cx - gw / 2 + c * gap;
            b.y = cy - gh / 2 + r * gap;
            b.vx = 0; b.vy = 0;
          });
        } else if (name === 'pyramid') {
          let i = 0;
          let row = 0;
          const gap = radius * 2 + 2;
          while (i < n) {
            for (let c = 0; c <= row && i < n; c++, i++) {
              const b = balls[i];
              b.x = cx - (row * gap) / 2 + c * gap;
              b.y = cy - (row * gap) / 2 + 30 + row * (gap * 0.8);
              b.vx = 0; b.vy = 0;
            }
            row++;
          }
        } else if (name === 'explosion') {
          balls.forEach((b, i) => {
            const a = (i / n) * Math.PI * 2;
            const d = radius * 2 * (0.6 + Math.random() * 0.5);
            b.x = cx + Math.cos(a) * d;
            b.y = cy + Math.sin(a) * d;
            b.vx = Math.cos(a) * (300 + Math.random() * 400);
            b.vy = Math.sin(a) * (300 + Math.random() * 400);
          });
        }
      },

      applyPreset(name) {
        const presets = {
          moon: { gravity: 350, bounce: 0.78, jiggle: 0.4, friction: 0.5, drag: 0.02, wind: 0, turbulence: 0 },
          slime: { gravity: 1000, bounce: 0.4, jiggle: 1, friction: 1.2, drag: 0.3 },
          pinball: { gravity: 2200, bounce: 0.95, jiggle: 0.7, friction: 0.08, drag: 0.04 },
        };
        const p = presets[name];
        if (p) Object.assign(params, p);
        return p;
      },

      consumeImpacts() {
        const out = impacts.slice();
        impacts.length = 0;
        return out;
      },

      spriteFor(b) {
        const key = (b.hue !== undefined ? 'h' + b.hue : 'c' + b.color) + ':' + b.r;
        let s = spriteCache.get(key);
        if (!s) {
          s = Ball.sprite(b.color, b.r, b.hue);
          spriteCache.set(key, s);
        }
        return s;
      },

      step(dt) {
        const P = params;
        const squashK = 420;
        const squashD = 13;
        const jitter = P.jiggle * 0.5 * (1 - P.calm);

        // time scale / slow-mo
        let effDt = dt * P.timeScale;
        if (slowmoT > 0) {
          slowmoT -= dt;
          effDt = dt * slowmoF;
          if (slowmoT <= 0 && slowmoLaunch) { const fn = slowmoLaunch; slowmoLaunch = null; fn(); }
        }
        if (effDt <= 0) return;

        simTime += effDt;
        this._splits = [];
        this._merges = [];

        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b === grabbed) { b.contact = false; continue; }

          b.contact = false;
          b.vy += P.gravity * effDt;

          // wind
          if (P.wind) b.vx += P.wind * effDt;
          // turbulence noise field
          if (P.turbulence) {
            const nz = noise(b.x, b.y, simTime);
            b.vx += nz * P.turbulence * effDt;
            b.vy += Math.sin(simTime * 2.4 + b.wobble) * P.turbulence * 0.6 * effDt;
          }

          // gravity pockets
          for (let k = 0; k < pockets.length; k++) {
            const pk = pockets[k];
            const dx = pk.x - b.x, dy = pk.y - b.y;
            const d = Math.hypot(dx, dy);
            if (d < pk.radius && d > 1) {
              const f = pk.strength * (1 - d / pk.radius);
              b.vx += (dx / d) * f * effDt;
              b.vy += (dy / d) * f * effDt;
            }
          }

          b.vx *= Math.max(0, 1 - P.drag * effDt);
          b.x += b.vx * effDt;
          b.y += b.vy * effDt;

          b.sv += (-b.s * squashK - b.sv * squashD) * effDt;
          b.s += b.sv * effDt;
          const sp = Math.hypot(b.vx, b.vy);
          if (jitter > 0 && sp > 8) {
            b.s += (Math.random() - 0.5) * jitter * effDt * 8 * Math.min(1, sp / 300);
          }

          // personality: spin
          if (P.personality) {
            b.spin += b.spinV * effDt;
            b.spinV *= Math.max(0, 1 - 1.6 * effDt);
            b.spinV += (b.vx * 0.004 + b.charSeed * 0.6) * effDt;
          }

          const sticky = P.sticky || TYPE_MODS[b.type]?.sticky;

          if (b.y > h - b.r) {
            b.y = h - b.r;
            b.contact = true;
            if (sticky) { b.vy = 0; b.vx *= 0.7; }
            else if (b.vy > REST_EPS) {
              wallImpact(b, b.vy);
              b.vy = -b.vy * P.bounce * (TYPE_MODS[b.type]?.bounce ?? 1);
              b.vx *= 1 - P.floorFriction;
            } else b.vy = 0;
          }
          if (b.y < b.r) {
            b.y = b.r;
            b.contact = true;
            if (sticky) { b.vy = 0; }
            else if (b.vy < -REST_EPS) { wallImpact(b, -b.vy); b.vy = -b.vy * P.bounce * (TYPE_MODS[b.type]?.bounce ?? 1) * 0.7; }
            else b.vy = 0;
          }
          if (b.x < b.r) {
            b.x = b.r;
            b.contact = true;
            if (sticky) { b.vx = 0; b.vy *= 0.9; }
            else if (b.vx < -REST_EPS) { wallImpact(b, -b.vx); b.vx = -b.vx * P.bounce * (TYPE_MODS[b.type]?.bounce ?? 1); }
            else b.vx = 0;
          }
          if (b.x > w - b.r) {
            b.x = w - b.r;
            b.contact = true;
            if (sticky) { b.vx = 0; b.vy *= 0.9; }
            else if (b.vx > REST_EPS) { wallImpact(b, b.vx); b.vx = -b.vx * P.bounce * (TYPE_MODS[b.type]?.bounce ?? 1); }
            else b.vx = 0;
          }

          // obstacles (axis-aligned rects)
          for (let k = 0; k < obstacles.length; k++) {
            const o = obstacles[k];
            if (b.x + b.r < o.x || b.x - b.r > o.x + o.w || b.y + b.r < o.y || b.y - b.r > o.y + o.h) continue;
            const px = Math.max(o.x, Math.min(b.x, o.x + o.w));
            const py = Math.max(o.y, Math.min(b.y, o.y + o.h));
            let dx = b.x - px, dy = b.y - py;
            const d2 = dx * dx + dy * dy;
            if (d2 >= b.r * b.r) continue;
            const d = Math.sqrt(d2) || 0.001;
            let nx = dx / d, ny = dy / d;
            if (d2 < 0.0001) {
              // ball center inside the rect: push out along smallest axis
              const dl = b.x - o.x, dr = o.x + o.w - b.x, dt = b.y - o.y, db = o.y + o.h - b.y;
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) { nx = -1; ny = 0; }
              else if (m === dr) { nx = 1; ny = 0; }
              else if (m === dt) { nx = 0; ny = -1; }
              else { nx = 0; ny = 1; }
            }
            b.x = px + nx * b.r;
            b.y = py + ny * b.r;
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + P.bounce * 0.7) * vn * nx;
              b.vy -= (1 + P.bounce * 0.7) * vn * ny;
              b.contact = true;
              if (P.sound > 0) impacts.push({ sp: -vn, x: b.x, y: b.y, inten: Math.min(1, -vn / 900) });
            }
          }

          // trampolines
          for (let k = 0; k < trampolines.length; k++) {
            const t = trampolines[k];
            if (b.vx === undefined) continue;
            if (b.vy >= 0 && b.x > t.x && b.x < t.x + t.w &&
                b.y + b.r >= t.y && b.y + b.r <= t.y + t.h + b.r) {
              const oldBottom = b.y + b.r - b.vy * effDt;
              if (oldBottom <= t.y + 1) {
                const strength = Math.abs(b.vy);
                b.vy = -(strength * t.power + 250);
                impact(b, strength + 200, 1);
                b.contact = true;
              }
            }
          }

          // trails
          if (P.trails) {
            b.trail.push(b.x, b.y);
            if (b.trail.length > 12) b.trail.splice(0, 2);
          } else if (b.trail.length) {
            b.trail.length = 0;
          }
        }

        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i], b = balls[j];
            if (a === grabbed || b === grabbed) continue;
            collide.call(engine, a, b);
          }
        }

        // apply deferred splits & merges
        if (this._splits.length || this._merges.length) {
          const dead = new Set();
          const add = [];
          for (const { b, nx, ny, rel } of this._splits) {
            if (dead.has(b)) continue;
            dead.add(b);
            const nr = Math.max(radius * 0.55, b.r * 0.62);
            if (nr >= 4) {
              const mk = (off, vOff) => ({
                x: b.x + nx * off, y: b.y + ny * off,
                vx: b.vx + (nx * vOff) * 0.4 + (-ny) * vOff,
                vy: b.vy + (ny * vOff) * 0.4 + nx * vOff,
                r: nr,
                mass: nr * nr * (b.massF ?? 1),
                color: b.color, hue: b.hue, s: b.s * 0.5, sv: 0, contact: true,
                type: b.type, massF: b.massF ?? 1,
                spin: b.spin, spinV: b.spinV, wobble: b.wobble, charSeed: Math.random(),
                trail: [],
              });
              const off = b.r - nr;
              add.push(mk(off, -Math.abs(b.vx) * 0.5));
              add.push(mk(-off, Math.abs(b.vx) * 0.5));
            }
          }
          for (const { a, b } of this._merges) {
            if (dead.has(a) || dead.has(b)) continue;
            dead.add(a); dead.add(b);
            const nr = Math.min(Math.sqrt(a.r * a.r + b.r * b.r), 30);
            const m = {
              x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5,
              vx: (a.vx + b.vx) * 0.5, vy: (a.vy + b.vy) * 0.5,
              r: nr,
              mass: nr * nr * (a.massF ?? 1),
              color: a.color, hue: a.hue, s: 0, sv: 0, contact: true,
              type: 'normal', massF: a.massF ?? 1,
              spin: 0, spinV: 0, wobble: Math.random() * Math.PI * 2, charSeed: Math.random(),
              trail: [],
            };
            add.push(m);
          }
          if (dead.size || add.length) {
            for (let i = balls.length - 1; i >= 0; i--) {
              if (dead.has(balls[i])) balls.splice(i, 1);
            }
            for (const b of add) {
              b.color = pickColor(b);
              balls.push(b);
            }
          }
          count = balls.length;
        }
        this._splits = [];
        this._merges = [];

        // Sleep damping after resolution: only for balls touching something,
        // so free-falling balls are never affected (no floating/slow-fall).
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b === grabbed) continue;
          if (!b.contact) continue;
          const sp = Math.hypot(b.vx, b.vy);
          if (sp < 150) {
            const f = Math.max(0, 1 - 40 * effDt);
            b.vx *= f;
            b.vy *= f;
          }
        }
      },
    };

    return engine;
  }

  return { init, create };
})();

export default Physics;
