import { useEffect, useState } from 'react';
import Controls from './components/controls/Controls';
import Header from './components/header/Header';
import Onboarding from './components/onboarding/Onboarding';
import Palette from './components/palette/Palette';
import Scene from './components/scene/Scene';
import StatusBar from './components/status/StatusBar';
import { useTheme } from './components/theme/theme';
import Toasts from './components/toasts/Toasts';
import { hasSeenOnboarding, markOnboardingSeen } from './config/storage';
import { useSimulation } from './simulation-context';

const TEXT_INPUTS = new Set(['text', 'search', 'number', 'email', 'url', 'password', 'tel']);

/** Keyboard shortcuts stay off while typing; radios, checkboxes and sliders don't count. */
function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return true;
  return t instanceof HTMLInputElement && TEXT_INPUTS.has(t.type);
}

export default function App() {
  const sim = useSimulation();
  const { resolved } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** Bumped on every open so the palette starts with an empty query. */
  const [paletteSeq, setPaletteSeq] = useState(0);
  const [onboardOpen, setOnboardOpen] = useState(() => !hasSeenOnboarding());

  // The canvas follows the UI theme (monochrome defaults for colours the user hasn't picked).
  useEffect(() => {
    sim.setTheme(resolved);
  }, [sim, resolved]);

  const dismissOnboarding = (): void => {
    setOnboardOpen(false);
    markOnboardingSeen();
  };

  const openPalette = (): void => {
    setPaletteOpen(true);
    setPaletteSeq((n) => n + 1);
  };

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setPaletteSeq((n) => n + 1);
        return;
      }
      if (isTypingTarget(e.target)) return;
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
      if (mod || e.altKey) return;

      if (e.key === ' ') {
        // Space on a focused button or checkbox activates it; only take it elsewhere.
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
        e.preventDefault();
        sim.togglePause();
      } else if (key === 'h') sim.hop();
      else if (key === 'r') sim.reset();
      else if (key === 'x') sim.randomize({ world: true });
      else if (e.key === '[') sim.bumpCount(-10);
      else if (e.key === ']') sim.bumpCount(10);
      else if (e.key === 'Escape') {
        setPaletteOpen(false);
        if (sim.getState().tool) sim.setTool(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sim]);

  // Esc also closes the hero (and counts as seen).
  useEffect(() => {
    if (!onboardOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') dismissOnboarding();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onboardOpen]);

  return (
    <div className="flex h-dvh flex-col">
      <Header onOpenPalette={openPalette} />
      <div className="balls-stage flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <Scene />
          <StatusBar />
        </main>
        <Controls />
      </div>
      <Toasts />
      <Onboarding open={onboardOpen} onDismiss={dismissOnboarding} />
      <Palette
        open={paletteOpen}
        seq={paletteSeq}
        onClose={() => {
          setPaletteOpen(false);
        }}
      />
    </div>
  );
}
