import { useEffect, useRef, useState } from 'react';
import { reset, capturePersisted } from '../store';
import type { PersistedState } from '../types';
import './pages.css';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after a reset with the state from before it, so the caller can offer Undo. */
  onReset?: (previous: PersistedState) => void;
}

export default function ResetDialog({ open, onClose, onReset }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Keep mounted briefly while the exit animation plays.
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const id = setTimeout(() => setMounted(false), 160);
      return () => clearTimeout(id);
    }
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={'modal-backdrop' + (closing ? ' is-closing' : '')}
      data-testid="reset-backdrop"
      onMouseDown={(e) => open && e.target === e.currentTarget && onClose()}
    >
      <div className="modal modal-from-sidebar" role="dialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-desc" data-testid="reset-dialog">
        <h2 id="reset-title">Reset portfolio?</h2>
        <p id="reset-desc">
          This clears all holdings, transaction history, your watchlist, and performance history, and restores your
          cash balance to <span className="num">$100,000.00</span>. You can undo it for a few seconds afterwards.
        </p>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="btn" data-testid="reset-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            data-testid="reset-confirm"
            disabled={!open}
            onClick={() => {
              const previous = capturePersisted();
              reset();
              onReset?.(previous);
              onClose();
            }}
          >
            Reset portfolio
          </button>
        </div>
      </div>
    </div>
  );
}
