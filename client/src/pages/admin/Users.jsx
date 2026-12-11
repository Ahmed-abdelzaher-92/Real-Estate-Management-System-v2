import React, { useState } from 'react';
import { adminApi } from '../../services';
import { useAsync, useDebounced } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { AsyncBoundary, DataTable, PageHeader, Pagination, StatusBadge, Loading } from '../../components/ui/Display';
import { Button } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { fmtDate } from '../../utils/format';

export default function AdminUsers() {
  const { t, toast, errMsg, lang } = useUI();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(null);
  const dq = useDebounced(q);
  const state = useAsync(() => adminApi.users({ q: dq, role, page, pageSize: 10 }), [dq, role, page]);
  const pages = state.data ? Math.max(1, Math.ceil(state.data.total / 10)) : 1;
  const apply = async () => {
    try { await adminApi.updateUser(confirm.u.id, confirm.body); toast.success(t.updated); state.reload(); }
    catch (e) { toast.error(errMsg(e)); }
    setConfirm(null);
  };
  const roleName = (r) => ({ client: t.roleClient, agent: t.roleAgent, admin: t.roleAdmin }[r]);
  const cols = [
    { key: 'n', label: t.fullName, render: (u) => <><b>{u.full_name}</b><span className="sub" dir="ltr" style={{ textAlign: 'start' }}>{u.email}</span></> },
    { key: 'p', label: t.phone, render: (u) => <span dir="ltr">{u.phone}</span> },
    { key: 'r', label: t.role, render: (u) => u.id === me.id ? <span className="pill role"><span className="dot" />{roleName(u.role)}</span> : (
      <select aria-label={`${t.role} ${u.full_name}`} value={u.role} onChange={(e) => setConfirm({ u, body: { role: e.target.value }, kind: 'role' })}
        style={{ minHeight: 44, border: '1.5px solid var(--line)', borderRadius: 10, padding: '0 10px', background: '#fff' }}>
        {['client', 'agent', 'admin'].map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
      </select>) },
    { key: 's', label: t.status, render: (u) => <StatusBadge status={u.is_active ? 'active' : 'inactive'} label={u.is_active ? t.active : t.disabled} /> },
    { key: 'd', label: t.joined, render: (u) => fmtDate(u.created_at, lang) },
    { key: 'a', label: '', className: 'actions', render: (u) => u.id === me.id ? <span className="muted">{t.you}</span> : (
      u.is_active
        ? <Button variant="bad" size="sm" onClick={() => setConfirm({ u, body: { is_active: false }, kind: 'disable' })}>{t.disable}</Button>
        : <Button variant="ok" size="sm" onClick={() => setConfirm({ u, body: { is_active: true }, kind: 'enable' })}>{t.enable}</Button>) },
  ];
  return (
    <>
      <PageHeader title={t.users} sub={t.usersSub} />
      <div className="panel">
        <div className="filters">
          <div className="field search-input"><label htmlFor="u-q" className="sr-only">{t.search}</label><Icon name="search" size={18} className="icon-lead" />
            <input id="u-q" placeholder={t.searchUsers} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <div className="field"><label htmlFor="u-role" className="sr-only">{t.role}</label>
            <select id="u-role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              <option value="">{t.allRoles}</option><option value="client">{t.roleClient}</option><option value="agent">{t.roleAgent}</option><option value="admin">{t.roleAdmin}</option>
            </select></div>
        </div>
        <AsyncBoundary state={state} skeleton={<Loading rows={5} />} empty={(d) => d.items.length === 0} emptyProps={{ icon: 'users', title: t.noMatches, text: t.tryOtherFilter }}>
          {(d) => <><DataTable columns={cols} rows={d.items} /><Pagination page={page} pages={pages} onChange={setPage} /></>}
        </AsyncBoundary>
      </div>
      {confirm && (
        <ConfirmDialog tone={confirm.kind === 'enable' ? 'ok' : 'bad'}
          title={confirm.kind === 'role' ? t.changeRoleQ : confirm.kind === 'disable' ? t.disableQ : t.enableQ}
          body={`${confirm.u.full_name}${confirm.kind === 'role' ? ` → ${roleName(confirm.body.role)}` : ''} — ${confirm.kind === 'disable' ? t.disableExplain : confirm.kind === 'role' ? t.roleExplain : t.enableExplain}`}
          yesLabel={t.confirm} onYes={apply} onClose={() => setConfirm(null)} />
      )}
    </>
  );
}
