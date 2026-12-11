import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { inquiryApi, propertyApi, requestApi, visitApi } from '../../services';
import { useAsync, useBusy } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { Gallery } from '../../components/Gallery';
import { FavButton } from '../../components/FavButton';
import { Icon } from '../../components/ui/Icon';
import { Button, Input, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { ErrorState, Loading, StatusBadge } from '../../components/ui/Display';
import { initial, nowLocalInput } from '../../utils/format';

function RequestModal({ p, onClose }) {
  const { t, toast, errMsg } = useUI();
  const { user } = useAuth();
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submit, busy] = useBusy(async (e) => {
    e.preventDefault(); setError('');
    try {
      await requestApi.create({ propertyId: p.id, note: note.trim() || undefined });
      toast.success(t.requestSent); onClose(); nav('/requests');
    } catch (err) { setError(errMsg(err)); }
  });
  return (
    <Modal onClose={onClose} label={t.requestTitle}>
      <h3>{t.requestTitle}</h3>
      <p><b>{p.title}</b> — {p.location}</p>
      {error && <div className="alert err" role="alert">{error}</div>}
      <form onSubmit={submit}>
        <dl className="kv" style={{ marginBottom: 16 }}>
          <dt>{t.fullName}</dt><dd>{user.full_name}</dd>
          <dt>{t.phone}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{user.phone}</dd>
        </dl>
        <Textarea id="req-note" label={t.requestNote} rows="3" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} help={`${note.length}/500`} />
        <div className="row" style={{ marginTop: 8 }}>
          <Button variant="ghost" type="button" onClick={onClose}>{t.cancel}</Button>
          <Button variant="gold" type="submit" busy={busy}>{t.sendRequest}</Button>
        </div>
      </form>
    </Modal>
  );
}

function VisitModal({ p, onClose }) {
  const { t, toast, errMsg } = useUI();
  const nav = useNavigate();
  const [at, setAt] = useState(nowLocalInput(24));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submit, busy] = useBusy(async (e) => {
    e.preventDefault(); setError('');
    try {
      await visitApi.create({ propertyId: p.id, visitAt: at, note: note.trim() || undefined });
      toast.success(t.visitSent); onClose(); nav('/visits');
    } catch (err) { setError(err.code === 'VALIDATION_ERROR' ? t.visitDateErr : errMsg(err)); }
  });
  return (
    <Modal onClose={onClose} label={t.bookVisitTitle}>
      <h3>{t.bookVisitTitle}</h3>
      <p><b>{p.title}</b> — {p.location}</p>
      {error && <div className="alert err" role="alert">{error}</div>}
      <form onSubmit={submit}>
        <Input id="visit-at" type="datetime-local" label={t.visitWhen} required value={at} min={nowLocalInput(0)} onChange={(e) => setAt(e.target.value)} help={t.visitHint} />
        <Textarea id="visit-note" label={t.visitNote} rows="2" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}>
          <Button variant="ghost" type="button" onClick={onClose}>{t.cancel}</Button>
          <Button variant="gold" type="submit" busy={busy}>{t.visitSend}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function PropertyDetails() {
  const { id } = useParams();
  const { t, fmtEGP, fmtNum, toast, errMsg } = useUI();
  const { user } = useAuth();
  const nav = useNavigate();
  const state = useAsync(() => propertyApi.get(id), [id]);
  const [showReq, setShowReq] = useState(false);
  const [showVisit, setShowVisit] = useState(false);
  const [q, setQ] = useState('');
  const [ask, asking] = useBusy(async (e) => {
    e.preventDefault();
    try { await inquiryApi.create({ propertyId: Number(id), message: q.trim() }); toast.success(t.questionSent); setQ(''); }
    catch (err) { toast.error(errMsg(err)); }
  });
  if (state.loading && !state.data) return <section className="section"><Loading height={380} /></section>;
  if (state.error) return <section className="section"><ErrorState error={state.error} onRetry={state.reload} /></section>;
  const p = state.data;
  const isClient = user?.role === 'client';
  const request = () => {
    if (!user) { toast.error(t.loginFirst); nav('/login', { state: { from: `/properties/${id}` } }); return; }
    if (!isClient) { toast.error(t.clientsOnly); return; }
    setShowReq(true);
  };
  const visit = () => {
    if (!user) { toast.error(t.loginFirst); nav('/login', { state: { from: `/properties/${id}` } }); return; }
    if (!isClient) { toast.error(t.clientsOnly); return; }
    setShowVisit(true);
  };
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <p className="crumbs"><Link to="/search">{t.search}</Link> / {p.title}</p>
      <div className="detail-grid">
        <div>
          <Gallery images={p.images || []} title={p.title} />
          <div className="panel panel-pad" style={{ marginTop: 24 }}>
            <h3 className="title">{t.description}</h3>
            <p style={{ color: 'var(--muted)', lineHeight: 1.9, margin: 0 }}>{p.description || t.noDescription}</p>
          </div>
          {p.videos?.length > 0 && (
            <div className="panel panel-pad" style={{ marginTop: 24 }}>
              <h3 className="title">{t.videos}</h3>
              {p.videos.map((v) => <video key={v.id} src={v.file_path} controls preload="metadata" style={{ width: '100%', borderRadius: 10 }} />)}
            </div>
          )}
        </div>
        <aside className="panel panel-pad" style={{ position: 'sticky', top: 90 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <StatusBadge status={p.status} />
            <FavButton id={p.id} inline />
          </div>
          <h2 style={{ margin: '12px 0 4px' }}>{p.title}</h2>
          <p className="muted" style={{ margin: 0, display: 'flex', gap: 6, alignItems: 'center' }}><Icon name="pin" size={16} /> {p.location}</p>
          <div className="price-big">{fmtEGP(p.price)}</div>
          <div className="spec-row">
            {p.bedrooms ? <span><Icon name="bed" size={18} /> {fmtNum(p.bedrooms)} {t.beds}</span> : null}
            {p.bathrooms ? <span><Icon name="bath" size={18} /> {fmtNum(p.bathrooms)} {t.baths}</span> : null}
            {p.area_m2 ? <span><Icon name="area" size={18} /> {fmtNum(p.area_m2)} {t.area}</span> : null}
          </div>
          <dl className="kv"><dt>{t.type}</dt><dd>{t['t_' + p.type] || p.type}</dd></dl>
          <div className="agent-card">
            <span className="avatar">{initial(p.agent_name)}</span>
            <div>
              <b>{p.agent_name}</b><div className="muted" style={{ fontSize: '.85rem' }}>{t.agentLabel}</div>
              <div className="links">
                {p.agent_phone && <a href={`tel:${p.agent_phone}`}><Icon name="phone" size={15} /><span dir="ltr">{p.agent_phone}</span></a>}
                {p.agent_email && <a href={`mailto:${p.agent_email}`}><Icon name="mail" size={15} />{t.email}</a>}
              </div>
            </div>
          </div>
          <div style={{ height: 18 }} />
          <Button variant="gold" className="btn-block" disabled={p.status !== 'available'} onClick={request}>{p.status === 'available' ? t.requestBtn : t.notAvailable}</Button>
          {p.status === 'available' && <Button variant="navy" className="btn-block" style={{ marginTop: 10 }} onClick={visit}><Icon name="clock" size={18} /> {t.bookVisit}</Button>}
          {isClient && (
            <form onSubmit={ask} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <input aria-label={t.askQuestion} placeholder={t.askQuestion} value={q} maxLength={500} onChange={(e) => setQ(e.target.value)}
                style={{ flex: 1, minWidth: 0, minHeight: 48, border: '1.5px solid var(--line)', borderRadius: 10, padding: '0 14px' }} />
              <Button variant="navy" type="submit" disabled={!q.trim()} busy={asking}>{t.send}</Button>
            </form>
          )}
        </aside>
      </div>
      {showVisit && <VisitModal p={p} onClose={() => setShowVisit(false)} />}
      {showReq && <RequestModal p={p} onClose={() => setShowReq(false)} />}
    </section>
  );
}
