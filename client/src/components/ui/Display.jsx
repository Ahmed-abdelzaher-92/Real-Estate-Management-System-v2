import React from 'react';
import { Icon } from './Icon';
import { Button } from './Field';
import { useUI } from '../../context/UIContext';

export function StatusBadge({ status, className = 'pill', label }) {
  const { t } = useUI();
  return <span className={`${className} ${status}`}><span className="dot" />{label || t[status] || status}</span>;
}

export function Loading({ rows = 0, height = 200 }) {
  const { t } = useUI();
  if (rows) return <div style={{ padding: 16, display: 'grid', gap: 10 }} aria-busy="true" aria-label={t.loading}>{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}</div>;
  return <div className="loading-block" style={{ minHeight: height }} role="status" aria-label={t.loading}><span className="spinner" /></div>;
}

export function EmptyState({ icon = 'inbox', title, text, action }) {
  const { t } = useUI();
  return (
    <div className="state">
      <span className="st-icon"><Icon name={icon} size={28} /></span>
      <h3>{title || t.emptyTitle}</h3>
      <p>{text || t.noData}</p>
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const { t, errMsg } = useUI();
  return (
    <div className="state bad" role="alert">
      <span className="st-icon"><Icon name="alert" size={28} /></span>
      <h3>{t.errorTitle}</h3>
      <p>{error ? errMsg(error) : t.err_INTERNAL}</p>
      {onRetry && <Button variant="navy" size="sm" onClick={onRetry}>{t.retry}</Button>}
    </div>
  );
}

/** Wraps data-dependent content: loading -> error -> empty -> children. */
export function AsyncBoundary({ state, empty, emptyProps, skeleton, children }) {
  if (state.loading && !state.data) return skeleton || <Loading />;
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (empty && empty(state.data)) return <EmptyState {...emptyProps} />;
  return children(state.data);
}

export function PageHeader({ title, sub, crumbs, actions }) {
  return (
    <div className="page-head">
      <div>
        {crumbs && <p className="crumbs">{crumbs}</p>}
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, tone, icon }) {
  return (
    <div className={`stat ${tone ? 'c-' + tone : ''}`}>
      {icon && <span className="s-icon"><Icon name={icon} size={22} /></span>}
      <div><div className="n">{value ?? '—'}</div><div className="l">{label}</div></div>
    </div>
  );
}

export function Pagination({ page, pages, onChange }) {
  const { t } = useUI();
  if (pages <= 1) return null;
  const nums = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) nums.push(i);
  return (
    <nav className="pagination" aria-label={t.pagination}>
      <button onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label={t.prev}><Icon name="chevL" /></button>
      {nums[0] > 1 && <><button onClick={() => onChange(1)}>1</button>{nums[0] > 2 && <span aria-hidden="true">…</span>}</>}
      {nums.map((n) => <button key={n} onClick={() => onChange(n)} aria-current={n === page ? 'page' : undefined}>{n}</button>)}
      {nums[nums.length - 1] < pages && <>{nums[nums.length - 1] < pages - 1 && <span aria-hidden="true">…</span>}<button onClick={() => onChange(pages)}>{pages}</button></>}
      <button onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label={t.next}><Icon name="chevR" /></button>
    </nav>
  );
}

/** Responsive table: stacks into labelled rows on phones. columns: [{ key, label, render?, className? }] */
export function DataTable({ columns, rows, rowKey = 'id' }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr>{columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[rowKey]}>
              {columns.map((c) => <td key={c.key} data-label={c.label} className={c.className}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Client-side paging helper for lists the API returns whole. */
export function usePaged(items, size = 10) {
  const [page, setPage] = React.useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  React.useEffect(() => { if (page > pages) setPage(pages); }, [pages, page]);
  return { page, pages, setPage, slice: items.slice((page - 1) * size, page * size) };
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="tabs" role="group">
      {options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
