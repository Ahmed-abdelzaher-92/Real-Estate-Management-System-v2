import React from 'react';
import { Link } from 'react-router-dom';
import { favoriteApi } from '../../services';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { PropertyCard, CardSkeletons } from '../../components/PropertyCard';
import { ErrorState, EmptyState, PageHeader } from '../../components/ui/Display';

export default function Favorites() {
  const { t } = useUI();
  const { favs } = useAuth();
  const state = useAsync(() => favoriteApi.list(), []);
  // Un-favouriting a card removes it from the list right away (favs comes from the shared auth store).
  const items = (state.data?.items || []).filter((p) => favs.has(p.id));
  return (
    <section className="section" style={{ marginTop: 24 }}>
      <PageHeader title={t.favorites} sub={t.favoritesSub} />
      {state.loading && !state.data ? <CardSkeletons n={3} /> : state.error ? <ErrorState error={state.error} onRetry={state.reload} />
        : items.length === 0 ? <EmptyState icon="heart" title={t.noFavorites} text={t.noFavoritesHint} action={<Link className="btn btn-gold btn-sm" to="/search">{t.browseAll}</Link>} />
          : <div className="grid">{items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>}
    </section>
  );
}
