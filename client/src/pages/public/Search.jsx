import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { propertyApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { SearchBar } from '../../components/SearchBar';
import { PropertyCard, CardSkeletons } from '../../components/PropertyCard';
import { ErrorState, EmptyState, Pagination } from '../../components/ui/Display';

const PAGE_SIZE = 9;

export default function Search() {
  const { t, fmtNum } = useUI();
  const [sp, setSp] = useSearchParams();
  const q = sp.toString();
  const page = Math.max(1, parseInt(sp.get('page')) || 1);
  const state = useAsync(() => propertyApi.list({ ...Object.fromEntries(sp), page, pageSize: PAGE_SIZE }), [q]);
  const pages = state.data ? Math.max(1, Math.ceil(state.data.total / PAGE_SIZE)) : 1;
  const goPage = (n) => { const x = new URLSearchParams(sp); x.set('page', n); setSp(x); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const setSort = (v) => { const x = new URLSearchParams(sp); v ? x.set('sort', v) : x.delete('sort'); x.delete('page'); setSp(x); };
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <SearchBar flat key={q.replace(/&?page=\d+/, '')} />
      <div style={{ height: 24 }} />
      <div className="results-bar">
        <div>
          <h2 style={{ margin: 0 }}>{t.search}</h2>{' '}
          {state.data && <span className="hint" aria-live="polite">{fmtNum(state.data.total)} {t.resultsFor}</span>}
        </div>
        <div className="field">
          <label htmlFor="sort">{t.sortBy}</label>
          <select id="sort" value={sp.get('sort') || ''} onChange={(e) => setSort(e.target.value)}>
            <option value="">{t.sortNewest}</option><option value="price_asc">{t.sortPriceAsc}</option><option value="price_desc">{t.sortPriceDesc}</option>
          </select>
        </div>
      </div>
      {state.loading && !state.data ? <CardSkeletons /> : state.error ? <ErrorState error={state.error} onRetry={state.reload} />
        : state.data.items.length === 0 ? <EmptyState icon="search" title={t.noResults} text={t.noResultsHint} />
          : (
            <div style={{ opacity: state.loading ? .6 : 1, transition: 'opacity .15s' }}>
              <div className="grid">{state.data.items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
              <Pagination page={page} pages={pages} onChange={goPage} />
            </div>
          )}
    </section>
  );
}
