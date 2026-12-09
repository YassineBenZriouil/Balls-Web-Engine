import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

type Snap = 'peek' | 'half' | 'full';
const ORDER: readonly Snap[] = ['peek', 'half', 'full'];
const PHONE_QUERY = '(max-width: 760px)';
/** Matches --balls-sheet-peek and --balls-sheet-half in balls.css. */
const PEEK_PX = 160;
const HALF_RATIO = 0.52;

function subscribePhone(onChange: () => void): () => void {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener('change', onChange);
  return () => {
    mq.removeEventListener('change', onChange);
  };
}
const isPhone = (): boolean => window.matchMedia(PHONE_QUERY).matches;

interface Drag {
  pointerId: number;
  startY: number;
  startOffset: number;
  lastY: number;
  lastT: number;
  velocity: number;
  moved: boolean;
  onHandle: boolean;
}

interface SheetProps {
  /** Hop / Pause / Reset: always visible, also in the phone sheet's peek. */
  actions: ReactNode;
  /** The status hint; the phone has no status bar, so the peek shows it. */
  hint: string;
  children: ReactNode;
}

/**
 * The control panel. Desktop: a fixed column on the right of the canvas.
 * Phone (≤ 760px): a bottom sheet with three snaps (peek, half, full). Drag the top
 * strip to move it, or tap the handle to step through the snaps. The canvas stops at
 * the peek, so it stays visible and usable whatever the snap.
 */
export default function Sheet({ actions, hint, children }: SheetProps) {
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false);
  const [snap, setSnap] = useState<Snap>('peek');
  const [dragging, setDragging] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<Drag | null>(null);

  const heights = (): Record<Snap, number> => {
    const full = sheetRef.current?.offsetHeight ?? window.innerHeight;
    return { peek: PEEK_PX, half: Math.min(full, window.innerHeight * HALF_RATIO), full };
  };

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>): void {
    if (!phone || !sheetRef.current) return;
    // Buttons in the strip (Hop, Pause, Reset) keep working; the handle is the exception.
    const target = e.target as Element;
    if (target.closest('button') && !target.closest('[data-handle]')) return;
    const h = heights();
    const offset = h.full - h[snap];
    // Capturing retargets the click of a plain tap on the handle, so onPointerUp handles
    // taps itself (the handle's onClick only serves the keyboard).
    dragRef.current = { pointerId: e.pointerId, startY: e.clientY, startOffset: offset, lastY: e.clientY, lastT: e.timeStamp, velocity: 0, moved: false, onHandle: !!target.closest('[data-handle]') };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>): void {
    const d = dragRef.current;
    const sheet = sheetRef.current;
    if (d?.pointerId !== e.pointerId || !sheet) return;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
    }
    const h = heights();
    const offset = Math.min(Math.max(d.startOffset + dy, 0), h.full - h.peek);
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.velocity = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    sheet.style.transform = `translateY(${offset}px)`;
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>): void {
    const d = dragRef.current;
    const sheet = sheetRef.current;
    if (d?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (!d.moved) {
      if (d.onHandle) cycle();
      return;
    }
    if (!sheet) return;
    const h = heights();
    const visible = h.full - Math.min(Math.max(d.startOffset + (e.clientY - d.startY), 0), h.full - h.peek);
    let next: Snap;
    if (Math.abs(d.velocity) > 0.6) {
      // A flick moves one snap in its direction.
      const i = ORDER.indexOf(snap) + (d.velocity < 0 ? 1 : -1);
      next = ORDER[Math.min(Math.max(i, 0), ORDER.length - 1)] ?? snap;
    } else {
      next = ORDER.reduce((best, s) => (Math.abs(h[s] - visible) < Math.abs(h[best] - visible) ? s : best), snap);
    }
    sheet.style.transform = '';
    setDragging(false);
    setSnap(next);
  }

  // The canvas ends at the sheet's top for peek and half, so the balls (which rest on
  // the floor) stay in view while you tune them. The engine re-measures its canvas on
  // window resize, so announce one once the sheet has settled.
  useEffect(() => {
    if (!phone) {
      delete document.documentElement.dataset.sheet;
      return;
    }
    document.documentElement.dataset.sheet = snap;
    const t = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 320);
    return () => {
      clearTimeout(t);
    };
  }, [phone, snap]);

  function cycle(): void {
    setSnap((s) => ORDER[(ORDER.indexOf(s) + 1) % ORDER.length] ?? 'peek');
  }

  const collapsedOnPhone = phone && snap === 'peek';

  return (
    <aside
      ref={sheetRef}
      id="controls"
      aria-label="Controls"
      data-snap={snap}
      className={
        'balls-sheet flex w-balls-panel flex-none flex-col border-l border-balls-edge bg-surface-chrome max-[760px]:w-full max-[760px]:border-l-0' +
        (dragging ? ' is-dragging' : '')
      }
    >
      <div
        className="flex flex-col gap-3 px-5 pt-4 pb-4 max-[760px]:touch-none max-[760px]:pt-0 max-[760px]:pb-3"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {phone && (
          <button
            type="button"
            data-handle
            className="-mx-5 flex h-6 items-center justify-center"
            aria-label={snap === 'full' ? 'Collapse controls' : 'Expand controls'}
            aria-expanded={snap !== 'peek'}
            aria-controls="controls-body"
            onClick={(e) => {
              // Pointer taps are handled in onPointerUp; this is Enter / Space.
              if (e.detail === 0) cycle();
            }}
          >
            <span className="block h-1 w-9 rounded-pill bg-border-input" />
          </button>
        )}
        {actions}
        {phone && (
          <p className="truncate text-caption text-text-muted" aria-live="polite">
            {hint}
          </p>
        )}
      </div>
      <div
        id="controls-body"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6"
        inert={collapsedOnPhone}
      >
        {children}
      </div>
    </aside>
  );
}
