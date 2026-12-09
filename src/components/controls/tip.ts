import { useMemo, useState, type FocusEventHandler, type MouseEventHandler } from 'react';
import type { TipTarget } from './Tooltip';

export interface TipProps {
  'data-tip': string;
  onMouseEnter: MouseEventHandler<HTMLElement>;
  onMouseLeave: MouseEventHandler<HTMLElement>;
  onFocus: FocusEventHandler<HTMLElement>;
  onBlur: FocusEventHandler<HTMLElement>;
}

const canHover = (): boolean => window.matchMedia('(hover: hover)').matches;

/**
 * Shared tooltip state for the panel: `tipProps(text)` wires a field to it.
 * Shown on mouse hover and on keyboard focus; never on touch, where it would cover
 * the control being dragged.
 */
export function useTip(): { tip: TipTarget | null; tipProps: (text: string) => TipProps } {
  const [tip, setTip] = useState<TipTarget | null>(null);
  const tipProps = useMemo(() => {
    const hide = (): void => {
      setTip(null);
    };
    return (text: string): TipProps => ({
      'data-tip': text,
      onMouseEnter: (e) => {
        if (canHover()) setTip({ text, el: e.currentTarget });
      },
      onMouseLeave: hide,
      // React's focus/blur bubble like the native focusin/focusout.
      onFocus: (e) => {
        if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) setTip({ text, el: e.currentTarget });
      },
      onBlur: hide,
    });
  }, []);
  return { tip, tipProps };
}
