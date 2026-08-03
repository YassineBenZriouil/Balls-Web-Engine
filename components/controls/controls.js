window.Controls = (() => {
  function init(mount, tpl, callbacks) {
    const node = tpl.content.firstElementChild.cloneNode(true);
    mount.appendChild(node);

    const $ = (sel) => node.querySelector(sel);
    const sliders = [
      ['count', 'c-count', 'o-count'],
      ['size', 'c-size', 'o-size'],
      ['gravity', 'c-gravity', 'o-gravity'],
      ['jiggle', 'c-jiggle', 'o-jiggle'],
      ['bounce', 'c-bounce', 'o-bounce'],
      ['friction', 'c-friction', 'o-friction'],
    ];

    for (const [key, inputId, outId] of sliders) {
      const input = $('#' + inputId);
      const output = $('#' + outId);
      input.addEventListener('input', () => {
        output.textContent = input.value;
        callbacks.change(key, parseInt(input.value, 10));
      });
    }

    $('#c-color').addEventListener('input', (e) => {
      callbacks.change('color', e.target.value);
    });
    $('#c-bg').addEventListener('input', (e) => {
      callbacks.change('bg', e.target.value);
    });
    $('#c-rainbow').addEventListener('change', (e) => {
      callbacks.change('rainbow', e.target.checked);
    });

    $('#btn-reset').addEventListener('click', () => callbacks.reset());
    $('#btn-pause').addEventListener('click', () => callbacks.pause());
    $('#btn-hop').addEventListener('click', () => callbacks.hop());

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
        $('#' + outId).textContent = conf[key];
      }
      if (conf.color !== undefined) $('#c-color').value = conf.color;
      if (conf.bg !== undefined) $('#c-bg').value = conf.bg;
      if (conf.rainbow !== undefined) $('#c-rainbow').checked = conf.rainbow;
    }

    function setPaused(paused) {
      $('#btn-pause').textContent = paused ? 'Play' : 'Pause';
    }

    return { set, setPaused };
  }

  return { init };
})();
