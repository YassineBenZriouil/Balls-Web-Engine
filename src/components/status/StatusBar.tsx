import { useUiState } from '../../simulation-context';

/** Desktop status line under the canvas: the current hint and the main shortcuts. */
export default function StatusBar() {
  const { hint } = useUiState();
  return (
    <footer
      id="status-bar"
      className="flex h-balls-statusbar flex-none items-center justify-between gap-4 border-t border-balls-edge bg-surface-chrome px-5 text-caption text-text-muted max-[760px]:hidden"
    >
      <span id="status-hint" className="truncate" aria-live="polite">
        {hint.text}
      </span>
      <span className="flex flex-none items-center gap-1.5 max-[1000px]:hidden">
        <kbd>[</kbd>
        <kbd>]</kbd> balls <span className="mx-1 text-text-disabled">·</span>
        <kbd>Space</kbd> pause <span className="mx-1 text-text-disabled">·</span>
        <kbd>H</kbd> hop <span className="mx-1 text-text-disabled">·</span>
        <kbd>R</kbd> reset <span className="mx-1 text-text-disabled">·</span>
        <kbd>X</kbd> randomize <span className="mx-1 text-text-disabled">·</span>
        <kbd>Ctrl</kbd>
        <kbd>K</kbd> commands
      </span>
    </footer>
  );
}
