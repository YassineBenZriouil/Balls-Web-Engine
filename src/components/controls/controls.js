import Ball from '../ball/ball.js';

const Controls = (() => {
  function init(mount, tpl, callbacks) {
    const node = tpl.content.firstElementChild.cloneNode(true);
    mount.appendChild(node);

    const $ = (sel) => node.querySelector(sel);
    const $$ = (sel) => [...node.querySelectorAll(sel)];

    const sliders = [
      ['count', 'c-count', 'o-count'],
      ['size', 'c-size', 'o-size'],
      ['gravity', 'c-gravity', 'o-gravity'],
      ['jiggle', 'c-jiggle', 'o-jiggle'],
      ['bounce', 'c-bounce', 'o-bounce'],
      ['friction', 'c-friction', 'o-friction'],
      ['wind', 'c-wind', 'o-wind'],
      ['turbulence', 'c-turbulence', 'o-turbulence'],
      ['timeScale', 'c-timescale', 'o-timescale', (v) => (v / 100).toFixed(1)],
      ['volume', 'c-volume', 'o-volume'],
    ];

    const fmt = (key) => {
      const def = sliders.find((s) => s[0] === key);
      return def && def[3] ? def[3] : (v) => String(Math.round(v));
    };

    function clampNum(v, min, max) {
      v = Number(v);
      if (Number.isNaN(v)) return Number(min);
      return Math.min(max, Math.max(min, v));
    }

    const refreshers = {};

    for (const [key, inputId, outId] of sliders) {
      const input = $('#' + inputId);
      const output = $('#' + outId);

      const wrap = document.createElement('div');
      wrap.className = 'range-wrap';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      const bubble = document.createElement('span');
      bubble.className = 'bubble';
      wrap.appendChild(bubble);

      function refresh() {
        const min = parseFloat(input.min), max = parseFloat(input.max);
        const pct = max > min ? ((parseFloat(input.value) - min) / (max - min)) * 100 : 0;
        input.style.setProperty('--pct', pct + '%');
        bubble.textContent = fmt(key)(input.value);
        bubble.style.left = pct + '%';
      }
      refreshers[key] = refresh;

      input.addEventListener('input', () => {
        output.textContent = fmt(key)(input.value);
        refresh();
        callbacks.change(key, Number(input.value));
      });
      input.addEventListener('change', () => {
        wrap.classList.remove('dragging');
        if (callbacks.commit) callbacks.commit(key);
      });
      input.addEventListener('pointerdown', () => wrap.classList.add('dragging'));
      input.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) refresh(); });

      makeEditable(output, (val) => {
        const v = clampNum(val, input.min, input.max);
        input.value = v;
        output.textContent = fmt(key)(v);
        refresh();
        callbacks.change(key, v, true);
      });
    }

    $('#c-color').addEventListener('input', (e) => {
      callbacks.change('color', e.target.value);
      updateColorPreview(e.target.value, $('#c-rainbow').checked);
    });
    $('#c-bg').addEventListener('input', (e) => callbacks.change('bg', e.target.value));
    $('#c-rainbow').addEventListener('change', (e) => {
      callbacks.change('rainbow', e.target.checked);
      updateColorPreview($('#c-color').value, e.target.checked);
    });
    $('#c-grid').addEventListener('change', (e) => callbacks.change('grid', e.target.checked));
    $('#c-reduced').addEventListener('change', (e) => callbacks.change('reducedMotion', e.target.checked));
    $('#c-contrast').addEventListener('change', (e) => callbacks.change('highContrast', e.target.checked));
    $('#c-massvary').addEventListener('change', (e) => callbacks.change('massVary', e.target.checked));
    $('#c-personality').addEventListener('change', (e) => callbacks.change('personality', e.target.checked));
    $('#c-split').addEventListener('change', (e) => callbacks.change('split', e.target.checked));
    $('#c-sound').addEventListener('change', (e) => callbacks.change('sound', e.target.checked));
    $('#c-trails').addEventListener('change', (e) => callbacks.change('trails', e.target.checked));
    $('#c-sticky').addEventListener('change', (e) => callbacks.change('sticky', e.target.checked));
    $('#c-click').addEventListener('change', (e) => callbacks.change('clickSpawn', e.target.checked));
    $('#c-grab').addEventListener('change', (e) => callbacks.change('grabThrow', e.target.checked));
    $('#c-profiler').addEventListener('change', (e) => callbacks.change('profiler', e.target.checked));

    function updateColorPreview(color, rainbow) {
      const el = $('#color-preview');
      if (!el) return;
      if (rainbow) {
        el.style.background = 'conic-gradient(#ff5b5b, #facc15, #22c55e, #38bdf8, #a855f7, #ff5b5b)';
        return;
      }
      const cols = Ball.shades(color);
      el.style.background = 'radial-gradient(circle at 35% 30%, ' + cols.highlight + ' 0%, ' + cols.base + ' 55%, ' + cols.shade + ' 100%)';
    }

    const themeBtns = $$('#c-theme button');
    themeBtns.forEach((b) => b.addEventListener('click', () => {
      themeBtns.forEach((x) => x.classList.toggle('active', x === b));
      callbacks.change('theme', b.dataset.theme);
    }));

    $$('[data-preset]').forEach((b) => b.addEventListener('click', () => callbacks.preset(b.dataset.preset)));
    $$('.reset-val').forEach((b) => b.addEventListener('click', () => callbacks.resetOne(b.dataset.key)));

    // Segmented controls
    function segBind(selector, getKey, onPick) {
      const btns = $$(selector + ' button');
      btns.forEach((b) => b.addEventListener('click', () => {
        btns.forEach((x) => x.classList.toggle('active', x === b));
        onPick(getKey(b), b);
      }));
      return btns;
    }
    segBind('#c-balltype', (b) => b.dataset.type, (v) => callbacks.change('ballTypeMode', v));
    segBind('#c-layout', (b) => b.dataset.layout, (v) => callbacks.layout(v));
    segBind('#c-physpreset', (b) => b.dataset.physpreset, (v) => callbacks.physPreset(v));

    const toolBtns = segBind('#c-tool', (b) => b.dataset.tool, (v) => callbacks.tool(v));
    $$('.swatch').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.key;
      const val = b.dataset.color;
      if (key === 'color') {
        $('#c-color').value = val;
        callbacks.change('color', val);
        updateColorPreview(val, $('#c-rainbow').checked);
      } else if (key === 'bg') {
        $('#c-bg').value = val;
        callbacks.change('bg', val);
      }
    }));

    $('#btn-reset').addEventListener('click', () => callbacks.reset());
    $('#btn-pause').addEventListener('click', () => callbacks.pause());
    $('#btn-hop').addEventListener('click', () => callbacks.hop());
    $('#btn-slowhop').addEventListener('click', () => callbacks.slowHop());
    $('#btn-copy').addEventListener('click', () => callbacks.copyLink());
    $('#btn-export').addEventListener('click', () => callbacks.exportPng());
    $('#btn-clearworld').addEventListener('click', () => callbacks.clearWorld());

    function setTool(tool) {
      toolBtns.forEach((x) => x.classList.toggle('active', x.dataset.tool === tool));
    }

    // Collapsible sections.
    $$('.section-head').forEach((h) => h.addEventListener('click', () => {
      const s = h.closest('.section');
      s.classList.toggle('open');
    }));

    // Mobile bottom-sheet handle.
    const handle = $('.sheet-handle');
    if (handle) handle.addEventListener('click', () => mount.classList.toggle('sheet-collapsed'));

    // Ripple on primary buttons.
    $$('.btn-row button, .wide').forEach((b) => b.addEventListener('click', (e) => {
      const rect = b.getBoundingClientRect();
      const r = document.createElement('span');
      r.className = 'ripple';
      const d = Math.max(rect.width, rect.height);
      r.style.width = r.style.height = d + 'px';
      r.style.left = (e.clientX - rect.left - d / 2) + 'px';
      r.style.top = (e.clientY - rect.top - d / 2) + 'px';
      b.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }));

    // Shift = fine tuning.
    let shiftHeld = false;
    function setSteps() {
      const step = shiftHeld ? 0.2 : 1;
      for (const [key] of sliders) {
        const input = $('#' + 'c-' + key);
        if (input) input.step = step;
      }
    }
    setSteps();
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') { shiftHeld = true; setSteps(); } });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') { shiftHeld = false; setSteps(); } });

    function makeEditable(output, onCommit) {
      let edit = null;
      output.addEventListener('dblclick', () => {
        if (edit) return;
        const prev = output.textContent;
        edit = document.createElement('input');
        edit.type = 'number';
        edit.className = 'out-edit';
        edit.value = prev;
        edit.step = 'any';
        output.textContent = '';
        output.appendChild(edit);
        edit.focus();
        edit.select();
        edit.addEventListener('blur', commit);
        edit.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape') { cancel(); }
        });
        function commit() {
          const v = edit.value;
          cancel();
          output.textContent = v;
          onCommit(v);
        }
        function cancel() {
          if (!edit) return;
          edit.remove();
          edit = null;
          output.textContent = prev;
        }
      });
    }

    let tip = null;
    function showTip(text, el) {
      if (!text) return;
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'tooltip';
        document.body.appendChild(tip);
      }
      tip.textContent = text;
      const r = el.getBoundingClientRect();
      tip.style.display = 'block';
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8) + 'px';
      tip.style.top = Math.max(6, r.top - tip.offsetHeight - 8) + 'px';
    }
    function hideTip() { if (tip) tip.style.display = 'none'; }
    $$('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => showTip(el.dataset.tip, el));
      el.addEventListener('mouseleave', hideTip);
      el.addEventListener('focusin', () => showTip(el.dataset.tip, el));
      el.addEventListener('focusout', hideTip);
    });

    function set(conf) {
      const map = {
        count: ['c-count', 'o-count'],
        size: ['c-size', 'o-size'],
        gravity: ['c-gravity', 'o-gravity'],
        jiggle: ['c-jiggle', 'o-jiggle'],
        bounce: ['c-bounce', 'o-bounce'],
        friction: ['c-friction', 'o-friction'],
        wind: ['c-wind', 'o-wind'],
        turbulence: ['c-turbulence', 'o-turbulence'],
        timeScale: ['c-timescale', 'o-timescale'],
        volume: ['c-volume', 'o-volume'],
      };
      for (const key of Object.keys(map)) {
        if (conf[key] === undefined) continue;
        const [inputId, outId] = map[key];
        const input = $('#' + inputId);
        input.value = conf[key];
        $('#' + outId).textContent = fmt(key)(conf[key]);
        if (refreshers[key]) refreshers[key]();
      }
      if (conf.color !== undefined) $('#c-color').value = conf.color;
      if (conf.bg !== undefined) $('#c-bg').value = conf.bg;
      if (conf.rainbow !== undefined) $('#c-rainbow').checked = conf.rainbow;
      if (conf.grid !== undefined) $('#c-grid').checked = conf.grid;
      if (conf.reducedMotion !== undefined) $('#c-reduced').checked = conf.reducedMotion;
      if (conf.highContrast !== undefined) $('#c-contrast').checked = conf.highContrast;
      if (conf.massVary !== undefined) $('#c-massvary').checked = conf.massVary;
      if (conf.personality !== undefined) $('#c-personality').checked = conf.personality;
      if (conf.split !== undefined) $('#c-split').checked = conf.split;
      if (conf.sound !== undefined) $('#c-sound').checked = conf.sound;
      if (conf.trails !== undefined) $('#c-trails').checked = conf.trails;
      if (conf.sticky !== undefined) $('#c-sticky').checked = conf.sticky;
      if (conf.clickSpawn !== undefined) $('#c-click').checked = conf.clickSpawn;
      if (conf.grabThrow !== undefined) $('#c-grab').checked = conf.grabThrow;
      if (conf.profiler !== undefined) $('#c-profiler').checked = conf.profiler;
      if (conf.theme !== undefined) {
        themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === conf.theme));
      }
      if (conf.ballTypeMode !== undefined) {
        $$('#c-balltype button').forEach((b) => b.classList.toggle('active', b.dataset.type === conf.ballTypeMode));
      }
      if (conf.color !== undefined || conf.rainbow !== undefined) {
        updateColorPreview($('#c-color').value, $('#c-rainbow').checked);
      }
    }

    function setPaused(paused) {
      $('#btn-pause').textContent = paused ? 'Play' : 'Pause';
    }

    return { set, setPaused, setTool };
  }

  return { init };
})();

export default Controls;
