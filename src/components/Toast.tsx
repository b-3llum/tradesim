import { useEffect } from 'react';

export interface ToastData {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Single bottom-center toast with an optional action (e.g. Undo). Auto-dismisses. */
export default function Toast({ toast, onDismiss, duration = 8000 }: { toast: ToastData | null; onDismiss: () => void; duration?: number }) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(onDismiss, duration);
    return () => clearTimeout(id);
  }, [toast, onDismiss, duration]);

  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite" key={toast.id} data-testid="toast">
      <span>{toast.message}</span>
      {toast.actionLabel && (
        <button
          type="button"
          className="toast-action"
          data-testid="toast-action"
          onClick={() => {
            toast.onAction?.();
            onDismiss();
          }}
        >
          {toast.actionLabel}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
