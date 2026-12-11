import React, { useRef, useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Field';
import { Icon } from './ui/Icon';
import { useUI } from '../context/UIContext';
import { propertyApi } from '../services';

/** Agent: import properties from an Excel file. Step 1 checks the file (nothing saved), step 2 saves the valid rows. */
export function ImportModal({ onClose, onDone }) {
  const { t, lang, toast, errMsg, fmtNum } = useUI();
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const field = (f) => t['imp_f_' + f] || f;
  const why = (r) => t['imp_r_' + r] || r;

  const pick = async (f) => {
    setFile(f); setCheck(null);
    if (!f) return;
    setBusy(true);
    try { setCheck(await propertyApi.importXlsx(f, true)); }
    catch (e) { toast.error(errMsg(e)); setFile(null); if (inputRef.current) inputRef.current.value = ''; }
    finally { setBusy(false); }
  };
  const run = async () => {
    setBusy(true);
    try { const d = await propertyApi.importXlsx(file, false); toast.success(t.imp_done(fmtNum(d.imported))); onDone(); onClose(); }
    catch (e) { toast.error(errMsg(e)); setBusy(false); }
  };
  const template = async () => { try { await propertyApi.template(lang); } catch (e) { toast.error(errMsg(e)); } };

  return (
    <Modal onClose={onClose} label={t.imp_title} wide>
      <div className="m-icon"><Icon name="upload" size={28} /></div>
      <h3>{t.imp_title}</h3>
      <p className="muted" style={{ margin: '0 0 12px' }}>{t.imp_hint}</p>
      <div className="imp-actions">
        <Button variant="ghost" size="sm" type="button" onClick={template}><Icon name="download" size={16} /> {t.imp_template}</Button>
        <label className="btn btn-gold btn-sm" htmlFor="imp-file" style={{ cursor: 'pointer' }}><Icon name="upload" size={16} /> {t.imp_choose}</label>
        <input id="imp-file" ref={inputRef} className="sr-only" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => pick(e.target.files?.[0] || null)} />
      </div>
      {file && <p className="imp-file" dir="ltr">{file.name}</p>}
      {busy && !check && <p className="muted">{t.loading}…</p>}
      {check && (
        <div className="imp-result" role="status">
          <p><b>{t.imp_valid(fmtNum(check.valid))}</b>{check.errorCount > 0 && <> · <span style={{ color: 'var(--bad)' }}>{t.imp_errors(fmtNum(check.errorCount))}</span></>}</p>
          {check.errors.length > 0 && (
            <ul className="imp-errs">
              {check.errors.slice(0, 8).map((e, i) => <li key={i}>{t.imp_row} {fmtNum(e.row)}: {field(e.field)} · {why(e.reason)}</li>)}
              {check.errors.length > 8 && <li className="muted">… +{fmtNum(check.errorCount - 8)}</li>}
            </ul>
          )}
          {check.valid === 0 && <p className="muted">{t.imp_none}</p>}
        </div>
      )}
      <div className="modal-actions" style={{ marginTop: 16, display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
        <Button variant="navy" onClick={run} busy={busy && Boolean(check)} disabled={!check || check.valid === 0 || busy}>{check ? t.imp_confirm(fmtNum(check.valid)) : t.imp_confirm('')}</Button>
      </div>
    </Modal>
  );
}
