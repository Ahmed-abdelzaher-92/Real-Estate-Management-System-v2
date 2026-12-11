import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ImportModal } from '../../components/ImportModal';
import { propertyApi } from '../../services';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, EmptyState, PageHeader, Pagination, Loading } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';

export default function ManageProperties() {
  const { t, fmtEGP, toast, errMsg } = useUI();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [del, setDel] = useState(null);
  const [imp, setImp] = useState(false);
  const dq = useDebounced(q);
  const state = useAsync(() => propertyApi.list({ agentId: user.id, status, location: dq, page, pageSize: 8 }), [status, dq, page]);
  const pages = state.data ? Math.max(1, Math.ceil(state.data.total / 8)) : 1;
  const setSt = async (p, s) => {
    try { await propertyApi.setStatus(p.id, s); toast.success(t.updated); state.reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async () => {
    try { await propertyApi.remove(del.id); toast.success(t.propertyDeleted); setDel(null); state.reload(); }
    catch (e) { toast.error(errMsg(e)); setDel(null); }
  };
  const cols = [
    { key: 'p', label: t.property, render: (p) => (
      <>
        <Link to={`/properties/${p.id}`} style={{ fontWeight: 700 }}>{p.title}</Link>
        <span className="sub">{p.location}</span>
        {p.review_status === 'pending' && <span className="pill pending" style={{ marginTop: 4, alignSelf: 'flex-start' }}><span className="dot" />{t.pendingReview}</span>}
        {p.review_status === 'rejected' && <span className="pill rejected" style={{ marginTop: 4, alignSelf: 'flex-start' }}><span className="dot" />{t.rejectedReview}{p.review_note ? ` — ${p.review_note}` : ''}</span>}
      </>) },
    { key: 'price', label: t.price, render: (p) => <b>{fmtEGP(p.price)}</b> },
    { key: 'type', label: t.type, render: (p) => t['t_' + p.type] || p.type },
    { key: 'st', label: t.status, render: (p) => (
      <select aria-label={t.status} value={p.status} onChange={(e) => setSt(p, e.target.value)} style={{ minHeight: 44, border: '1.5px solid var(--line)', borderRadius: 10, padding: '0 10px', background: '#fff' }}>
        {['available', 'reserved', 'rented', 'sold'].map((s) => <option key={s} value={s}>{t[s]}</option>)}
      </select>) },
    { key: 'a', label: '', className: 'actions', render: (p) => (
      <>
        <Link className="btn btn-ghost btn-sm" to={`/agent/edit/${p.id}`}><Icon name="edit" size={16} /> {t.edit}</Link>
        <button className="btn btn-bad btn-sm btn-icon" onClick={() => setDel(p)} aria-label={`${t.delete} ${p.title}`}><Icon name="trash" size={16} /></button>
      </>) },
  ];
  return (
    <>
      <PageHeader title={t.manageProperties} sub={t.manageSub} actions={<><Button variant="ghost" onClick={() => setImp(true)}><Icon name="upload" size={18} /> {t.imp_btn}</Button><Link to="/agent/new" className="btn btn-gold"><span aria-hidden="true">+</span> {t.registerProperty}</Link></>} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="mp-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="mp-q" placeholder={t.searchProperties} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <div className="field"><label htmlFor="mp-st" className="sr-only">{t.status}</label>
            <select id="mp-st" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="all">{t.allStatuses}</option>{['available', 'reserved', 'rented', 'sold'].map((s) => <option key={s} value={s}>{t[s]}</option>)}
            </select></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={4} />} empty={(d) => d.items.length === 0}
          emptyProps={{ icon: 'building', title: t.noProperties, text: t.noPropertiesHint, action: <Link to="/agent/new" className="btn btn-gold btn-sm">{t.registerProperty}</Link> }}>
          {(d) => <><DataTable columns={cols} rows={d.items} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {imp && <ImportModal onClose={() => setImp(false)} onDone={state.reload} />}
      {del && <ConfirmDialog tone="bad" title={t.deleteQ} body={`${del.title} — ${t.deleteExplain}`} yesLabel={t.yesDelete} onYes={remove} onClose={() => setDel(null)} />}
    </>
  );
}
