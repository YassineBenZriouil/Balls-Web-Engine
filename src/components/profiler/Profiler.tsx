import { useEffect, useRef } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';

/** Physics/render timing readout; the render loop writes its text directly each frame. */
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

  return <div id="profiler" ref={ref} className={config.profiler ? 'profiler' : 'profiler hidden'} />;
}
