import { lazy, Suspense, useEffect, useRef } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import LazyBoundary from '../reactbits/LazyBoundary';

const HeroTitle = lazy(() => import('../reactbits/HeroTitle'));

interface OnboardingProps {
  open: boolean;
  onDismiss: () => void;
}

const TITLE = 'Balls';
const TITLE_CLASS = 'text-headline leading-tight text-text-primary';

const MOD = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl';

const SHORTCUTS: readonly [keys: readonly string[], text: string][] = [
  [['Drag'], 'Shove the balls, or grab one and throw it'],
  [['Space'], 'Pause and play'],
  [['H'], 'Hop: launch every ball'],
  [['R'], 'Reset the scene'],
  [['X'], 'Randomize everything'],
  [['[', ']'], 'Ten fewer or more balls'],
  [[MOD, 'K'], 'Command palette'],
  [[MOD, 'Z'], 'Undo a change'],
];

function Title() {
  const reduced = useReducedMotion();
  const still = <h1 className={TITLE_CLASS}>{TITLE}</h1>;
  if (reduced) return still;
  return (
    <LazyBoundary fallback={still}>
      {/* Same box, invisible, while the chunk loads: the letters then drop into it. */}
      <Suspense fallback={<h1 className={TITLE_CLASS + ' invisible'}>{TITLE}</h1>}>
        <div role="heading" aria-level={1}>
          <HeroTitle text={TITLE} />
        </div>
      </Suspense>
    </LazyBoundary>
  );
}

/** First-visit hero over the live simulation (balls-onboard in localStorage). */
export default function Onboarding({ open, onDismiss }: OnboardingProps) {
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) startRef.current?.focus({ preventScroll: true });
  }, [open]);

  if (!open) return null;

  return (
    <div
      id="onboard"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboard-pitch"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-scrim p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="w-full max-w-[400px] rounded-card border border-border-subtle bg-surface-card p-6 max-[760px]:rounded-card-mobile max-[760px]:p-card-padding-mobile">
        <Title />
        <p id="onboard-pitch" className="mt-3 text-value text-text-secondary">
          A glass-fronted box of real-looking balls. Pick what they are made of, light them like a studio, draw pads and blocks, then fling them around.
        </p>
        <div className="mt-6 mb-2 text-label uppercase text-text-muted">Shortcuts</div>
        <dl className="flex flex-col">
          {SHORTCUTS.map(([keys, text]) => (
            <div key={text} className="flex items-center gap-3 border-t border-border-subtle py-2">
              <dt className="flex w-20 flex-none gap-1">
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
              <dd className="text-body text-text-secondary">{text}</dd>
            </div>
          ))}
        </dl>
        <button ref={startRef} id="onboard-dismiss" type="button" className="balls-btn balls-btn-primary mt-6 h-control w-full" onClick={onDismiss}>
          Start
        </button>
      </div>
    </div>
  );
}
