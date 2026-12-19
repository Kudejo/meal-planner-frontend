import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { errorMessage } from '../api/client';
import { Button, FormError, IconButton } from './ui';

/** Mount it to open it. The native element traps focus, closes on Escape and restores focus. */
export function Dialog({
  title, onClose, children, wide = false,
}: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref} aria-labelledby={titleId}
      onCancel={(event) => {
        // File pickers and the like also bubble a cancel event.
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-lg bg-paper p-0 text-ink ${wide ? 'max-w-2xl' : 'max-w-lg'}`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-paper py-2 pr-2 pl-5">
        <h2 id={titleId} className="min-w-0 text-xl font-bold wrap-anywhere">{title}</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({
  title, children, confirmLabel, onConfirm, onClose, danger = true,
}: {
  title: string; children: ReactNode; confirmLabel: string; danger?: boolean;
  /** Should close the dialog or leave the page when it succeeds. Errors are shown here. */
  onConfirm: () => Promise<unknown>; onClose: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const confirm = async () => {
    setPending(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (reason) {
      setError(errorMessage(reason));
      setPending(false);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-4">
        <div className="space-y-2">{children}</div>
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} pending={pending} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
