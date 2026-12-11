import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { receiptApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { fmtDate } from '../../utils/format';

export default function Receipt() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, lang, fmtEGP, fmtNum } = useUI();
  const state = useAsync(() => receiptApi.get(id), [id]);
  return (
    <section className="section receipt-wrap" style={{ marginTop: 24 }}>
      <AsyncBoundary state={state}>
        {(r) => (
          <>
            <div className="row no-print" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <Button variant="ghost" size="sm" onClick={() => nav(-1)}>{t.backBtn}</Button>
              <Button variant="gold" onClick={() => window.print()}><Icon name="printer" size={18} /> {t.printReceipt}</Button>
            </div>
            <article className="receipt" aria-label={t.receiptTitle}>
              <header>
                <span className="rb"><img src="/logo.svg" alt="" width="36" height="36" /><b>REMS</b></span>
                <div><h2>{t.receiptTitle}</h2><span dir="ltr" className="rno">{r.receipt_no}</span></div>
              </header>
              <dl className="kv">
                <dt>{t.paidOn}</dt><dd>{fmtDate(r.paid_at, lang)}</dd>
                <dt>{t.client}</dt><dd>{r.client_name}{r.client_phone ? ` — ${r.client_phone}` : ''}</dd>
                {r.client_national_id && <><dt>{t.nationalId}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{r.client_national_id}</dd></>}
                <dt>{t.property}</dt><dd>{r.property_title} — {r.property_location}</dd>
                <dt>{t.agentLabel2}</dt><dd>{r.agent_name}</dd>
                <dt>{t.installmentNo}</dt><dd>{fmtNum(r.installment_no)} {t.ofCount} {fmtNum(r.installment_count)} ({fmtDate(r.due_date, lang)})</dd>
              </dl>
              <div className="rtotal"><span>{t.amount}</span><b>{fmtEGP(r.amount)}</b></div>
              <dl className="kv">
                <dt>{t.totalPrice}</dt><dd>{fmtEGP(r.total_price)}</dd>
                <dt>{t.paidSoFar}</dt><dd>{fmtEGP(r.paid_so_far)}</dd>
                <dt>{t.remaining}</dt><dd><b>{fmtEGP(r.remaining)}</b></dd>
              </dl>
              <p className="muted rnote">{t.receiptNote}</p>
            </article>
          </>
        )}
      </AsyncBoundary>
    </section>
  );
}
