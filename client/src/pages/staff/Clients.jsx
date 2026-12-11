import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { clientApi } from '../../services';
import { useAsync, useBusy, useDebounced } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, Loading, PageHeader, Pagination, StatusBadge } from '../../components/ui/Display';
import { Button, Input, Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { Modal } from '../../components/ui/Modal';
import { fmtDate } from '../../utils/format';
import { validate, v } from '../../utils/validators';

/**
 * Client records for the office staff (System Vision: "add and update client data",
 * "search the client history and previous payments", "warn about duplicate records").
 */
export default function Clients() {
  const { t, fmtEGP, lang } = useUI();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [recordId, setRecordId] = useState(null);
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useState(false);
  const dq = useDebounced(q);
  const state = useAsync(() => clientApi.list({ q: dq, page, pageSize: 10 }), [dq, page]);
  const pages = state.data ? Math.max(1, Math.ceil(state.data.total / 10)) : 1;

  const cols = [
    { key: 'n', label: t.fullName, render: (c) => <><b>{c.full_name}</b><span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{c.email}</span></> },
    { key: 'p', label: t.phone, render: (c) => <span dir="ltr">{c.phone}</span> },
    { key: 'r', label: t.requestsN, render: (c) => c.requests_count },
    { key: 'b', label: t.purchasesN, render: (c) => c.purchases_count },
    { key: 'paid', label: t.paidTotal, render: (c) => <b>{fmtEGP(c.paid_total)}</b> },
    { key: 'due', label: t.dueTotal, render: (c) => <span className={c.due_total > 0 ? 'muted' : ''}>{fmtEGP(c.due_total)}</span> },
    { key: 'd', label: t.clientSince, render: (c) => fmtDate(c.created_at, lang) },
    {
      key: 'a', label: '', className: 'actions', render: (c) => (
        <div style={{ display: 'flex', gap: 6 }}>
          <Button variant="ghost" size="sm" onClick={() => setRecordId(c.id)}>{t.viewRecord}</Button>
          <Button variant="navy" size="sm" onClick={() => setEdit(c)}>{t.edit}</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title={t.clients} sub={t.clientsSub}
        actions={me.role === 'admin' && <Button variant="gold" onClick={() => setCreate(true)}><Icon name="plus" size={18} /> {t.newClient}</Button>} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="c-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="c-q" placeholder={t.searchClients} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={5} />} empty={(d) => d.items.length === 0}
          emptyProps={{ icon: 'users', title: q ? t.noMatches : t.noClients, text: q ? t.tryOtherFilter : t.clientsSub }}>
          {(d) => <><DataTable columns={cols} rows={d.items} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {recordId && <RecordModal id={recordId} onClose={() => setRecordId(null)} onEdit={(c) => { setRecordId(null); setEdit(c); }} />}
      {edit && <EditModal client={edit} onClose={() => setEdit(null)} onSaved={() => state.reload()} />}
      {create && <CreateModal onClose={() => setCreate(false)} onSaved={() => { setCreate(false); state.reload(); }} />}
    </>
  );
}

/* ------------------------------ record modal ------------------------------ */

function RecordModal({ id, onClose, onEdit }) {
  const { t, fmtEGP, lang } = useUI();
  const state = useAsync(() => clientApi.get(id), [id]);
  const d = state.data;
  return (
    <Modal onClose={onClose} label={t.clientRecord} wide>
      <div className="modal-head">
        <h3>{d ? d.client.full_name : t.clientRecord}</h3>
        <button className="chat-x" onClick={onClose} aria-label={t.close}><Icon name="close" size={18} /></button>
      </div>
      <AsyncBoundary state={state} skeleton={<Loading rows={4} />}>
        {() => (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="kv">
              <div><span>{t.phone}</span><b dir="ltr">{d.client.phone}</b></div>
              <div><span>{t.nationalId}</span><b dir="ltr">{d.client.national_id || '—'}</b></div>
              <div><span>{t.email}</span><b dir="ltr">{d.client.email}</b></div>
              <div><span>{t.address}</span><b>{d.client.address || '—'}</b></div>
              <div><span>{t.paidTotal}</span><b>{fmtEGP(d.client.paid_total)}</b></div>
              <div><span>{t.dueTotal}</span><b>{fmtEGP(d.client.due_total)}</b></div>
            </div>

            <section>
              <h4 className="title">{t.requestsN}</h4>
              {d.requests.length === 0 ? <p className="muted">{t.noHistory}</p> : (
                <ul className="mini-list">
                  {d.requests.map((r) => (
                    <li key={r.id}>
                      <span><b>{r.property_title}</b><small>{fmtDate(r.created_at, lang)} · {fmtEGP(r.property_price)}</small></span>
                      <span className="row-end">
                        <StatusBadge status={r.transaction_status === 'approved' ? 'approved' : r.state === 'declined' ? 'rejected' : 'pending'} />
                        {r.transaction_id && <Link className="btn btn-ghost btn-sm" to={`/contract/${r.transaction_id}`}>{t.viewContract}</Link>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="title">{t.installmentsHistory}</h4>
              {d.installments.length === 0 ? <p className="muted">{t.noHistory}</p> : (
                <ul className="mini-list">
                  {d.installments.map((i) => (
                    <li key={i.id}>
                      <span><b>{fmtEGP(i.amount)}</b><small>{i.property_title} · {fmtDate(i.due_date, lang)}</small></span>
                      <StatusBadge status={i.status === 'paid' ? 'approved' : 'pending'} label={i.status === 'paid' ? t.paymentsPaid : t.paymentsDue} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h4 className="title">{t.paymentsHistory}</h4>
              {d.payments.length === 0 ? <p className="muted">{t.noHistory}</p> : (
                <ul className="mini-list">
                  {d.payments.map((p) => (
                    <li key={p.id}>
                      <span><b>{fmtEGP(p.amount)}</b><small>{p.property_title} · {fmtDate(p.paid_at, lang)}</small></span>
                      <Link className="btn btn-ghost btn-sm" to={`/receipts/${p.id}`} dir="ltr">{p.receipt_no}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {d.feedback.length > 0 && (
              <section>
                <h4 className="title">{t.feedbackHistory}</h4>
                <ul className="mini-list">
                  {d.feedback.map((f) => <li key={f.id}><span><b>{'★'.repeat(f.rating)}</b><small>{f.comment || ''}</small></span><span className="muted">{fmtDate(f.created_at, lang)}</span></li>)}
                </ul>
              </section>
            )}
          </div>
        )}
      </AsyncBoundary>
      <div className="row" style={{ marginTop: 18 }}>
        <Button variant="ghost" onClick={onClose}>{t.close}</Button>
        {d && <Button variant="navy" onClick={() => onEdit(d.client)}>{t.editClient}</Button>}
      </div>
    </Modal>
  );
}

/* ------------------------------- edit modal ------------------------------- */

function EditModal({ client, onClose, onSaved }) {
  const { t, toast, errMsg } = useUI();
  const [f, setF] = useState({ full_name: client.full_name, phone: client.phone, national_id: client.national_id || '', address: client.address || '' });
  const [errs, setErrs] = useState({});
  const [dups, setDups] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const checkDup = async () => {
    if (!f.phone && !f.national_id) return;
    try {
      const d = await clientApi.duplicates({ phone: f.phone, nationalId: f.national_id, excludeId: client.id });
      setDups(d.matches || []);
    } catch { /* the save itself blocks duplicates too */ }
  };

  const [save, busy] = useBusy(async (e) => {
    e.preventDefault();
    const ve = validate(f, { full_name: [v.required], phone: [v.phone], national_id: [v.nationalId] });
    setErrs(Object.fromEntries(Object.entries(ve).map(([k, key]) => [k, t[key]])));
    if (Object.keys(ve).length) return;
    try { await clientApi.update(client.id, f); toast.success(t.clientUpdated); onSaved(); onClose(); }
    catch (err) { toast.error(errMsg(err)); setErrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message]))); }
  });

  return (
    <Modal onClose={onClose} label={t.editClient} wide>
      <div className="modal-head"><h3>{t.editClient}</h3><button className="chat-x" onClick={onClose} aria-label={t.close}><Icon name="close" size={18} /></button></div>
      <form onSubmit={save} noValidate style={{ display: 'grid', gap: 14 }}>
        <Input id="cl-name" label={t.fullName} value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
        <Input id="cl-phone" label={t.phone} dir="ltr" inputMode="numeric" value={f.phone} onChange={set('phone')} onBlur={checkDup} error={errs.phone} />
        <Input id="cl-nid" label={t.nationalId} dir="ltr" inputMode="numeric" value={f.national_id} onChange={set('national_id')} onBlur={checkDup} error={errs.national_id} />
        <Input id="cl-addr" label={t.address} value={f.address} onChange={set('address')} error={errs.address} />
        {dups.length > 0 && (
          <div className="note warn" role="alert">
            <b><Icon name="alert" size={16} /> {t.dupTitle}</b>
            <p>{t.dupExplain}</p>
            <ul className="mini-list">{dups.map((d) => <li key={d.id}><span><b>{d.full_name}</b><small dir="ltr">{d.phone}</small></span></li>)}</ul>
          </div>
        )}
        <div className="row"><Button variant="ghost" type="button" onClick={onClose}>{t.cancel}</Button><Button variant="gold" type="submit" busy={busy}>{t.save}</Button></div>
      </form>
    </Modal>
  );
}

/* ------------------------------ create modal ------------------------------ */

const EMPTY_USER = { full_name: '', email: '', phone: '', password: '', role: 'client', national_id: '', address: '' };

function CreateModal({ onClose, onSaved }) {
  const { t, toast, errMsg } = useUI();
  const [f, setF] = useState(EMPTY_USER);
  const [errs, setErrs] = useState({});
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [save, busy] = useBusy(async (e) => {
    e.preventDefault();
    const ve = validate(f, { full_name: [v.required], email: [v.email], phone: [v.phone], password: [v.password] });
    if (f.national_id) { const nv = validate({ n: f.national_id }, { n: [v.nationalId] }); if (nv.n) ve.national_id = nv.n; }
    setErrs(Object.fromEntries(Object.entries(ve).map(([k, key]) => [k, t[key]])));
    if (Object.keys(ve).length) return;
    try { await clientApi.createUser(f); toast.success(t.accountCreated2); onSaved(); }
    catch (err) { toast.error(errMsg(err)); setErrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message]))); }
  });
  return (
    <Modal onClose={onClose} label={t.newClientTitle} wide>
      <div className="modal-head"><h3>{t.newClientTitle}</h3><button className="chat-x" onClick={onClose} aria-label={t.close}><Icon name="close" size={18} /></button></div>
      <form onSubmit={save} noValidate style={{ display: 'grid', gap: 14 }}>
        <Input id="nu-name" label={t.fullName} value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
        <Input id="nu-email" label={t.email} dir="ltr" type="email" value={f.email} onChange={set('email')} error={errs.email} />
        <Input id="nu-phone" label={t.phone} dir="ltr" inputMode="numeric" value={f.phone} onChange={set('phone')} error={errs.phone} />
        <Input id="nu-nid" label={t.nationalId} dir="ltr" inputMode="numeric" value={f.national_id} onChange={set('national_id')} error={errs.national_id} />
        <Input id="nu-addr" label={t.address} value={f.address} onChange={set('address')} error={errs.address} />
        <Select id="nu-role" label={t.role} value={f.role} onChange={set('role')} options={[['client', t.roleClient], ['agent', t.roleAgent], ['admin', t.roleAdmin]]} />
        <Input id="nu-pw" label={t.password} type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={errs.password} help={t.passwordHelp} />
        <div className="row"><Button variant="ghost" type="button" onClick={onClose}>{t.cancel}</Button><Button variant="gold" type="submit" busy={busy}>{t.createAccount}</Button></div>
      </form>
    </Modal>
  );
}
