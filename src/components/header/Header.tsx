import { useEffect, useState } from 'react';
import { useSimulation } from '../../simulation-context';
import type { Stats } from '../../types/ui';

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

function Sparkline({ id, hist }: { id: string; hist: readonly number[] }) {
  return (
    <svg className="spark" id={id} width={SPARK_W} height={SPARK_H} aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={hist.length ? sparkPoints(hist) : undefined} />
    </svg>
  );
}

const EMPTY: Stats = { balls: 0, fps: 0, ballHist: [], fpsHist: [] };

export default function Header() {
  const sim = useSimulation();
  // Stats arrive twice a second from the render loop, not every frame.
  const [stats, setStats] = useState<Stats>(EMPTY);
  useEffect(() => sim.onStats(setStats), [sim]);

  return (
    <header>
      <div className="brand">
        <h1>Balls</h1>
        <p>jumping engine</p>
      </div>
      <div className="header-right">
        <div id="stats" className="stats">
          <span>
            Balls <b id="stat-balls">{stats.balls}</b>
            <Sparkline id="spark-balls" hist={stats.ballHist} />
          </span>
          <span>
            FPS <b id="stat-fps">{stats.fps}</b>
            <Sparkline id="spark-fps" hist={stats.fpsHist} />
          </span>
        </div>
        <button
          id="theme-toggle"
          className="theme-toggle"
          type="button"
          title="Toggle light / dark theme"
          aria-label="Toggle theme"
          onClick={sim.toggleTheme}
        >
          <svg className="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
          </svg>
          <svg className="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
