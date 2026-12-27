import React, { useEffect } from 'react';
import Icon from './Icon';

// Soft neumorphic segmented toggle (pill with a raised active thumb)
export function Segmented({ options, value, onChange, className = '', small = false, ariaLabel }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const pct = 100 / options.length;
  return (
    <div
      className={`segmented ${small ? 'segmented-sm' : ''} ${className}`}
      role="tablist"
      aria-label={ariaLabel}
      style={{ '--seg-count': options.length }}
    >
      <span
        className="segmented-thumb"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={`segmented-btn ${o.value === value ? 'is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.icon ? <Icon name={o.icon} size={15} /> : null}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal-card ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3 className="modal-title">{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, description, confirmLabel, cancelLabel, danger = true, onConfirm, onClose, busy = false }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="modal-text">{description}</p>
    </Modal>
  );
}

export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div className={`toast ${toast.tone === 'error' ? 'toast-error' : ''}`} role="status" aria-live="polite">
      {toast.message}
    </div>
  );
}
