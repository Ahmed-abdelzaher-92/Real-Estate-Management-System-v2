import React from 'react';
import { dashboardApi, reportApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, StatCard, Loading } from '../../components/ui/Display';
import { BarChart, COLORS, DonutChart, HBars } from '../../components/ui/Charts';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { downloadCsv, monthLabel } from '../../utils/format';

export default function AdminReports() {
  const { t, fmtEGP, fmtNum, lang, toast, errMsg } = useUI();
  const [xbusy, setXbusy] = React.useState(false);
  const exportXlsx = async () => { setXbusy(true); try { await reportApi.exportXlsx(lang); } catch (e) { toast.error(errMsg(e)); } finally { setXbusy(false); } };
  const stats = useAsync(() => dashboardApi.admin(), []);
  const props = useAsync(() => reportApi.properties(), []);
  const clients = useAsync(() => reportApi.clients(), []);
  const pays = useAsync(() => reportApi.payments(), []);
  const exportClients = () => downloadCsv('rems-clients-report.csv', [
    [t.client, t.email, t.phone, t.requestCount, t.approvedCount],
    ...(clients.data || []).map((c) => [c.full_name, c.email, c.phone, c.request_count, c.approved_count]),
  ]);
  return (
    <>
      <PageHeader title={t.reportsAnalytics} sub={t.reportsSub}
        actions={<><Button variant="ghost" onClick={exportClients} disabled={!clients.data?.length}><Icon name="download" size={18} /> {t.exportCsv}</Button><Button variant="navy" onClick={exportXlsx} busy={xbusy}><Icon name="download" size={18} /> {t.exportXlsx}</Button></>} />
      <AsyncBoundary state={props} skeleton={<Loading height={160} />}>
        {(p) => (
          <>
            <div className="stats">
              {p.byStatus.map((s) => <StatCard key={s.status} label={t[s.status] || s.status} value={fmtNum(s.count)} tone={{ available: 'ok', reserved: 'warn', rented: 'info', sold: 'bad' }[s.status]} />)}
            </div>
            <div className="two-col">
              <div className="panel panel-pad">
                <h3 className="title">{t.byStatus}</h3>
                <DonutChart ariaLabel={t.byStatus} data={p.byStatus.map((s) => ({ label: t[s.status] || s.status, value: s.count, color: COLORS[s.status] || COLORS.navy }))} />
              </div>
              <div className="panel panel-pad">
                <h3 className="title">{t.byType}</h3>
                <HBars rows={p.byType.map((x) => ({ label: t['t_' + x.type] || x.type, value: x.count, display: `${fmtNum(x.count)} · ${fmtEGP(x.total_value)}` }))} />
              </div>
            </div>
          </>
        )}
      </AsyncBoundary>
      <div className="two-col">
        <div className="panel panel-pad">
          <h3 className="title">{t.monthlyActivity}</h3>
          <AsyncBoundary state={stats} skeleton={<Loading height={200} />}>
            {(s) => <BarChart ariaLabel={t.monthlyActivity} series={[{ key: 'requests', label: t.requests, color: COLORS.gold }, { key: 'approved', label: t.approved, color: COLORS.navy }]}
              data={s.monthly.map((m) => ({ label: monthLabel(m.month, lang), values: m }))} />}
          </AsyncBoundary>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{t.paymentsReport}</h3></div>
          <AsyncBoundary state={pays} skeleton={<Loading rows={3} />} empty={(d) => d.byMonth.length === 0} emptyProps={{ icon: 'wallet', title: t.noPayments, text: t.noPaymentsHint }}>
            {(d) => <DataTable rows={d.byMonth} rowKey="month" columns={[
              { key: 'm', label: t.month, render: (m) => <b>{m.month}</b> }, { key: 'c', label: t.count, render: (m) => fmtNum(m.count) }, { key: 't', label: t.total, render: (m) => <b>{fmtEGP(m.total)}</b> },
            ]} />}
          </AsyncBoundary>
        </div>
      </div>
      <div className="panel">
        <div className="panel-head"><h3>{t.clientsReport}</h3></div>
        <AsyncBoundary state={clients} skeleton={<Loading rows={3} />} empty={(d) => d.length === 0}>
          {(d) => <DataTable rows={d} columns={[
            { key: 'n', label: t.client, render: (c) => <><b>{c.full_name}</b><span className="sub">{c.email}</span></> },
            { key: 'p', label: t.phone, render: (c) => <span dir="ltr">{c.phone}</span> },
            { key: 'r', label: t.requestCount, render: (c) => fmtNum(c.request_count) },
            { key: 'a', label: t.approvedCount, render: (c) => fmtNum(c.approved_count) },
          ]} />}
        </AsyncBoundary>
      </div>
    </>
  );
}
