const Ball = (() => {
  let tpl = null;

  function init(template) {
    tpl = template;
  }

  function parseColor(hex) {
    const m = String(hex).replace('#', '');
    const full = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
    return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
  }

  function mix(hex, target, t) {
    const c = parseColor(hex);
    const out = c.map((v, i) => Math.round(v + (target[i] - v) * t));
    return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function shades(color, hue) {
    if (hue !== undefined) {
      return {
        highlight: `hsl(${hue} 92% 82%)`,
        base: `hsl(${hue} 85% 60%)`,
        shade: `hsl(${hue} 80% 42%)`,
      };
    }
    return {
      highlight: mix(color, [255, 255, 255], 0.55),
      base: color,
      shade: mix(color, [0, 0, 0], 0.35),
    };
  }

  function parseFrac(v) {
    const n = parseFloat(v);
    return String(v).includes('%') ? n / 100 : n;
  }

  function sprite(color, r, hue) {
    const g = tpl.content.querySelector('radialGradient');
    const cx = parseFrac(g.getAttribute('cx'));
    const cy = parseFrac(g.getAttribute('cy'));
    const rad = parseFrac(g.getAttribute('r'));
    const stops = [...g.querySelectorAll('stop')].map(s => ({
      offset: parseFloat(s.getAttribute('offset')) / 100,
      attr: s.getAttribute('stop-color'),
    }));

    const cols = shades(color, hue);
    const size = Math.max(2, Math.ceil(r * 2));
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const grad = ctx.createRadialGradient(cx * size, cy * size, 0, cx * size, cy * size, rad * size);
    for (const s of stops) {
      const key = s.attr.replace(/__/g, '').toLowerCase();
      grad.addColorStop(s.offset, cols[key] ?? cols.base);
    }

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r - 0.5, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    return c;
  }

  return { init, sprite, shades, mix };
})();

export default Ball;
