import { useEffect, useRef } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';

/** Physics/render timing readout over the canvas; the render loop writes its text each frame. */
export default function Profiler() {
  const sim = useSimulation();
  const { config } = useUiState();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sim.setProfilerSink(ref.current);
    return () => {
      sim.setProfilerSink(null);
    };
  }, [sim]);

  return (
    <div
      id="profiler"
      ref={ref}
      hidden={!config.profiler}
      className="pointer-events-none absolute top-3 left-3 z-10 rounded-chip border border-balls-edge bg-surface-chrome px-2.5 py-1 font-mono text-code text-text-secondary tabular-nums"
    />
  );
}
