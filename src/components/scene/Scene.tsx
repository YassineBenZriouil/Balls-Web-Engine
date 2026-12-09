import { useEffect, useRef } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';
import Profiler from '../profiler/Profiler';

/**
 * The canvas. A plain sized container that fills the space left of the control panel
 * (above the sheet's peek on phones), so nothing is simulated under the panel.
 */
export default function Scene() {
  const sim = useSimulation();
  const { config, tool } = useUiState();
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = sceneRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    return sim.attach(el, canvas);
  }, [sim]);

  const cursor = tool ? 'cursor-crosshair' : config.grabThrow ? 'cursor-grab active:cursor-grabbing' : 'cursor-default';

  return (
    <div id="scene" ref={sceneRef} className="relative min-h-0 flex-1 overflow-hidden" style={{ background: config.bg }}>
      <canvas ref={canvasRef} className={'block size-full touch-none ' + cursor} aria-label="Ball simulation" />
      {config.grid && (
        <svg className="pointer-events-none absolute inset-0 size-full text-balls-grid-line" aria-hidden="true">
          <defs>
            <pattern id="balls-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0H0V24" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#balls-grid)" />
        </svg>
      )}
      <Profiler />
    </div>
  );
}
