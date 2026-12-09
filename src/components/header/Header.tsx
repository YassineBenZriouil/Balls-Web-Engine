import { lazy, Suspense, useEffect, useState } from 'react';
import { useSimulation } from '../../simulation-context';
import type { Stats } from '../../types/ui';
import { useReducedMotion } from '../hooks/useReducedMotion';
import Icon from '../icons/Icon';
import LazyBoundary from '../reactbits/LazyBoundary';
import ThemeControl from './ThemeControl';

const StatCount = lazy(() => import('../reactbits/StatCount'));

const SPARK_W = 40;
const SPARK_H = 14;

function sparkPoints(hist: readonly number[]): string {
  const max = Math.max(...hist);
  return hist
    .map((v, i) => {
      // A single sample has no span; pin it to the left edge instead of dividing by zero.
      const x = hist.length > 1 ? (i / (hist.length - 1)) * SPARK_W : 0;
      const y = SPARK_H - (max > 0 ? v / max : 1) * (SPARK_H - 2) - 1;
      return x.toFixed(1) + ',' + y.toFixed(1);
    })
    .join(' ');
}

function Sparkline({ hist }: { hist: readonly number[] }) {
  return (
    <svg className="text-text-ghost max-[760px]:hidden" width={SPARK_W} height={SPARK_H} aria-hidden="true">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={hist.length ? sparkPoints(hist) : undefined}
      />
    </svg>
  );
}

function StatValue({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const plain = <span className="tabular-nums">{value}</span>;
  if (reduced) return plain;
  return (
    <LazyBoundary fallback={plain}>
      <Suspense fallback={plain}>
        <StatCount value={value} />
      </Suspense>
    </LazyBoundary>
  );
}

function Stat({ id, label, value, hist }: { id: string; label: string; value: number; hist: readonly number[] }) {
  return (
    <div className="flex items-center gap-2" id={id}>
      <span className="text-caption text-text-muted">{label}</span>
      <b className="min-w-[3ch] text-value font-semibold text-text-primary tabular-nums">
        <StatValue value={value} />
      </b>
      <Sparkline hist={hist} />
    </div>
  );
}

const EMPTY: Stats = { balls: 0, fps: 0, ballHist: [], fpsHist: [] };

export default function Header({ onOpenPalette }: { onOpenPalette: () => void }) {
  const sim = useSimulation();
  // Stats arrive twice a second from the render loop, not every frame.
  const [stats, setStats] = useState<Stats>(EMPTY);
  useEffect(() => sim.onStats(setStats), [sim]);

  return (
    <header className="flex h-balls-topbar flex-none items-center gap-4 border-b border-balls-edge bg-surface-chrome px-5 max-[760px]:gap-2 max-[760px]:px-3">
      <div className="mr-auto flex items-center gap-2">
        <Icon name="ball" className="size-icon-md text-text-primary max-[760px]:hidden" />
        <h1 className="text-title text-text-primary">Balls</h1>
      </div>
      <div className="flex items-center gap-5 max-[760px]:gap-3" aria-label="Live stats">
        <Stat id="stat-balls" label="Balls" value={stats.balls} hist={stats.ballHist} />
        <Stat id="stat-fps" label="FPS" value={stats.fps} hist={stats.fpsHist} />
      </div>
      <ThemeControl />
      <button
        type="button"
        className="balls-btn w-9 px-0 min-[761px]:w-auto min-[761px]:px-3"
        title="Command palette (Ctrl+K)"
        aria-label="Open the command palette"
        onClick={onOpenPalette}
      >
        <Icon name="search" />
        <span className="max-[760px]:hidden">Commands</span>
        <kbd className="max-[760px]:hidden">{navigator.platform.startsWith('Mac') ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
    </header>
  );
}
