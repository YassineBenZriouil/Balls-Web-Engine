import { useEffect, useState } from 'react';
import { useSimulation, useUiState } from '../../simulation-context';
import type { Toast } from '../../types/ui';

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setShow(true);
    });
    const hide = setTimeout(() => {
      setShow(false);
    }, 2600);
    const remove = setTimeout(() => {
      onDone(toast.id);
    }, 2900);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
      clearTimeout(remove);
    };
  }, [toast.id, onDone]);

  return <div className={'toast toast-' + toast.type + (show ? ' show' : '')}>{toast.msg}</div>;
}

export default function Toasts() {
  const sim = useSimulation();
  const { toasts } = useUiState();
  return (
    <div id="toasts" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={sim.dismissToast} />
      ))}
    </div>
  );
}
