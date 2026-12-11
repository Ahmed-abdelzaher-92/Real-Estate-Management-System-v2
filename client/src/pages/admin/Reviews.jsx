import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { reviewApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, EmptyState, Loading, PageHeader, StatusBadge } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDate } from '../../utils/format';

/** Admin: approve the listings the agents add or change (System Vision, section 2). */
export default function Reviews() {
  const { t, toast, errMsg, fmtEGP, lang } = useUI();
  const state = useAsync(() => reviewApi.list(), []);
  const [ask, setAsk] = useState(null); // { p, decision }

  const decide = async (note) => {
    try {
      await reviewApi.decide(ask.p.id, ask.decision, note);
      toast.success(ask.decision === 'approved' ? t.listingApproved : t.listingRejected);
      state.reload();
    } catch (e) { toast.error(errMsg(e)); }
    setAsk(null);
  };

  return (
    <>
      <PageHeader title={t.reviews} sub={t.reviewsSub} />
      <AsyncBoundary state={state} skeleton={<Loading rows={3} />}>
        {(d) => (
          <div style={{ display: 'grid', gap: 18 }}>
            {d.pending.length === 0
              ? <div className="panel"><EmptyState icon="check" title={t.noReviews} text={t.reviewHint} /></div>
              : (
                <div className="review-grid">
                  {d.pending.map((p) => (
                    <article key={p.id} className="panel review-card">
                      <header>
                        <div>
                          <h3>{p.title}</h3>
                          <p className="muted">{p.location} · {t['t_' + p.type] || p.type}</p>
                        </div>
                        <StatusBadge status="pending" label={t.pendingReview} />
                      </header>
                      <div className="review-meta">
                        <span><small>{t.price}</small><b>{fmtEGP(p.price)}</b></span>
                        <span><small>{t.agent}</small><b>{p.agent_name}</b></span>
                        <span><small>{t.when}</small><b>{fmtDate(p.updated_at, lang)}</b></span>
                      </div>
                      {p.description && <p className="review-desc">{p.description}</p>}
                      <div className="row">
                        <Link className="btn btn-ghost btn-sm" to={`/properties/${p.id}`}>{t.details} <Icon name="chevR" size={14} /></Link>
                        <span style={{ flex: 1 }} />
                        <Button variant="bad" size="sm" onClick={() => setAsk({ p, decision: 'rejected' })}>{t.rejectListing}</Button>
                        <Button variant="ok" size="sm" onClick={() => setAsk({ p, decision: 'approved' })}>{t.approveListing}</Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

            <div className="panel">
              <div className="panel-pad" style={{ paddingBottom: 0 }}><h3 className="title">{t.recentReviews}</h3></div>
              {d.recent.length === 0 ? <p className="muted" style={{ padding: 16 }}>{t.noHistory}</p> : (
                <ul className="mini-list pad">
                  {d.recent.map((r) => (
                    <li key={r.id}>
                      <span><b>{r.title}</b><small>{r.agent_name} · {fmtDate(r.reviewed_at, lang)}{r.review_note ? ` · ${r.review_note}` : ''}</small></span>
                      <StatusBadge status={r.review_status === 'approved' ? 'approved' : 'rejected'} label={r.review_status === 'approved' ? t.approvedReview : t.rejectedReview} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </AsyncBoundary>
      {ask && (
        <ConfirmDialog
          tone={ask.decision === 'approved' ? 'ok' : 'bad'}
          title={ask.decision === 'approved' ? t.approveListing : t.rejectListingQ}
          body={`${ask.p.title} — ${ask.p.agent_name}`}
          withNote={ask.decision === 'rejected'} noteLabel={t.reviewNote}
          yesLabel={ask.decision === 'approved' ? t.approveListing : t.rejectListing}
          onYes={decide} onClose={() => setAsk(null)} />
      )}
    </>
  );
}
