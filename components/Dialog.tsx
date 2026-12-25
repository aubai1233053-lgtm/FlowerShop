'use client';
import { useEffect, useRef } from 'react';
import { Icon } from './Icon';

/** Native modal dialog: focus trapping, Escape and inertness come from the browser. */
export function Dialog({ open, onClose, label, closeLabel, className, children }: { open: boolean; onClose: () => void; label: string; closeLabel: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); const outside = useRef(false);
  useEffect(() => { const d = ref.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className={`dialog ${className ?? ''}`} aria-label={label} onClose={onClose}
      onPointerDown={(e) => { outside.current = e.target === e.currentTarget; }} onClick={(e) => { if (outside.current && e.target === e.currentTarget) onClose(); /* not when text was marked and the button let go outside */ }}>
      {open && <div className="dialog-in"><button type="button" className="icon-btn dialog-x" onClick={onClose} aria-label={closeLabel}><Icon name="close" /></button>{children}</div>}
    </dialog>
  );
}
