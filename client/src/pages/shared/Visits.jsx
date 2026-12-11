import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { visitApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, Pagination, StatusBadge, Tabs, usePaged } from '../../components/ui/Display';
import { Button, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { fmtVisit } from '../../utils/format';

function DecideModal({ v, decision, onClose, onDone }) {
  const { t, toast, errMsg } = useUI();
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await visitApi.decide(v.id, decision, note.trim() || undefined); toast.success(t.visitDecided); onDone(); } catch (err) { toast.error(errMsg(err)); setBusy(false); }
  };
  return (
    <Modal onClose={onClose} label={decision === 'approved' ? t.visitApproveQ : t.visitRejectQ}>
      <h3>{decision === 'approved' ? t.visitApproveQ : t.visitRejectQ}</h3>
      <p><b>{v.property_title}</b> — {fmtVisit(v.visit_at, 'en')}<br />{v.client_name}</p>
      <form onSubmit={go}>
        <Textarea id="v-note" label={t.adminNote} rows="3" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}>
          <Button variant="ghost" type="button" onClick={onClose}>{t.cancel}</Button>
          <Button variant={decision === 'approved' ? 'ok' : 'danger'} type="submit" busy={busy}>{decision === 'approved' ? t.approve : t.reject}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** One page for the three roles: client (book/cancel), agent (mark attended), admin (approve/reject). */
export default function Visits({ role }) {
  const { t, lang, toast, errMsg } = useUI();
  const state = useAsync(() => visitApi.list(), []);
  const [tab, setTab] = useState('all');
  const [dec, setDec] = useState(null);
  const rows = (state.data || []).filter((v) => tab === 'all' || v.state === tab);
  const { page, pages, setPage, slice } = usePaged(rows, 8);
  const act = async (fn, msg) => { try { await fn(); toast.success(msg); state.reload(); } catch (e) { toast.error(errMsg(e)); } };
  const cols = [
    { key: 'p', label: t.property, render: (v) => <><Link to={`/properties/${v.property_id}`} style={{ fontWeight: 700 }}>{v.property_title}</Link><span className="sub">{v.property_location}</span></> },
    ...(role !== 'client' ? [{ key: 'c', label: t.client, render: (v) => <><b>{v.client_name}</b>{v.client_phone && <span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{v.client_phone}</span>}</> }] : []),
    { key: 'w', label: t.visitWhen, render: (v) => <b>{fmtVisit(v.visit_at, lang)}</b> },
    { key: 's', label: t.status, render: (v) => <><StatusBadge status={v.state} />{v.decision_note && <span className="sub">{v.decision_note}</span>}</> },
    { key: 'a', label: '', className: 'actions', render: (v) => (
      <span className="row" style={{ justifyContent: 'flex-end' }}>
        {role === 'admin' && v.state === 'pending' && <><Button variant="ok" size="sm" onClick={() => setDec({ v, decision: 'approved' })}>{t.approve}</Button><Button variant="danger" size="sm" onClick={() => setDec({ v, decision: 'rejected' })}>{t.reject}</Button></>}
        {role === 'agent' && v.state === 'approved' && <Button variant="ok" size="sm" onClick={() => act(() => visitApi.attended(v.id), t.visitAttended)}>{t.markAttended}</Button>}
        {role === 'client' && ['pending', 'approved'].includes(v.state) && <Button variant="ghost" size="sm" onClick={() => act(() => visitApi.cancel(v.id), t.visitCancelled)}>{t.cancelVisit}</Button>}
      </span>) },
  ];
  const sub = role === 'admin' ? t.visitAdminSub : role === 'agent' ? t.visitAgentSub : t.visitsSub;
  const body = (
    <>
      <PageHeader title={role === 'client' ? t.myVisits : t.visits} sub={sub} />
      <div className="panel">
        <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[['all', t.all], ['pending', t.pending], ['approved', t.approved], ['attended', t.attended], ['rejected', t.rejected], ['cancelled', t.cancelled]]} />
        <AsyncBoundary state={state} empty={(d) => d.length === 0}
          emptyProps={{ icon: 'clock', title: t.noVisits, text: role === 'client' ? t.noVisitsHint : '', action: role === 'client' ? <Link className="btn btn-gold btn-sm" to="/search">{t.browseAll}</Link> : null }}>
          {() => <><DataTable columns={cols} rows={slice} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {dec && <DecideModal v={dec.v} decision={dec.decision} onClose={() => setDec(null)} onDone={() => { setDec(null); state.reload(); }} />}
    </>
  );
  return role === 'client' ? <section className="section" style={{ marginTop: 24 }}>{body}</section> : body;
}
