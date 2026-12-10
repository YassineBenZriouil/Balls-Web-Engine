import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { RANGES } from '../../config/defaults';

interface LightPadProps {
  azimuth: number;
  elevation: number;
  /** Called while dragging (or per key press) with both angles. */
  onChange: (azimuth: number, elevation: number) => void;
  /** End of a drag or key press: closes the undo step. */
  onCommit: () => void;
}

const [AZ_MIN, AZ_MAX] = RANGES.lightAzimuth;
const [EL_MIN, EL_MAX] = RANGES.lightElevation;

/**
 * Light direction as a top view of the box: the dot is where the key light hangs.
 * Around the rim is low light, the centre is straight overhead; the glass (the
 * viewer's side) is at the bottom. Drag the dot, or use the arrow keys
 * (left/right turn it, up/down raise and lower it; Shift for fine steps).
 */
export default function LightPad({ azimuth, elevation, onChange, onCommit }: LightPadProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const az = (azimuth * Math.PI) / 180;
  const reach = Math.cos((elevation * Math.PI) / 180);
  const x = 50 + Math.sin(az) * reach * 42;
  const y = 50 + Math.cos(az) * reach * 42;

  function fromPointer(e: PointerEvent<HTMLDivElement>): void {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - rect.left) / rect.width - 0.5;
    const dy = (e.clientY - rect.top) / rect.height - 0.5;
    const dist = Math.min(1, Math.hypot(dx, dy) / 0.42);
    const nextAz = Math.round((Math.atan2(dx, dy) * 180) / Math.PI);
    const nextEl = Math.round((Math.acos(dist) * 180) / Math.PI);
    onChange(Math.min(AZ_MAX, Math.max(AZ_MIN, nextAz)), Math.min(EL_MAX, Math.max(EL_MIN, nextEl)));
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const step = e.shiftKey ? 1 : 5;
    let a = azimuth;
    let el = elevation;
    if (e.key === 'ArrowLeft') a -= step;
    else if (e.key === 'ArrowRight') a += step;
    else if (e.key === 'ArrowUp') el += step;
    else if (e.key === 'ArrowDown') el -= step;
    else return;
    e.preventDefault();
    if (a > AZ_MAX) a -= 360;
    if (a < AZ_MIN) a += 360;
    onChange(a, Math.min(EL_MAX, Math.max(EL_MIN, el)));
    onCommit();
  }

  return (
    <div
      ref={ref}
      className="balls-lightpad"
      role="slider"
      tabIndex={0}
      aria-label="Key light direction"
      aria-valuemin={AZ_MIN}
      aria-valuemax={AZ_MAX}
      aria-valuenow={Math.round(azimuth)}
      aria-valuetext={`${Math.round(azimuth)} degrees around, ${Math.round(elevation)} degrees high`}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) fromPointer(e);
      }}
      onPointerUp={() => {
        if (!dragging.current) return;
        dragging.current = false;
        onCommit();
      }}
      onPointerCancel={() => {
        dragging.current = false;
        onCommit();
      }}
      onKeyDown={onKeyDown}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1">
        <circle cx="50" cy="50" r="42" opacity="0.5" />
        <circle cx="50" cy="50" r="21" opacity="0.25" strokeDasharray="2 3" />
        {/* The box from above, glass at the bottom. */}
        <rect x="35" y="41" width="30" height="18" rx="1.5" opacity="0.8" />
        <path d="M35 59h30" strokeWidth="2.2" opacity="0.9" />
        <line x1="50" y1="50" x2={x} y2={y} opacity="0.45" />
      </svg>
      <span className="balls-lightpad-dot" style={{ left: `${x}%`, top: `${y}%` }} />
    </div>
  );
}
