import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { transactionApi } from '../../services';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, EmptyState, PageHeader, Pagination, StatusBadge, Loading, usePaged } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDate, trxNo } from '../../utils/format';

export default function AdminTransactions() {
  const { t, fmtEGP, toast, errMsg, lang } = useUI();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState(null);
  const state = useAsync(() => transactionApi.list({ status }), [status]);
  const dq = useDebounced(q, 200).trim().toLowerCase();
  const rows = (state.data || []).filter((x) => !dq || `${trxNo(x.id)} ${x.client_name} ${x.property_title} ${x.agent_name}`.toLowerCase().includes(dq));
  const { page, pages, setPage, slice } = usePaged(rows, 8);
  const decide = async (note) => {
    try {
      await transactionApi.decide(confirm.x.id, confirm.d, note || undefined);
      toast.success(confirm.d === 'approved' ? t.trxApproved : t.trxRejected);
    } catch (e) { toast.error(errMsg(e)); }
    setConfirm(null); state.reload();
  };
  const cols = [
    { key: 'i', label: 'ID', render: (x) => <b>{trxNo(x.id)}</b> },
    { key: 'c', label: t.client, render: (x) => <><b>{x.client_name}</b><span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{x.client_phone}</span></> },
    { key: 'p', label: t.property, render: (x) => <>{x.property_title}<span className="sub">{x.agent_name}</span></> },
    { key: 'a', label: t.agreedPrice, render: (x) => <b>{fmtEGP(x.amount)}</b> },
    { key: 'd', label: t.received, render: (x) => fmtDate(x.created_at, lang) },
    { key: 's', label: t.status, render: (x) => <StatusBadge status={x.status} /> },
    { key: 'r', label: '', className: 'actions', render: (x) => (
      <>
        {x.status === 'pending' && <>
          <Button variant="ok" size="sm" className="btn-icon" aria-label={`${t.approve} ${trxNo(x.id)}`} onClick={() => setConfirm({ x, d: 'approved' })}><Icon name="check" size={18} /></Button>
          <Button variant="bad" size="sm" className="btn-icon" aria-label={`${t.reject} ${trxNo(x.id)}`} onClick={() => setConfirm({ x, d: 'rejected' })}><Icon name="close" size={18} /></Button>
        </>}
        <Link className="btn btn-navy btn-sm" to={`/admin/transactions/${x.id}`}>{t.details}</Link>
      </>) },
  ];
  return (
    <>
      <PageHeader title={t.trxTitle} sub={t.trxSub} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="tx-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="tx-q" placeholder={t.searchTrx} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <div className="field"><label htmlFor="tx-st" className="sr-only">{t.status}</label>
            <select id="tx-st" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">{t.allStatuses}</option><option value="pending">{t.pending}</option><option value="approved">{t.approved}</option><option value="rejected">{t.rejected}</option>
            </select></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={4} />} empty={(d) => d.length === 0} emptyProps={{ icon: 'receipt', title: t.noTrx, text: t.noTrxHint }}>
          {() => rows.length === 0 ? <EmptyState icon="filter" title={t.noMatches} text={t.tryOtherFilter} />
            : <><DataTable columns={cols} rows={slice} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {confirm && (
        <ConfirmDialog tone={confirm.d === 'approved' ? 'ok' : 'bad'} withNote noteLabel={confirm.d === 'rejected' ? t.rejectReason : t.noteOptional}
          title={confirm.d === 'approved' ? `${t.approveQ} ${trxNo(confirm.x.id)}?` : `${t.reject} ${trxNo(confirm.x.id)}?`}
          body={confirm.d === 'approved' ? t.approveExplain : t.rejectExplain}
          yesLabel={confirm.d === 'approved' ? t.yesApprove : t.yesReject} onYes={decide} onClose={() => setConfirm(null)} />
      )}
    </>
  );
}
