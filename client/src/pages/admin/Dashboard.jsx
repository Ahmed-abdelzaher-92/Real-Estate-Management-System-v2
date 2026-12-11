import React from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, transactionApi, insightApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDate } from '../../utils/format';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, StatCard, StatusBadge, Loading } from '../../components/ui/Display';
import { BarChart, COLORS, DonutChart } from '../../components/ui/Charts';
import { monthLabel, trxNo } from '../../utils/format';

export default function AdminDashboard() {
  const { t, fmtEGP, fmtNum, lang, toast, errMsg } = useUI();
  const stats = useAsync(() => dashboardApi.admin(), []);
  const pend = useAsync(() => transactionApi.list({ status: 'pending' }), []);
  const rem = useAsync(() => insightApi.reminders(), []);
  const [restore, setRestore] = React.useState(null);
  const doRestore = async () => {
    try { await insightApi.restore(restore); toast.success(t.restored); } catch (e) { toast.error(errMsg(e)); }
    setRestore(null);
  };
  const pickBackup = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { setRestore(JSON.parse(await f.text())); } catch { toast.error(t.err_VALIDATION_ERROR); }
  };
  return (
    <>
      <PageHeader title={t.adminDashboard} sub={t.adminDashboardSub} actions={<Link className="btn btn-gold" to="/admin/transactions">{t.transactions}</Link>} />
      <AsyncBoundary state={stats} skeleton={<Loading height={200} />}>
        {(s) => (
          <>
            <div className="stats">
              <StatCard icon="users" tone="navy" label={t.totalUsers} value={fmtNum(s.users.total)} />
              <StatCard icon="building" tone="info" label={t.totalProperties} value={fmtNum(s.properties.total)} />
              <StatCard icon="clock" tone="warn" label={t.pendingTrx} value={fmtNum(s.transactions.pending || 0)} />
              <StatCard icon="check" tone="ok" label={t.approvedTrx} value={fmtNum(s.transactions.approved || 0)} />
              <StatCard icon="alert" tone="bad" label={t.rejectedTrx} value={fmtNum(s.transactions.rejected || 0)} />
              <StatCard icon="wallet" tone="ok" label={t.approvedValue} value={fmtEGP(s.approvedValue)} />
            </div>
            <div className="two-col">
              <div className="panel panel-pad">
                <h3 className="title">{t.trxByStatus}</h3>
                <DonutChart ariaLabel={t.trxByStatus} data={['pending', 'approved', 'rejected'].map((k) => ({ label: t[k], value: s.transactions[k] || 0, color: COLORS[k] }))} />
              </div>
              <div className="panel panel-pad">
                <h3 className="title">{t.monthlyActivity}</h3>
                <BarChart ariaLabel={t.monthlyActivity} series={[{ key: 'requests', label: t.requests, color: COLORS.gold }, { key: 'approved', label: t.approved, color: COLORS.navy }]}
                  data={s.monthly.map((m) => ({ label: monthLabel(m.month, lang), values: m }))} />
              </div>
            </div>
          </>
        )}
      </AsyncBoundary>
      <div className="panel">
        <div className="panel-head"><h3>{t.needsDecision}</h3><Link to="/admin/transactions">{t.viewAll}</Link></div>
        <AsyncBoundary state={pend} skeleton={<Loading rows={3} />} empty={(d) => d.length === 0} emptyProps={{ icon: 'check', title: t.allCaughtUp, text: t.noPendingTrx }}>
          {(d) => <DataTable rows={d.slice(0, 5)} columns={[
            { key: 'i', label: 'ID', render: (x) => <b>{trxNo(x.id)}</b> },
            { key: 'c', label: t.client, render: (x) => x.client_name },
            { key: 'p', label: t.property, render: (x) => x.property_title },
            { key: 'a', label: t.agreedPrice, render: (x) => <b>{fmtEGP(x.amount)}</b> },
            { key: 'r', label: '', className: 'actions', render: (x) => <Link className="btn btn-navy btn-sm" to={`/admin/transactions/${x.id}`}>{t.review}</Link> },
          ]} />}
        </AsyncBoundary>
      </div>

      <div className="two-col" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head"><h3>{t.reminders}</h3><span className="muted">{t.remindersSub}</span></div>
          <AsyncBoundary state={rem} skeleton={<Loading rows={3} />} empty={(d) => d.items.length === 0} emptyProps={{ icon: 'bell', title: t.noReminders, text: t.remindersSub }}>
            {(d) => (
              <ul className="mini-list pad">
                {d.items.slice(0, 8).map((r) => (
                  <li key={r.id}>
                    <span>
                      <b>{r.client_name} — {fmtEGP(r.amount)}</b>
                      <small>{r.property_title} · {fmtDate(r.due_date, lang)} · {t.daysLeft(r.days)}</small>
                    </span>
                    <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer"
                      href={`https://wa.me/${String(r.client_phone).replace(/^0/, '20')}?text=${encodeURIComponent(`${r.client_name}: ${r.property_title} — ${t.daysLeft(r.days)}`)}`}>
                      <Icon name="phone" size={14} /> {t.sendWhatsApp}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </AsyncBoundary>
        </div>

        <div className="panel panel-pad">
          <h3 className="title">{t.backup}</h3>
          <p className="muted" style={{ marginBottom: 14 }}>{t.backupSub}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="navy" onClick={() => insightApi.backup().catch((e) => toast.error(errMsg(e)))}><Icon name="download" size={18} /> {t.downloadBackup}</Button>
            <label className="btn btn-ghost" style={{ cursor: 'pointer' }}>
              <Icon name="upload" size={18} /> {t.restoreBackup}
              <input type="file" accept="application/json" className="sr-only" onChange={pickBackup} />
            </label>
          </div>
          <p className="help" style={{ marginTop: 10 }}>{t.backupNote}</p>
        </div>
      </div>
      {restore && <ConfirmDialog tone="bad" title={t.restoreQ} body={t.restoreExplain} yesLabel={t.restoreBackup} onYes={doRestore} onClose={() => setRestore(null)} />}
    </>
  );
}
