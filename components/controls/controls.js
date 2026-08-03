window.Controls = (() => {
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
    ];

    function clampNum(v, min, max) {
      v = Number(v);
      if (Number.isNaN(v)) return Number(min);
      return Math.min(max, Math.max(min, v));
    }

    const bindings = {};

    for (const [key, inputId, outId] of sliders) {
      const input = $('#' + inputId);
      const output = $('#' + outId);
      bindings[key] = input;
      input.addEventListener('input', () => {
        output.textContent = Math.round(input.value);
        callbacks.change(key, Number(input.value));
      });
      input.addEventListener('change', () => callbacks.commit && callbacks.commit(key));
      makeEditable(output, (val) => {
        const v = clampNum(val, input.min, input.max);
        input.value = v;
        output.textContent = Math.round(v);
        callbacks.change(key, v);
      });
    }

    bindings.color = $('#c-color');
    $('#c-color').addEventListener('input', (e) => callbacks.change('color', e.target.value));
    bindings.bg = $('#c-bg');
    $('#c-bg').addEventListener('input', (e) => callbacks.change('bg', e.target.value));
    bindings.rainbow = $('#c-rainbow');
    $('#c-rainbow').addEventListener('change', (e) => callbacks.change('rainbow', e.target.checked));
    bindings.reducedMotion = $('#c-reduced');
    $('#c-reduced').addEventListener('change', (e) => callbacks.change('reducedMotion', e.target.checked));
    bindings.highContrast = $('#c-contrast');
    $('#c-contrast').addEventListener('change', (e) => callbacks.change('highContrast', e.target.checked));

    const themeBtns = $$('#c-theme button');
    themeBtns.forEach((b) => b.addEventListener('click', () => {
      themeBtns.forEach((x) => x.classList.toggle('active', x === b));
      callbacks.change('theme', b.dataset.theme);
    }));

    $$('[data-preset]').forEach((b) => b.addEventListener('click', () => callbacks.preset(b.dataset.preset)));
    $$('.reset-val').forEach((b) => b.addEventListener('click', () => callbacks.resetOne(b.dataset.key)));

    $('#btn-reset').addEventListener('click', () => callbacks.reset());
    $('#btn-pause').addEventListener('click', () => callbacks.pause());
    $('#btn-hop').addEventListener('click', () => callbacks.hop());
    $('#btn-copy').addEventListener('click', () => callbacks.copyLink());

    // Shift = fine tuning: sliders use a finer step while Shift is held.
    let shiftHeld = false;
    function setSteps() {
      const step = shiftHeld ? 0.2 : 1;
      for (const k of ['count', 'size', 'gravity', 'jiggle', 'bounce', 'friction']) {
        if (bindings[k]) bindings[k].step = step;
      }
    }
    setSteps();
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') { shiftHeld = true; setSteps(); } });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') { shiftHeld = false; setSteps(); } });

    // Double-click a value to type an exact number.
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

    // Tooltips on hover / focus.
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
      };
      for (const key of Object.keys(map)) {
        if (conf[key] === undefined) continue;
        const [inputId, outId] = map[key];
        const input = $('#' + inputId);
        input.value = conf[key];
        $('#' + outId).textContent = Math.round(conf[key]);
      }
      if (conf.color !== undefined) $('#c-color').value = conf.color;
      if (conf.bg !== undefined) $('#c-bg').value = conf.bg;
      if (conf.rainbow !== undefined) $('#c-rainbow').checked = conf.rainbow;
      if (conf.reducedMotion !== undefined) $('#c-reduced').checked = conf.reducedMotion;
      if (conf.highContrast !== undefined) $('#c-contrast').checked = conf.highContrast;
      if (conf.theme !== undefined) {
        themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === conf.theme));
      }
    }

    function setPaused(paused) {
      $('#btn-pause').textContent = paused ? 'Play' : 'Pause';
    }

    return { set, setPaused };
  }

  return { init };
})();
