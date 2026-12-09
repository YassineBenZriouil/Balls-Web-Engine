const Scene = (() => {
  function create(mount, tpl) {
    const node = tpl.content.firstElementChild.cloneNode(true);
    mount.appendChild(node);

    const canvas = node.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;

    function resize() {
      const rect = node.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    const gridEl = node.querySelector('.grid-overlay');

    return {
      el: node,
      ctx,
      get width() { return w; },
      get height() { return h; },
      clear(color) {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
      },
      setGrid(on) {
        if (gridEl) gridEl.style.display = on ? 'block' : 'none';
      },
    };
  }

  return { create };
})();

export default Scene;
