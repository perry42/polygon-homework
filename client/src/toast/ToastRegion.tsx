import { useEffect } from 'react';
import type { ToastMessage } from './toastContext';

const SUCCESS_DISMISS_MS = 4000;

interface ToastItemProps {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps) {
  const { id, kind, message } = toast;

  useEffect(() => {
    if (kind !== 'success') {
      return;
    }
    const timer = window.setTimeout(() => {
      onDismiss(id);
    }, SUCCESS_DISMISS_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [id, kind, onDismiss]);

  return (
    <div className={`toast toast--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="toast__message">{message}</span>
      {kind === 'error' && (
        <button type="button" className="btn btn--secondary" onClick={() => { onDismiss(id); }}>
          Dismiss
        </button>
      )}
    </div>
  );
}

interface ToastRegionProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastRegion({ toasts, onDismiss }: ToastRegionProps) {
  return (
    <div className="toast-region">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
