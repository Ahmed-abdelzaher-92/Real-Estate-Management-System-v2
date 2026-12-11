import React from 'react';
import { paymentApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, StatusBadge } from '../../components/ui/Display';
import { Link } from 'react-router-dom';
import { fmtDate } from '../../utils/format';

export default function MyInstallments() {
  const { t, fmtEGP, lang } = useUI();
  const state = useAsync(() => paymentApi.installments(), []);
  const label = (s) => ({ due: t.paymentsDue, paid: t.paymentsPaid, overdue: t.paymentsOverdue }[s]);
  const cols = [
    { key: 'p', label: t.property, render: (i) => <b>{i.property_title}</b> },
    { key: 'd', label: t.dueDate, render: (i) => fmtDate(i.due_date, lang) },
    { key: 'a', label: t.amount, render: (i) => <b>{fmtEGP(i.amount)}</b> },
    { key: 's', label: t.status, render: (i) => <StatusBadge status={i.status} label={label(i.status)} /> },
    { key: 'r', label: '', className: 'actions', render: (i) => i.payment_id && <Link className="btn btn-ghost btn-sm" to={`/receipts/${i.payment_id}`}>{t.viewReceipt}</Link> },
  ];
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <PageHeader title={t.payments} sub={t.paymentsSub} />
      <div className="panel">
        <AsyncBoundary state={state} empty={(d) => d.length === 0} emptyProps={{ icon: 'wallet', title: t.noPayments, text: t.noPaymentsHint }}>
          {(d) => <DataTable columns={cols} rows={d} />}
        </AsyncBoundary>
      </div>
    </section>
  );
}
