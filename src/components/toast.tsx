import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './icons';

type ToastOptions = {
  kind?: 'success' | 'error';
  action?: { label: string; onClick: () => void };
  link?: { label: string; to: string };
};
type Toast = ToastOptions & { id: number; message: string };
const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const dismiss = useCallback(
    (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), [],
  );
  const show = useCallback((message: string, options: ToastOptions = {}) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-2), { ...options, id, message }]);
    // Errors stay until dismissed, because they often need something done.
    if (options.kind !== 'error') setTimeout(() => dismiss(id), options.link || options.action ? 10_000 : 5_000);
  }, [dismiss]);

  const render = (kind: 'success' | 'error') =>
    toasts.filter((toast) => (toast.kind ?? 'success') === kind).map((toast) => {
      const actionClass = 'inline-flex min-h-11 items-center px-2 font-bold underline underline-offset-4';
      return (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-2 rounded-md py-1 pr-1 pl-4 text-white shadow-lg ${kind === 'error' ? 'bg-tomato-dark' : 'bg-ink'}`}
        >
          <Icon name={kind === 'error' ? 'alert' : 'check'} />
          <p className="grow py-2 wrap-anywhere">{toast.message}</p>
          {toast.action && (
            <button
              type="button" className={actionClass}
              onClick={() => { dismiss(toast.id); toast.action?.onClick(); }}
            >
              {toast.action.label}
            </button>
          )}
          {toast.link && (
            <Link to={toast.link.to} className={actionClass} onClick={() => dismiss(toast.id)}>{toast.link.label}</Link>
          )}
          <button
            type="button" aria-label="Dismiss message" onClick={() => dismiss(toast.id)}
            className="inline-flex size-11 shrink-0 items-center justify-center"
          >
            <Icon name="close" />
          </button>
        </div>
      );
    });

  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-50 mx-auto max-w-md space-y-2">
        <div role="status" className="space-y-2">{render('success')}</div>
        <div role="alert" className="space-y-2">{render('error')}</div>
      </div>
    </ToastContext>
  );
}
