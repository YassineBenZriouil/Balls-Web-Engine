import { useSyncExternalStore } from 'react';
import { useUiState } from '../../simulation-context';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => {
    mq.removeEventListener('change', onChange);
  };
}

const getSnapshot = (): boolean => window.matchMedia(QUERY).matches;

/** True when the OS asks for reduced motion or the app's Reduced motion setting is on. */
export function useReducedMotion(): boolean {
  const os = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const { config } = useUiState();
  return os || config.reducedMotion;
}
