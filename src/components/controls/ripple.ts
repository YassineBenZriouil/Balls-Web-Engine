import type { MouseEvent } from 'react';

/** Click ripple for the panel's action buttons (pure DOM effect, removed after 600 ms). */
export function ripple(e: MouseEvent<HTMLButtonElement>): void {
  const b = e.currentTarget;
  const rect = b.getBoundingClientRect();
  const r = document.createElement('span');
  r.className = 'ripple';
  const d = Math.max(rect.width, rect.height);
  r.style.width = r.style.height = `${d}px`;
  r.style.left = `${e.clientX - rect.left - d / 2}px`;
  r.style.top = `${e.clientY - rect.top - d / 2}px`;
  b.appendChild(r);
  setTimeout(() => {
    r.remove();
  }, 600);
}
