import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { transactionApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, PageHeader, StatusBadge, Loading } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDateTime, trxNo } from '../../utils/format';

export default function TransactionDetail() {
  const { id } = useParams();
  const { t, fmtEGP, toast, errMsg, lang } = useUI();
  const state = useAsync(() => transactionApi.get(id), [id]);
  const [confirm, setConfirm] = useState(null);
  const decide = async (note) => {
    try { await transactionApi.decide(id, confirm, note || undefined); toast.success(confirm === 'approved' ? t.trxApproved : t.trxRejected); state.reload(); }
    catch (e) { toast.error(errMsg(e)); }
    setConfirm(null);
  };
  const no = trxNo(id);
  return (
    <>
      <PageHeader crumbs={<><Link to="/admin/transactions">{t.trxTitle}</Link> / {no}</>} title={`${t.trxDetail} ${no}`} />
      <AsyncBoundary state={state} skeleton={<Loading height={300} />}>
        {(x) => (
          <>
            <div className="detail-grid">
              <div className="panel panel-pad">
                <h3 className="title">{t.purchaseDetails}</h3>
                <dl className="kv">
                  <dt>{t.client}</dt><dd>{x.client_name} — <span dir="ltr">{x.client_phone}</span></dd>
                  <dt>{t.email}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{x.client_email}</dd>
                  <dt>{t.nationalId}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{x.client_national_id || '—'}</dd>
                  <dt>{t.property}</dt><dd>{x.property_title}, {x.property_location}</dd>
                  <dt>{t.askingPrice}</dt><dd>{fmtEGP(x.property_price)}</dd>
                  <dt>{t.agreedPrice}</dt><dd>{fmtEGP(x.amount)}</dd>
                  <dt>{t.agent}</dt><dd>{x.agent_name}</dd>
                  <dt>{t.created}</dt><dd>{fmtDateTime(x.created_at, lang)}</dd>
                  <dt>{t.status}</dt><dd><StatusBadge status={x.status} /></dd>
                  {x.request_note && <><dt>{t.clientNote}</dt><dd>{x.request_note}</dd></>}
                </dl>
              </div>
              <div className="panel panel-pad">
                <h3 className="title">{t.decision}</h3>
                <p className="muted">{t.decisionExplain}</p>
                {x.status === 'pending' ? (
                  <div style={{ display: 'grid', gap: 12 }}>
                    <Button variant="ok" onClick={() => setConfirm('approved')}>{t.approveTrx}</Button>
                    <Button variant="bad" onClick={() => setConfirm('rejected')}>{t.reject}</Button>
                  </div>
                ) : (
                  <div className={`alert ${x.status === 'approved' ? 'ok' : 'err'}`} style={{ flexDirection: 'column', gap: 4 }}>
                    <span>{x.status === 'approved' ? t.trxApproved : t.trxRejected}</span>
                    {x.decision_note && <span style={{ fontWeight: 400 }}>{x.decision_note}</span>}
                    {x.decided_at && <span style={{ fontWeight: 400, fontSize: '.85rem' }}>{fmtDateTime(x.decided_at, lang)}</span>}
                  </div>
                )}
              </div>
            </div>
            {confirm && (
              <ConfirmDialog tone={confirm === 'approved' ? 'ok' : 'bad'} withNote noteLabel={confirm === 'rejected' ? t.rejectReason : t.noteOptional}
                title={confirm === 'approved' ? `${t.approveQ} ${no}?` : `${t.reject} ${no}?`}
                body={confirm === 'approved' ? t.approveExplain : t.rejectExplain}
                yesLabel={confirm === 'approved' ? t.yesApprove : t.yesReject} onYes={decide} onClose={() => setConfirm(null)} />
            )}
          </>
        )}
      </AsyncBoundary>
    </>
  );
}
