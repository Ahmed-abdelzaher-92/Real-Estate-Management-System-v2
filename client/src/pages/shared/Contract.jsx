import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { contractApi } from '../../services';
import { useAsync, useBusy } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, ErrorState, Loading, PageHeader, StatusBadge } from '../../components/ui/Display';
import { Button, Textarea } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { fmtDate } from '../../utils/format';

/**
 * Contract information prepared from the purchase data (System Vision, section 1).
 * Official registration is done by the authorities - this is the information sheet the office prepares.
 */
export default function Contract() {
  const { transactionId } = useParams();
  const { t, toast, errMsg, fmtEGP, lang } = useUI();
  const { user } = useAuth();
  const state = useAsync(() => contractApi.byTransaction(transactionId), [transactionId]);
  const [editing, setEditing] = useState(false);
  const [terms, setTerms] = useState('');
  const [date, setDate] = useState('');
  const d = state.data;
  const back = user.role === 'admin' ? '/admin/transactions' : user.role === 'agent' ? '/agent/requests' : '/requests';

  const startEdit = () => {
    setTerms(d.contract?.terms || '');
    setDate(String(d.contract?.contract_date || '').slice(0, 10));
    setEditing(true);
  };
  const [save, busy] = useBusy(async () => {
    try {
      await contractApi.update(d.contract.id, { terms, contract_date: date });
      toast.success(t.contractSaved);
      setEditing(false);
      state.reload();
    } catch (e) { toast.error(errMsg(e)); }
  });

  if (state.loading && !d) return <Loading height={320} />;
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;

  const trx = d.transaction;
  const c = d.contract;
  const paid = d.schedule.filter((s) => s.status === 'paid').reduce((a, b) => a + b.amount, 0);
  const total = d.schedule.reduce((a, b) => a + b.amount, 0);

  return (
    <section className="section" style={{ marginTop: 24 }}>
      <PageHeader title={t.contractTitle} sub={t.officialNote}
        crumbs={<Link to={back}>{t.goBack}</Link>}
        actions={<>
          {user.role === 'admin' && c && !editing && <Button variant="navy" onClick={startEdit}>{t.prepareContract}</Button>}
          <Button variant="gold" onClick={() => window.print()}><Icon name="receipt" size={18} /> {t.print}</Button>
        </>} />

      <article className="panel panel-pad contract-doc">
        <header className="contract-head">
          <div>
            <img src="/logo.svg" alt="" width="44" height="44" />
            <div><b>REMS</b><small>{t.tagline}</small></div>
          </div>
          <div className="contract-id">
            <span>{t.contractNo}</span><b dir="ltr">{c?.contract_no || '—'}</b>
            <span>{t.contractDate}</span><b>{fmtDate(c?.contract_date || trx.decided_at, lang)}</b>
            <StatusBadge status={trx.status === 'approved' ? 'approved' : 'pending'} label={trx.status === 'approved' ? t.approved : t.pending} />
          </div>
        </header>

        <div className="contract-parties">
          <div>
            <h4>{t.buyer}</h4>
            <p><b>{trx.client_name}</b></p>
            <p>{t.nationalId}: <span dir="ltr">{trx.national_id || '—'}</span></p>
            <p>{t.phone}: <span dir="ltr">{trx.client_phone}</span></p>
            <p>{t.address}: {trx.client_address || '—'}</p>
          </div>
          <div>
            <h4>{t.seller}</h4>
            <p><b>{trx.agent_name}</b></p>
            <p>{t.phone}: <span dir="ltr">{trx.agent_phone}</span></p>
            <p>{t.property}: {trx.property_title}</p>
            <p>{t.location}: {trx.property_location}</p>
          </div>
        </div>

        <h4 className="contract-h">{t.propertyDetails}</h4>
        <table className="contract-table">
          <tbody>
            <tr><th>{t.title}</th><td>{trx.property_title}</td><th>{t.type}</th><td>{t['t_' + trx.property_type] || trx.property_type}</td></tr>
            <tr><th>{t.location}</th><td>{trx.property_location}</td><th>{t.areaLabel}</th><td>{trx.area_m2 ? `${trx.area_m2} ${t.area}` : '—'}</td></tr>
            <tr><th>{t.beds}</th><td>{trx.bedrooms ?? '—'}</td><th>{t.baths}</th><td>{trx.bathrooms ?? '—'}</td></tr>
            <tr><th>{t.totalPrice}</th><td colSpan="3"><b>{fmtEGP(trx.amount)}</b></td></tr>
          </tbody>
        </table>

        <h4 className="contract-h">{t.paymentPlan}</h4>
        {d.schedule.length === 0 ? <p className="muted">{t.noHistory}</p> : (
          <table className="contract-table plan">
            <thead><tr><th>#</th><th>{t.dueDate}</th><th>{t.amount}</th><th>{t.status}</th></tr></thead>
            <tbody>
              {d.schedule.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td>
                  <td>{fmtDate(s.due_date, lang)}</td>
                  <td>{fmtEGP(s.amount)}</td>
                  <td>{s.status === 'paid' ? t.paymentsPaid : t.paymentsDue}</td>
                </tr>
              ))}
              <tr className="sum"><td colSpan="2">{t.total}</td><td>{fmtEGP(total)}</td><td>{t.paidSoFar}: {fmtEGP(paid)}</td></tr>
            </tbody>
          </table>
        )}

        <h4 className="contract-h">{t.terms}</h4>
        {editing ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <Textarea id="ct-terms" label={t.terms} rows="6" maxLength={4000} value={terms} onChange={(e) => setTerms(e.target.value)} />
            <div className="field" style={{ maxWidth: 240 }}>
              <label htmlFor="ct-date">{t.contractDate}</label>
              <input id="ct-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="row"><Button variant="ghost" onClick={() => setEditing(false)}>{t.cancel}</Button><Button variant="gold" onClick={save} busy={busy}>{t.saveTerms}</Button></div>
          </div>
        ) : (
          <p className="contract-terms">{c?.terms || t.noHistory}</p>
        )}

        <div className="contract-sign">
          <div><span>{t.buyerSign}</span><i /></div>
          <div><span>{t.sellerSign}</span><i /></div>
        </div>
        <p className="contract-foot">{t.officialNote}</p>
      </article>
    </section>
  );
}
