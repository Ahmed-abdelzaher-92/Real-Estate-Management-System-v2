import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { propertyApi, insightApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { SearchBar } from '../../components/SearchBar';
import { PropertyCard, CardSkeletons } from '../../components/PropertyCard';
import { ErrorState, EmptyState } from '../../components/ui/Display';
import { Icon } from '../../components/ui/Icon';

export default function Home() {
  const { t, toast, fmtNum } = useUI();
  const { user } = useAuth();
  const state = useAsync(() => propertyApi.list({ status: 'available', pageSize: 6 }), []);
  const recs = useAsync(() => (user?.role === 'client' ? insightApi.recommendations() : Promise.resolve(null)), [user?.role]);
  useEffect(() => {
    if (user && sessionStorage.getItem('rems_greeted') !== String(user.id)) {
      sessionStorage.setItem('rems_greeted', String(user.id));
      toast.success(t.welcomeToast(user.full_name.split(' ')[0]));
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <header className="hero" style={{ '--hero-img': 'url(/seed-media/hero.jpg)' }}>
        <div className="inner">
          <span className="eyebrow"><Icon name="shield" size={16} /> {t.heroBadge}</span>
          <h1>{t.heroTitle}</h1>
          <p>{t.heroSub}</p>
          {state.data && (
            <div className="hero-stats">
              <div><b>{fmtNum(state.data.total)}</b><span>{t.statAvailable}</span></div>
              <div><b>{fmtNum(3)}</b><span>{t.heroRoles}</span></div>
              <div><b>AR / EN</b><span>{t.heroLangs}</span></div>
            </div>
          )}
        </div>
      </header>
      <div className="home-wrap"><SearchBar /></div>
      <section className="section">
        <div className="section-head">
          <h2>{t.featured}</h2>
          <Link className="btn btn-ghost btn-sm" to="/search">{t.browseAll} <Icon name="chevR" size={16} /></Link>
        </div>
        {state.loading && !state.data ? <CardSkeletons /> : state.error ? <ErrorState error={state.error} onRetry={state.reload} />
          : state.data.items.length === 0 ? <EmptyState icon="building" title={t.noResults} text={t.noResultsHint} />
            : <div className="grid">{state.data.items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>}
      </section>
      {user?.role === 'client' && recs.data?.items?.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t.recommended}</h2>
            <span className="muted">{t.recommendedSub}{recs.data.has_preferences ? '' : ` — ${t.setPrefs}`}</span>
          </div>
          <div className="grid">{recs.data.items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
        </section>
      )}
      <section className="section">
        <div className="features">
          {[['search', 'feat1t', 'feat1d'], ['shield', 'feat2t', 'feat2d'], ['receipt', 'feat3t', 'feat3d']].map(([ic, a, b]) => (
            <div className="feature" key={a}><span className="f-icon"><Icon name={ic} size={24} /></span><h3>{t[a]}</h3><p>{t[b]}</p></div>
          ))}
        </div>
      </section>
    </>
  );
}
