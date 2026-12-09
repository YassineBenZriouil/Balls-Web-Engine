import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface TipTarget {
  text: string;
  el: HTMLElement;
}

/** Floating hint above the hovered/focused field, clamped to the viewport. */
export default function Tooltip({ tip }: { tip: TipTarget | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !tip) return;
    const r = tip.el.getBoundingClientRect();
    const tw = node.offsetWidth;
    node.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8)}px`;
    node.style.top = `${Math.max(6, r.top - node.offsetHeight - 8)}px`;
  }, [tip]);

  return createPortal(
    <div ref={ref} className="tooltip" style={{ display: tip ? 'block' : 'none' }}>
      {tip?.text}
    </div>,
    document.body,
  );
}
