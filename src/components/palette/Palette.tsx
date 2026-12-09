import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimulation } from '../../simulation-context';
import type { PaletteCommand } from '../../types/ui';
import { buildCommands, matchCommands, pickCommand } from './commands';

interface PaletteProps {
  open: boolean;
  /** Changes whenever the palette is toggled; remounts the body with an empty query. */
  seq: number;
  onClose: () => void;
}

interface PaletteBodyProps {
  open: boolean;
  onClose: () => void;
}

function PaletteBody({ open, onClose }: PaletteBodyProps) {
  const sim = useSimulation();
  const commands = useMemo(() => buildCommands(sim), [sim]);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    if (open) input.focus();
    else input.blur();
  }, [open]);

  const qq = query.trim().toLowerCase();
  const matches = matchCommands(commands, query);

  function runCommand(c: PaletteCommand, value: string): void {
    c.run(value);
    onClose();
  }

  return (
    <div className="palette-inner">
      <input
        id="palette-input"
        ref={inputRef}
        type="text"
        placeholder="Type a command, e.g. 'count 120' or 'theme dark'…"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const [kw = '', ...rest] = qq.split(/\s+/);
            const arg = rest.join(' ');
            const c = pickCommand(commands, kw, arg) ?? matches[0];
            if (c) runCommand(c, arg);
          } else if (e.key === 'Escape') {
            onClose();
          }
        }}
      />
      <ul id="palette-list">
        {matches.slice(0, 10).map((c) => (
          <li
            key={c.label}
            onClick={() => {
              runCommand(c, qq.replace(/^\S+\s*/, ''));
            }}
          >
            {c.label}
          </li>
        ))}
        {!matches.length && <li className="empty">No matching command</li>}
      </ul>
    </div>
  );
}

export default function Palette({ open, seq, onClose }: PaletteProps) {
  return (
    <div id="palette" className={open ? 'palette' : 'palette hidden'} role="dialog" aria-label="Command palette">
      <PaletteBody key={seq} open={open} onClose={onClose} />
    </div>
  );
}
