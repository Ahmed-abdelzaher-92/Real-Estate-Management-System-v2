import React from 'react';
import { notifApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, PageHeader } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { fmtDateTime } from '../../utils/format';
import { notifText } from '../../utils/notify';

const ICON = { visit_requested: 'clock', visit_approved: 'check', visit_rejected: 'close', visit_cancelled: 'close', payment_received: 'receipt', installment_soon: 'bell', installment_overdue: 'alert' };

export default function Notifications() {
  const { t, lang, fmtEGP } = useUI();
  const state = useAsync(() => notifApi.list(), []);
  const markAll = async () => { await notifApi.read(); state.reload(); };
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <PageHeader title={t.notifications} sub={t.notifSub} actions={state.data?.unread > 0 && <Button variant="ghost" size="sm" onClick={markAll}>{t.markAllRead}</Button>} />
      <div className="panel">
        <AsyncBoundary state={state} empty={(d) => d.items.length === 0} emptyProps={{ icon: 'bell', title: t.noNotifs, text: t.noNotifsHint }}>
          {(d) => (
            <ul className="notif-list">
              {d.items.map((n) => (
                <li key={n.id} className={`notif ${n.type}${n.is_read ? '' : ' unread'}`}>
                  <span className="ic"><Icon name={ICON[n.type] || 'bell'} size={18} /></span>
                  <span className="tx">{notifText(n, t, lang, fmtEGP)}<small>{fmtDateTime(n.created_at, lang)}</small></span>
                </li>
              ))}
            </ul>
          )}
        </AsyncBoundary>
      </div>
    </section>
  );
}
