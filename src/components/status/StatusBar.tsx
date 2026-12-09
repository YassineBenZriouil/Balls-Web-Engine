import { useUiState } from '../../simulation-context';

export default function StatusBar() {
  const { hint } = useUiState();
  return (
    <footer id="status-bar">
      {/* Remounting on each new hint replays the pulse animation. */}
      <span id="status-hint" key={hint.seq} className={hint.seq > 0 ? 'pulse' : undefined}>
        {hint.text}
      </span>
      <span className="kbd-hint">
        <kbd>[</kbd> <kbd>]</kbd> balls &middot; <kbd>Ctrl</kbd>+<kbd>K</kbd> palette &middot; <kbd>R</kbd> reset
      </span>
    </footer>
  );
}
