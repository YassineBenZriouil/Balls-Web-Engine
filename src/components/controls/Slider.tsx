import { useEffect, useRef, useState } from 'react';
import type { SliderKey } from '../../types/config';
import Icon, { type IconName } from '../icons/Icon';
import ResetButton from './ResetButton';
import type { TipProps } from './tip';
import { formatValue, parseValue } from './units';

interface ReadoutProps {
  id: string;
  label: string;
  text: string;
  onCommit: (text: string) => void;
}

/** Slider readout: click (or Enter) to type an exact value; Enter or blur commits, Escape cancels. */
function Readout({ id, label, text, onCommit }: ReadoutProps) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!editing) return;
    doneRef.current = false;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function finish(commit: boolean): void {
    if (doneRef.current) return;
    doneRef.current = true;
    const v = inputRef.current?.value ?? text;
    setEditing(false);
    if (commit) onCommit(v);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        className="balls-readout-input"
        aria-label={label + ' value'}
        defaultValue={text}
        onBlur={() => {
          finish(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            finish(false);
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      id={id}
      className="balls-readout"
      title="Type a value"
      aria-label={`${label}: ${text}. Type a value`}
      onClick={() => {
        setEditing(true);
      }}
    >
      {text}
    </button>
  );
}

export interface SliderProps {
  configKey: SliderKey;
  /** Element id suffix: `c-<id>` for the input, `o-<id>` for the readout. */
  id: string;
  label: string;
  icon: IconName;
  min: number;
  max: number;
  step: number;
  value: number;
  /** True while the value differs from its default: shows the reset button. */
  changed: boolean;
  tipProps: TipProps;
  onChange: (key: SliderKey, value: number, forceHistory?: boolean) => void;
  onCommit: (key: SliderKey) => void;
  onReset: (key: SliderKey) => void;
}

/**
 * One slider row. The wrapper is a <div>: only the text is a <label>, so clicking the
 * label or the readout never reaches the reset button.
 */
export default function Slider(props: SliderProps) {
  const { configKey, id, label, icon, min, max, step, value, changed, tipProps, onChange, onCommit, onReset } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onCommit);

  useEffect(() => {
    commitRef.current = onCommit;
  }, [onCommit]);

  // React's onChange is the native `input` event; the native `change` (end of a drag
  // or key press) closes the undo group.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onNativeChange = (): void => {
      commitRef.current(configKey);
    };
    input.addEventListener('change', onNativeChange);
    return () => {
      input.removeEventListener('change', onNativeChange);
    };
  }, [configKey]);

  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const text = formatValue(configKey, value);

  return (
    <div className="flex flex-col gap-1 py-1" {...tipProps}>
      <div className="flex items-center gap-1">
        <label htmlFor={'c-' + id} className="balls-label mr-auto">
          <Icon name={icon} />
          {label}
        </label>
        <ResetButton
          label={label}
          hidden={!changed}
          onReset={() => {
            onReset(configKey);
          }}
        />
        <Readout
          id={'o-' + id}
          label={label}
          text={text}
          onCommit={(raw) => {
            const v = parseValue(configKey, raw);
            if (v !== null) onChange(configKey, v, true);
          }}
        />
      </div>
      <div className="balls-range">
        <span className="balls-range-track" />
        <span className="balls-range-fill" style={{ width: `calc(8px + (100% - 16px) * ${(pct / 100).toFixed(4)})` }} />
        <input
          ref={inputRef}
          type="range"
          id={'c-' + id}
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={text}
          onChange={(e) => {
            onChange(configKey, Number(e.target.value));
          }}
        />
      </div>
    </div>
  );
}
