import { useEffect } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';
import type { Toast } from '../../types/ui';
import Icon from '../icons/Icon';

const TIMEOUT: Record<Toast['type'], number> = { info: 2800, ok: 2800, error: 6000 };

/** YBZ toast: appears and leaves instantly, bottom centre, red icon only for errors. */
function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  useEffect(() => {
    const t = setTimeout(() => {
      onDone(toast.id);
    }, TIMEOUT[toast.type]);
    return () => {
      clearTimeout(t);
    };
  }, [toast.id, toast.type, onDone]);

  return (
    <div
      className="pointer-events-auto flex max-w-[420px] items-center gap-2.5 rounded-control border border-balls-edge bg-surface-chrome py-1.5 pr-1.5 pl-3.5 text-body text-text-secondary"
      role={toast.type === 'error' ? 'alert' : 'status'}
    >
      <Icon
        name={toast.type === 'error' ? 'error' : toast.type === 'ok' ? 'check' : 'info'}
        className={'size-icon-button flex-none ' + (toast.type === 'error' ? 'text-error' : 'text-text-muted')}
      />
      <span className="min-w-0 flex-1">{toast.msg}</span>
      <button
        type="button"
        className="balls-icon-btn"
        title="Dismiss"
        aria-label="Dismiss"
        onClick={() => {
          onDone(toast.id);
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

export default function Toasts() {
  const sim = useSimulation();
  const { toasts } = useUiState();
  return (
    <div
      id="toasts"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--balls-statusbar-h)+16px)] z-[80] flex flex-col items-center gap-2 px-4 min-[761px]:right-balls-panel max-[760px]:bottom-[calc(var(--balls-sheet-peek)+12px)]"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={sim.dismissToast} />
      ))}
    </div>
  );
}
