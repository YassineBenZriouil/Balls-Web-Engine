import { useEffect, useState } from 'react';
import Controls from './components/controls/Controls';
import Header from './components/header/Header';
import Onboarding from './components/onboarding/Onboarding';
import Palette from './components/palette/Palette';
import Profiler from './components/profiler/Profiler';
import Scene from './components/scene/Scene';
import StatusBar from './components/status/StatusBar';
import Toasts from './components/toasts/Toasts';
import { hasSeenOnboarding, markOnboardingSeen } from './config/storage';
import { useSimulation, useUiState } from './simulation-context';

function isTypingTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
}

export default function App() {
  const sim = useSimulation();
  const { tool } = useUiState();
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** Bumped on every toggle so the palette reopens with an empty query. */
  const [paletteSeq, setPaletteSeq] = useState(0);
  const [onboardOpen, setOnboardOpen] = useState(() => !hasSeenOnboarding());

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setPaletteSeq((n) => n + 1);
        return;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) sim.redo();
        else sim.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        sim.redo();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        sim.togglePause();
      } else if (key === 'h') sim.hop();
      else if (key === 'r') sim.reset();
      else if (e.key === '[') sim.bumpCount(-10);
      else if (e.key === ']') sim.bumpCount(10);
      else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setOnboardOpen(false);
        if (sim.getState().tool) sim.setTool(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sim]);

  return (
    <>
      <Header />
      <div id="layout">
        <Scene />
        <Controls activeTool={tool} />
      </div>
      <StatusBar />
      <Toasts />
      <Profiler />
      <Onboarding
        open={onboardOpen}
        onDismiss={() => {
          setOnboardOpen(false);
          markOnboardingSeen();
        }}
      />
      <Palette
        open={paletteOpen}
        seq={paletteSeq}
        onClose={() => {
          setPaletteOpen(false);
        }}
      />
    </>
  );
}
