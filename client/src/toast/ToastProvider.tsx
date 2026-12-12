import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastRegion } from './ToastRegion';
import { ToastContext, type ToastApi, type ToastKind, type ToastMessage } from './toastContext';

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, kind, message }]);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => { push('success', message); },
      error: (message) => { push('error', message); },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}
