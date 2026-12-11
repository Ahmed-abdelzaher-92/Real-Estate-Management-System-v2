import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestApi, feedbackApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, EmptyState, PageHeader, Pagination, StatusBadge, Tabs, usePaged } from '../../components/ui/Display';
import { Button, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { Icon } from '../../components/ui/Icon';
import { fmtDate, requestDisplay } from '../../utils/format';

export default function MyRequests() {
  const { t, fmtEGP, lang } = useUI();
  const state = useAsync(() => requestApi.list(), []);
  const fb = useAsync(() => feedbackApi.mine(), []);
  const rated = new Set((fb.data?.items || []).map((i) => i.transaction_id));
  const [rate, setRate] = useState(null);
  const [tab, setTab] = useState('all');
  const rows = (state.data || []).map((r) => ({ ...r, disp: requestDisplay(r) })).filter((r) => tab === 'all' || r.disp.status === tab);
  const { page, pages, setPage, slice } = usePaged(rows, 8);
  const cols = [
    { key: 'property', label: t.property, render: (r) => <><Link to={`/properties/${r.property_id}`} style={{ fontWeight: 700 }}>{r.property_title}</Link><span className="sub">{r.property_location}</span></> },
    { key: 'price', label: t.price, render: (r) => <b>{fmtEGP(r.property_price)}</b> },
    { key: 'status', label: t.status, render: (r) => <StatusBadge status={r.disp.status} /> },
    { key: 'stage', label: t.progress, render: (r) => <span className="muted">{t[r.disp.stage]}{r.transaction_note && r.disp.status === 'rejected' ? ` — ${r.transaction_note}` : ''}</span> },
    { key: 'date', label: t.received, render: (r) => fmtDate(r.created_at, lang) },
    {
      key: 'a', label: '', className: 'actions', render: (r) => (
        r.transaction_id && r.transaction_status === 'approved' ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link className="btn btn-ghost btn-sm" to={`/contract/${r.transaction_id}`}>{t.viewContract}</Link>
            {rated.has(r.transaction_id)
              ? <span className="pill approved"><span className="dot" />{t.rated}</span>
              : <Button variant="gold" size="sm" onClick={() => setRate(r)}>{t.ratePurchase}</Button>}
          </div>
        ) : <span className="muted">—</span>
      ),
    },
  ];
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <PageHeader title={t.myRequests} sub={t.myRequestsSub} />
      <div className="panel">
        <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[['all', t.all], ['pending', t.pending], ['accepted', t.accepted], ['rejected', t.rejected]]} />
        <AsyncBoundary state={state} skeleton={<div style={{ padding: 16 }}><div className="skeleton" style={{ height: 200 }} /></div>}
          empty={(d) => d.length === 0} emptyProps={{ icon: 'inbox', title: t.noRequests, text: t.noRequestsHint, action: <Link className="btn btn-gold btn-sm" to="/search">{t.browseAll}</Link> }}>
          {() => rows.length === 0 ? <EmptyState icon="filter" title={t.noMatches} text={t.tryOtherFilter} /> : (
            <><DataTable columns={cols} rows={slice} /><Pagination page={page} pages={pages} onChange={setPage} /></>
          )}
        </AsyncBoundary>
      </div>
      {rate && <RateModal row={rate} onClose={() => setRate(null)} onSaved={() => { setRate(null); fb.reload(); }} />}
    </section>
  );
}

/** Client feedback on a completed purchase (System Vision: "can give feedback"). */
function RateModal({ row, onClose, onSaved }) {
  const { t, toast, errMsg } = useUI();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await feedbackApi.create({ transactionId: row.transaction_id, rating, comment });
      toast.success(t.feedbackSent);
      onSaved();
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Modal onClose={onClose} label={t.feedbackTitle}>
      <div className="modal-head"><h3>{t.feedbackTitle}</h3><button className="chat-x" onClick={onClose} aria-label={t.close}><Icon name="close" size={18} /></button></div>
      <p className="muted">{row.property_title}</p>
      <div className="stars" role="radiogroup" aria-label={t.rating}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={String(n)} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>
        ))}
      </div>
      <Textarea id="fb-c" label={t.feedbackComment} rows="3" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="row"><Button variant="ghost" onClick={onClose}>{t.cancel}</Button><Button variant="gold" onClick={send} busy={busy}>{t.sendFeedback}</Button></div>
    </Modal>
  );
}
