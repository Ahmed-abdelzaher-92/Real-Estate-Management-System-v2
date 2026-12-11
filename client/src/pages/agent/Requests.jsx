import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestApi } from '../../services';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, EmptyState, PageHeader, Pagination, StatusBadge, Loading, usePaged } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDate, requestDisplay, trxNo } from '../../utils/format';

export default function AgentRequests() {
  const { t, fmtEGP, toast, errMsg, lang } = useUI();
  const state = useAsync(() => requestApi.list(), []);
  const [q, setQ] = useState('');
  const [st, setSt] = useState('');
  const [confirm, setConfirm] = useState(null);
  const dq = useDebounced(q, 200).trim().toLowerCase();
  const rows = (state.data || []).filter((r) => (!st || r.state === st)
    && (!dq || `${r.client_name} ${r.property_title} ${r.property_location}`.toLowerCase().includes(dq)));
  const { page, pages, setPage, slice } = usePaged(rows, 8);
  const act = async () => {
    const { r, state: s } = confirm;
    try {
      await requestApi.decide(r.id, s);
      toast.success(s === 'accepted' ? t.sentToAdmin : t.requestDeclined);
    } catch (e) { toast.error(errMsg(e)); }
    setConfirm(null); state.reload();
  };
  const cols = [
    { key: 'c', label: t.client, render: (r) => <><b>{r.client_name}</b><span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{r.client_phone}</span></> },
    { key: 'p', label: t.property, render: (r) => <>{r.property_title}<span className="sub">{r.property_location}</span></> },
    { key: 'o', label: t.offered, render: (r) => <b>{fmtEGP(r.property_price)}</b> },
    { key: 'd', label: t.received, render: (r) => fmtDate(r.created_at, lang) },
    { key: 's', label: t.status, render: (r) => <StatusBadge status={requestDisplay(r).status} /> },
    { key: 't', label: t.transaction, render: (r) => r.transaction_id
      ? <><b>{trxNo(r.transaction_id)}</b><span className="sub"><StatusBadge status={r.transaction_status} /></span></> : <span className="muted">—</span> },
    { key: 'a', label: '', className: 'actions', render: (r) => r.state === 'pending' ? (
      <>
        <Button variant="ok" size="sm" onClick={() => setConfirm({ r, state: 'accepted' })}><Icon name="check" size={16} /> {t.accept}</Button>
        <Button variant="bad" size="sm" onClick={() => setConfirm({ r, state: 'declined' })}>{t.reject}</Button>
      </>) : <Link className="btn btn-ghost btn-sm" to={`/properties/${r.property_id}`}>{t.open}</Link> },
  ];
  return (
    <>
      <PageHeader title={t.receivedRequests} sub={t.receivedSub} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="rq-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="rq-q" placeholder={t.searchRequests} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <div className="field"><label htmlFor="rq-st" className="sr-only">{t.status}</label>
            <select id="rq-st" value={st} onChange={(e) => { setSt(e.target.value); setPage(1); }}>
              <option value="">{t.allStatuses}</option><option value="pending">{t.pending}</option><option value="accepted">{t.accepted}</option><option value="declined">{t.rejected}</option>
            </select></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={4} />} empty={(d) => d.length === 0} emptyProps={{ icon: 'inbox', title: t.noRequestsAgent, text: t.noRequestsAgentHint }}>
          {() => rows.length === 0 ? <EmptyState icon="filter" title={t.noMatches} text={t.tryOtherFilter} />
            : <><DataTable columns={cols} rows={slice} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {confirm && (
        <ConfirmDialog tone={confirm.state === 'accepted' ? 'ok' : 'bad'}
          title={confirm.state === 'accepted' ? t.acceptConfirm : t.declineConfirm}
          body={confirm.state === 'accepted' ? t.acceptExplain : `${confirm.r.client_name} — ${confirm.r.property_title}`}
          yesLabel={confirm.state === 'accepted' ? t.yesAccept : t.yesReject} onYes={act} onClose={() => setConfirm(null)} />
      )}
    </>
  );
}
