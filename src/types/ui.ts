import type { Config } from './config';
import type { ToolName } from './engine';

export type ToastType = 'info' | 'ok' | 'error';

export interface Toast {
  id: number;
  msg: string;
  type: ToastType;
}

export interface Hint {
  text: string;
  /** Bumped on every hint so the status bar can replay its pulse. */
  seq: number;
}

/** Snapshot the React UI renders from. Replaced (never mutated) on change. */
export interface UiState {
  config: Readonly<Config>;
  paused: boolean;
  tool: ToolName | null;
  hint: Hint;
  toasts: readonly Toast[];
}

export interface Stats {
  balls: number;
  fps: number;
  ballHist: readonly number[];
  fpsHist: readonly number[];
}

export interface PaletteCommand {
  label: string;
  keyword: string;
  /** Receives the text typed after the keyword (ignored by commands that take no argument). */
  run: (arg: string) => void;
}
