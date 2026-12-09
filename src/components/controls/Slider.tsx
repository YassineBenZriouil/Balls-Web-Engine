import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { SliderKey } from '../../types/config';
import type { TipProps } from './tip';

interface EditableOutputProps {
  id: string;
  text: string;
  onCommit: (value: string) => void;
}

/** Slider readout; double-click to type an exact value (Enter/blur commits, Escape cancels). */
function EditableOutput({ id, text, onCommit }: EditableOutputProps) {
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

  return (
    <output
      id={id}
      onDoubleClick={() => {
        setEditing(true);
      }}
    >
      {editing ? (
        <input
          ref={inputRef}
          type="number"
          className="out-edit"
          defaultValue={text}
          step="any"
          onBlur={() => {
            finish(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              finish(true);
            } else if (e.key === 'Escape') {
              finish(false);
            }
          }}
        />
      ) : (
        text
      )}
    </output>
  );
}

export interface SliderProps {
  configKey: SliderKey;
  /** Element id suffix: `c-<id>` for the input, `o-<id>` for the readout. */
  id: string;
  label: string;
  icon: ReactNode;
  min: number;
  max: number;
  step: number;
  value: number;
  format: (v: number) => string;
  tipProps: TipProps;
  onChange: (key: SliderKey, value: number, forceHistory?: boolean) => void;
  onCommit: (key: SliderKey) => void;
  onReset: (key: SliderKey) => void;
}

function clampNum(raw: string, min: number, max: number): number {
  const v = Number(raw);
  if (Number.isNaN(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export default function Slider(props: SliderProps) {
  const { configKey, id, label, icon, min, max, step, value, format, tipProps, onChange, onCommit, onReset } = props;
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onCommit);

  useEffect(() => {
    commitRef.current = onCommit;
  }, [onCommit]);

  // React's onChange is the native `input` event; the native `change` (end of a drag
  // or key press) closes the undo group and hides the bubble.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onNativeChange = (): void => {
      setDragging(false);
      commitRef.current(configKey);
    };
    input.addEventListener('change', onNativeChange);
    return () => {
      input.removeEventListener('change', onNativeChange);
    };
  }, [configKey]);

  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const text = format(value);
  const rangeStyle: CSSProperties & Record<'--pct', string> = { '--pct': `${pct}%` };

  return (
    <label className="field" {...tipProps}>
      <span className="label">
        {icon}
        {label}
      </span>
      <button
        type="button"
        className="reset-val"
        data-key={configKey}
        title="Reset to default"
        onClick={() => {
          onReset(configKey);
        }}
      >
        &#8635;
      </button>
      <EditableOutput
        id={'o-' + id}
        text={text}
        onCommit={(raw) => {
          onChange(configKey, clampNum(raw, min, max), true);
        }}
      />
      <div className={dragging ? 'range-wrap dragging' : 'range-wrap'}>
        <input
          ref={inputRef}
          type="range"
          id={'c-' + id}
          min={min}
          max={max}
          step={step}
          value={value}
          style={rangeStyle}
          onPointerDown={() => {
            setDragging(true);
          }}
          onChange={(e) => {
            onChange(configKey, Number(e.target.value));
          }}
        />
        <span className="bubble" style={{ left: `${pct}%` }}>
          {text}
        </span>
      </div>
    </label>
  );
}
