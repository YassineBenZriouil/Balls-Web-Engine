import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimulation } from '../../simulation-context';
import type { PaletteCommand } from '../../types/ui';
import Icon from '../icons/Icon';
import { buildCommands, matchCommands, pickCommand } from './commands';

interface PaletteProps {
  open: boolean;
  /** Changes whenever the palette is toggled; remounts the body with an empty query. */
  seq: number;
  onClose: () => void;
}

const MAX_ROWS = 10;

function PaletteBody({ onClose }: { onClose: () => void }) {
  const sim = useSimulation();
  const commands = useMemo(() => buildCommands(sim), [sim]);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    return () => {
      previous?.focus();
    };
  }, []);

  const qq = query.trim().toLowerCase();
  const matches = matchCommands(commands, query).slice(0, MAX_ROWS);
  const activeIndex = Math.min(active, Math.max(0, matches.length - 1));

  function runCommand(c: PaletteCommand, value: string): void {
    c.run(value);
    onClose();
  }

  return (
    <div
      className="w-[520px] max-w-[calc(100vw-32px)] overflow-hidden rounded-card border border-border-default bg-surface-chrome max-[760px]:w-full max-[760px]:max-w-none max-[760px]:rounded-t-none"
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <div className="flex h-[52px] items-center gap-3 border-b border-border-subtle pr-2 pl-4">
        <Icon name="search" className="size-icon-button flex-none text-text-ghost" />
        <input
          id="palette-input"
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={matches.length ? `palette-opt-${activeIndex}` : undefined}
          aria-label="Command"
          placeholder="Type a command, e.g. count 120 or theme light"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-input focus-visible:outline-none text-text-primary placeholder:text-text-placeholder"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((activeIndex + 1) % Math.max(1, matches.length));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((activeIndex - 1 + matches.length) % Math.max(1, matches.length));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const [kw = '', ...rest] = qq.split(/\s+/);
              const arg = rest.join(' ');
              // An argument ("count 120") picks by keyword; otherwise the highlighted row runs.
              const c = (arg ? pickCommand(commands, kw, arg) : undefined) ?? matches[activeIndex];
              if (c) runCommand(c, arg);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            } else if (e.key === 'Tab') {
              e.preventDefault();
            }
          }}
        />
        <button
          type="button"
          className="flex h-11 min-w-11 items-center justify-center rounded-tab px-2 text-button-ghost text-text-muted hover:text-text-primary"
          aria-label="Close"
          onClick={onClose}
        >
          <kbd className="max-[760px]:hidden">esc</kbd>
          <span className="min-[761px]:hidden">Cancel</span>
        </button>
      </div>
      <ul id="palette-list" role="listbox" aria-label="Commands" className="max-h-[min(480px,64dvh)] overflow-y-auto p-2">
        {matches.map((c, i) => (
          <li
            key={c.label}
            id={`palette-opt-${i}`}
            role="option"
            aria-selected={i === activeIndex}
            className={
              'flex min-h-touch-target cursor-pointer items-center justify-between gap-3 rounded-tab px-3 text-[0.875rem] tracking-ui ' +
              (i === activeIndex ? 'bg-state-active font-medium text-text-primary' : 'text-text-secondary')
            }
            onMouseMove={() => {
              if (i !== activeIndex) setActive(i);
            }}
            onClick={() => {
              runCommand(c, qq.replace(/^\S+\s*/, ''));
            }}
          >
            {c.label}
            <span className="text-caption text-text-ghost">{c.keyword.split(' ')[0]}</span>
          </li>
        ))}
        {!matches.length && <li className="py-6 text-center text-body text-text-ghost">No matching command</li>}
      </ul>
    </div>
  );
}

/** Command palette (YBZ): opens instantly over a scrim, 12dvh from the top. */
export default function Palette({ open, seq, onClose }: PaletteProps) {
  if (!open) return null;
  return (
    <div
      id="palette"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[100] flex items-start justify-center bg-scrim pt-[12dvh] max-[760px]:pt-0"
      onClick={onClose}
    >
      <PaletteBody key={seq} onClose={onClose} />
    </div>
  );
}
