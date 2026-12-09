import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export interface TipTarget {
  text: string;
  el: HTMLElement;
}

/**
 * Hint for the hovered or focused panel field (YBZ tooltip spec: chrome surface,
 * input-edge hairline, 6px corners, no animation). Placed beside the panel on
 * desktop, above the field otherwise, and clamped to the viewport.
 */
export default function Tooltip({ tip }: { tip: TipTarget | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !tip) return;
    const r = tip.el.getBoundingClientRect();
    const tw = node.offsetWidth;
    const th = node.offsetHeight;
    const roomLeft = r.left - tw - 12;
    if (window.innerWidth > 760 && roomLeft >= 8) {
      node.style.left = `${roomLeft}px`;
      node.style.top = `${Math.min(Math.max(8, r.top + 4), window.innerHeight - th - 8)}px`;
    } else {
      node.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8)}px`;
      node.style.top = `${Math.max(8, r.top - th - 8)}px`;
    }
  }, [tip]);

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed z-[90] max-w-64 rounded-chip border border-border-input bg-surface-chrome px-2.5 py-1.5 text-caption text-text-secondary"
      style={{ display: tip ? 'block' : 'none' }}
    >
      {tip?.text}
    </div>,
    document.body,
  );
}
