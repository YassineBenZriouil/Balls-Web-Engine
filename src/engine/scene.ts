/** Canvas surface: keeps the backing store sized to the element at device pixel ratio. */

export interface SceneSurface {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  clear(color: string): void;
  destroy(): void;
}

export function createScene(el: HTMLElement, canvas: HTMLCanvasElement): SceneSurface {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not supported in this browser.');
  let w = 0;
  let h = 0;

  function resize(): void {
    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    w = rect.width;
    h = rect.height;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    el,
    canvas,
    ctx,
    get width() {
      return w;
    },
    get height() {
      return h;
    },
    clear(color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    },
    destroy() {
      window.removeEventListener('resize', resize);
    },
  };
}
