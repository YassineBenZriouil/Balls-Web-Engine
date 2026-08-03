window.Physics = (() => {
  let defaults = {};

  const REST_EPS = 36;   // px/s below which a contact is treated as resting (no bounce)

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
    };
    let style = { color: '#ff5b5b', rainbow: false };
    let radius = 16;
    let count = 0;
    const spriteCache = new Map();
    let w = bounds?.w ?? 800, h = bounds?.h ?? 600;

    function pickColor(b) {
      if (style.rainbow) {
        b.hue = Math.floor(Math.random() * 360);
        return `hsl(${b.hue} 85% 60%)`;
      }
      b.hue = undefined;
      return style.color;
    }

    function spawn() {
      const b = {
        x: Math.random() * w,
        y: Math.random() * (h * 0.5),
        vx: (Math.random() - 0.5) * 600,
        vy: -Math.random() * 500 - 100,
        r: radius,
        mass: radius * radius,
        color: style.color,
        hue: undefined,
        s: 0,
        sv: 0,
        contact: false,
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

      // rel > 0 means approaching (a moving toward b along n). If separating, do nothing.
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) return;
      a.contact = true;
      b.contact = true;

      // Only add bounce for real impacts; resting contacts are resolved inelastically.
      const e = rel > REST_EPS ? params.bounce : 0;
      const j = -(1 + e) * rel * (a.mass * b.mass * inv);
      a.vx += nx * j / a.mass;
      a.vy += ny * j / a.mass;
      b.vx -= nx * j / b.mass;
      b.vy -= ny * j / b.mass;

      // Tangential friction between balls (Coulomb-clamped so it never adds energy).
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
      }
    }

    const engine = {
      balls,
      params,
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
        for (const b of balls) { b.r = r; b.mass = r * r; }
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

        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          b.contact = false;
          b.vy += P.gravity * dt;
          b.vx *= Math.max(0, 1 - P.drag * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          b.sv += (-b.s * squashK - b.sv * squashD) * dt;
          b.s += b.sv * dt;
          // Vibration only while moving, so settled balls stay calm.
          const sp = Math.hypot(b.vx, b.vy);
          if (jitter > 0 && sp > 8) {
            b.s += (Math.random() - 0.5) * jitter * dt * 8 * Math.min(1, sp / 300);
          }

          if (b.y > h - b.r) {
            b.y = h - b.r;
            b.contact = true;
            if (b.vy > REST_EPS) {
              impact(b, b.vy, 1);
              b.vy = -b.vy * P.bounce;
              b.vx *= 1 - P.floorFriction;
            } else {
              b.vy = 0;
            }
          }
          if (b.y < b.r) {
            b.y = b.r;
            b.contact = true;
            if (b.vy < -REST_EPS) { impact(b, -b.vy, 1); b.vy = -b.vy * P.bounce * 0.7; }
            else b.vy = 0;
          }
          if (b.x < b.r) {
            b.x = b.r;
            b.contact = true;
            if (b.vx < -REST_EPS) { impact(b, -b.vx, -1); b.vx = -b.vx * P.bounce; }
            else b.vx = 0;
          }
          if (b.x > w - b.r) {
            b.x = w - b.r;
            b.contact = true;
            if (b.vx > REST_EPS) { impact(b, b.vx, -1); b.vx = -b.vx * P.bounce; }
            else b.vx = 0;
          }
        }

        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            collide(balls[i], balls[j]);
          }
        }

        // Sleep damping after resolution: only for balls touching something,
        // so free-falling balls are never affected (no floating/slow-fall).
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (!b.contact) continue;
          const sp = Math.hypot(b.vx, b.vy);
          if (sp < 150) {
            const f = Math.max(0, 1 - 40 * dt);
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
