import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { Button } from './Field';
import { useUI } from '../../context/UIContext';

export function Modal({ onClose, label, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    document.body.style.overflow = 'hidden';
    const first = ref.current?.querySelector('input, textarea, select, button');
    first?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') { // keep focus inside the dialog
        const els = ref.current.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea, select, a[href]');
        if (!els.length) return;
        const a = els[0]; const z = els[els.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" ref={ref} role="dialog" aria-modal="true" aria-label={label} style={wide ? { maxWidth: 560 } : undefined}>
        {children}
      </div>
    </div>
  );
}

/** Confirmation before destructive or irreversible actions. Optional note field (e.g. rejection reason). */
export function ConfirmDialog({ title, body, yesLabel, tone = 'warn', withNote, noteLabel, onYes, onClose }) {
  const { t } = useUI();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try { await onYes(note.trim()); } finally { setBusy(false); }
  };
  return (
    <Modal onClose={onClose} label={title}>
      <div className={`m-icon ${tone === 'bad' ? 'bad' : tone === 'ok' ? 'ok' : ''}`}><Icon name={tone === 'ok' ? 'check' : 'alert'} size={28} /></div>
      <h3>{title}</h3>
      <p>{body}</p>
      {withNote && (
        <div className="field">
          <label htmlFor="cf-note">{noteLabel || t.noteOptional}</label>
          <textarea id="cf-note" rows="3" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
      <div className="row">
        <Button variant="ghost" onClick={onClose} disabled={busy}>{t.goBack}</Button>
        <Button variant={tone === 'bad' ? 'danger' : tone === 'ok' ? 'ok' : 'navy'} onClick={go} busy={busy}>{yesLabel}</Button>
      </div>
    </Modal>
  );
}
