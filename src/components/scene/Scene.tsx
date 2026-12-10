import { useEffect, useRef } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';
import Icon from '../icons/Icon';
import Profiler from '../profiler/Profiler';

/**
 * The window into the box. A plain sized container that fills the space left of the
 * control panel (above the sheet's peek on phones); the 3D stage puts its own canvas
 * in here and follows the container's size with a ResizeObserver.
 */
export default function Scene() {
  const sim = useSimulation();
  const { config, tool, stage, failure } = useUiState();
  const sceneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    return sim.attach(el);
  }, [sim]);

  const cursor = tool ? 'cursor-crosshair' : config.grabThrow ? 'cursor-grab active:cursor-grabbing' : 'cursor-default';

  return (
    <div
      id="scene"
      ref={sceneRef}
      className={'relative min-h-0 flex-1 touch-none overflow-hidden select-none ' + cursor}
      style={{ background: config.bg }}
      data-stage={stage}
    >
      {stage === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-live="polite">
          <span className="balls-loading text-caption text-text-muted">Setting up the box…</span>
        </div>
      )}
      {stage === 'failed' && failure && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div role="alert" className="w-full max-w-[380px] rounded-card border border-border-subtle bg-surface-card p-6">
            <div className="flex items-center gap-2 text-text-primary">
              <Icon name="info" className="size-icon-md" />
              <h2 className="text-heading">{failure.title}</h2>
            </div>
            <p className="mt-3 text-body text-text-secondary">{failure.detail}</p>
            <p className="mt-3 text-body text-text-muted">The controls still work and your settings are kept for next time.</p>
          </div>
        </div>
      )}
      <Profiler />
    </div>
  );
}
