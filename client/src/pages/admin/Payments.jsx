import React, { useState } from 'react';
import { paymentApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, Pagination, StatusBadge, Loading, usePaged } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { ConfirmDialog } from '../../components/ui/Modal';
import { Link } from 'react-router-dom';
import { fmtDate } from '../../utils/format';

export default function AdminPayments() {
  const { t, fmtEGP, toast, errMsg, lang } = useUI();
  const state = useAsync(() => paymentApi.installments(), []);
  const [confirm, setConfirm] = useState(null);
  const { page, pages, setPage, slice } = usePaged(state.data || [], 10);
  const pay = async () => {
    try { const d = await paymentApi.pay(confirm.id, confirm.amount); toast.success(`${t.paymentRecorded} ${d.receipt_no}`); state.reload(); }
    catch (e) { toast.error(errMsg(e)); }
    setConfirm(null);
  };
  const label = (s) => ({ due: t.paymentsDue, paid: t.paymentsPaid, overdue: t.paymentsOverdue }[s]);
  const cols = [
    { key: 'c', label: t.client, render: (i) => <b>{i.client_name}</b> },
    { key: 'p', label: t.property, render: (i) => i.property_title },
    { key: 'd', label: t.dueDate, render: (i) => fmtDate(i.due_date, lang) },
    { key: 'a', label: t.amount, render: (i) => <b>{fmtEGP(i.amount)}</b> },
    { key: 's', label: t.status, render: (i) => <StatusBadge status={i.status} label={label(i.status)} /> },
    { key: 'r', label: '', className: 'actions', render: (i) => (i.status !== 'paid' ? <Button variant="ok" size="sm" onClick={() => setConfirm(i)}>{t.recordPayment}</Button> : i.payment_id && <Link className="btn btn-ghost btn-sm" to={`/admin/receipts/${i.payment_id}`}>{t.viewReceipt}</Link>) },
  ];
  return (
    <>
      <PageHeader title={t.payments} sub={t.adminPaymentsSub} />
      <div className="panel">
        <AsyncBoundary state={state} skeleton={<Loading rows={4} />} empty={(d) => d.length === 0} emptyProps={{ icon: 'wallet', title: t.noPayments, text: t.noPaymentsHint }}>
          {() => <><DataTable columns={cols} rows={slice} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {confirm && <ConfirmDialog tone="ok" title={t.recordPaymentQ} body={`${confirm.client_name} — ${fmtEGP(confirm.amount)}`} yesLabel={t.recordPayment} onYes={pay} onClose={() => setConfirm(null)} />}
    </>
  );
}
