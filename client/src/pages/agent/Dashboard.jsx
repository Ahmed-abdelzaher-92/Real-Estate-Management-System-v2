import React from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, requestApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, EmptyState, PageHeader, StatCard, StatusBadge, Loading } from '../../components/ui/Display';
import { BarChart, COLORS, DonutChart } from '../../components/ui/Charts';
import { fmtDate, monthLabel } from '../../utils/format';

export default function AgentDashboard() {
  const { t, fmtEGP, fmtNum, lang } = useUI();
  const { user } = useAuth();
  const stats = useAsync(() => dashboardApi.agent(), []);
  const reqs = useAsync(() => requestApi.list(), []);
  const first = user.full_name.split(' ')[0];
  const pending = (reqs.data || []).filter((r) => r.state === 'pending').slice(0, 5);
  return (
    <>
      <PageHeader title={t.greeting(first)} sub={new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        actions={<Link to="/agent/new" className="btn btn-gold"><span aria-hidden="true">+</span> {t.registerProperty}</Link>} />
      <AsyncBoundary state={stats} skeleton={<Loading height={160} />}>
        {(s) => {
          const p = s.properties; const total = Object.values(p).reduce((a, b) => a + b, 0);
          return (
            <>
              <div className="stats">
                <StatCard icon="building" tone="navy" label={t.totalProperties} value={fmtNum(total)} />
                <StatCard icon="check" tone="ok" label={t.statAvailable} value={fmtNum(p.available || 0)} />
                <StatCard icon="clock" tone="warn" label={t.pendingRequests} value={fmtNum(s.requests.pending || 0)} />
                <StatCard icon="receipt" tone="info" label={t.awaitingAdmin} value={fmtNum(s.transactions.pending || 0)} />
                <StatCard icon="wallet" tone="ok" label={t.availableValue} value={fmtEGP(s.availableValue)} />
              </div>
              <div className="two-col">
                <div className="panel panel-pad">
                  <h3 className="title">{t.propertiesByStatus}</h3>
                  <DonutChart ariaLabel={t.propertiesByStatus} total={total}
                    data={['available', 'reserved', 'rented', 'sold'].map((k) => ({ label: t[k], value: p[k] || 0, color: COLORS[k] }))} />
                </div>
                <div className="panel panel-pad">
                  <h3 className="title">{t.requestsPerMonth}</h3>
                  <BarChart ariaLabel={t.requestsPerMonth} series={[{ key: 'requests', label: t.requests, color: COLORS.gold }]}
                    data={s.monthly.map((m) => ({ label: monthLabel(m.month, lang), values: { requests: m.requests } }))} />
                </div>
              </div>
            </>
          );
        }}
      </AsyncBoundary>
      <div className="panel">
        <div className="panel-head"><h3>{t.newRequests}</h3><Link to="/agent/requests">{t.viewAll}</Link></div>
        <AsyncBoundary state={reqs} empty={() => pending.length === 0} emptyProps={{ icon: 'inbox', title: t.noPendingRequests, text: t.noPendingHint }} skeleton={<Loading rows={3} />}>
          {() => <DataTable rows={pending} columns={[
            { key: 'c', label: t.client, render: (r) => <b>{r.client_name}</b> },
            { key: 'p', label: t.property, render: (r) => r.property_title },
            { key: 'o', label: t.offered, render: (r) => <b>{fmtEGP(r.property_price)}</b> },
            { key: 'd', label: t.received, render: (r) => fmtDate(r.created_at, lang) },
            { key: 's', label: t.status, render: (r) => <StatusBadge status="pending" /> },
            { key: 'a', label: '', className: 'actions', render: () => <Link className="btn btn-navy btn-sm" to="/agent/requests">{t.review}</Link> },
          ]} />}
        </AsyncBoundary>
      </div>
    </>
  );
}
