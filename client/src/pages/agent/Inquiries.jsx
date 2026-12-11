import React from 'react';
import { inquiryApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, StatusBadge, Loading } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { fmtDate } from '../../utils/format';

export default function AgentInquiries() {
  const { t, toast, errMsg, lang } = useUI();
  const state = useAsync(() => inquiryApi.list(), []);
  const setState = async (i, s) => { try { await inquiryApi.setState(i.id, s); toast.success(t.updated); state.reload(); } catch (e) { toast.error(errMsg(e)); } };
  const cols = [
    { key: 'c', label: t.client, render: (i) => <><b>{i.client_name}</b><span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{i.client_phone}</span></> },
    { key: 'p', label: t.property, render: (i) => i.property_title || '—' },
    { key: 'm', label: t.message, render: (i) => i.message },
    { key: 'd', label: t.received, render: (i) => fmtDate(i.created_at, lang) },
    { key: 's', label: t.status, render: (i) => <StatusBadge status={i.state} label={t['inq_' + i.state]} /> },
    { key: 'a', label: '', className: 'actions', render: (i) => i.state === 'open' && <Button variant="navy" size="sm" onClick={() => setState(i, 'answered')}>{t.markAnswered}</Button> },
  ];
  return (
    <>
      <PageHeader title={t.inquiries} sub={t.inquiriesSub} />
      <div className="panel">
        <AsyncBoundary state={state} skeleton={<Loading rows={3} />} empty={(d) => d.length === 0} emptyProps={{ icon: 'mail', title: t.noInquiries, text: t.noInquiriesHint }}>
          {(d) => <DataTable columns={cols} rows={d} />}
        </AsyncBoundary>
      </div>
    </>
  );
}
