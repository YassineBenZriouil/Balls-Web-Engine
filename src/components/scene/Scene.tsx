import { useEffect, useRef } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';

export default function Scene() {
  const sim = useSimulation();
  const { config } = useUiState();
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = sceneRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    return sim.attach(el, canvas);
  }, [sim]);

  return (
    <section id="scene-mount">
      <div className="scene" ref={sceneRef}>
        <canvas ref={canvasRef} />
        <div className="grid-overlay" style={{ display: config.grid ? 'block' : 'none' }} />
      </div>
    </section>
  );
}
