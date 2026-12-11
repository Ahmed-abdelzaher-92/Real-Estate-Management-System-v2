import React, { useState } from 'react';
import { adminApi } from '../../services';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, Pagination, Loading } from '../../components/ui/Display';
import { Icon } from '../../components/ui/Icon';
import { fmtDateTime } from '../../utils/format';

export default function ActivityLogs() {
  const { t, lang } = useUI();
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const state = useAsync(() => adminApi.logs({ q: dq, entity, page, pageSize: 15 }), [dq, entity, page]);
  const pages = state.data ? Math.max(1, Math.ceil(state.data.total / 15)) : 1;
  const action = (a) => t['act_' + a.replace(/:/g, '_')] || a;
  const cols = [
    { key: 'w', label: t.when, render: (l) => <span className="nowrap">{fmtDateTime(l.created_at, lang)}</span> },
    { key: 'u', label: t.user, render: (l) => <><b>{l.user_name}</b><span className="sub">{t['role' + l.user_role[0].toUpperCase() + l.user_role.slice(1)]}</span></> },
    { key: 'a', label: t.action, render: (l) => action(l.action) },
    { key: 'e', label: t.entity, render: (l) => `${t['ent_' + l.entity] || l.entity}${l.entity_id ? ` #${l.entity_id}` : ''}` },
  ];
  return (
    <>
      <PageHeader title={t.activityLogs} sub={t.activitySub} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="a-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="a-q" placeholder={t.searchLogs} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <div className="field"><label htmlFor="a-e" className="sr-only">{t.entity}</label>
            <select id="a-e" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
              <option value="">{t.allEntities}</option>
              {['property', 'purchase_request', 'transaction', 'installment', 'user'].map((x) => <option key={x} value={x}>{t['ent_' + x]}</option>)}
            </select></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={6} />} empty={(d) => d.items.length === 0} emptyProps={{ icon: 'log', title: t.noLogs, text: t.noLogsHint }}>
          {(d) => <><DataTable columns={cols} rows={d.items} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
    </>
  );
}
