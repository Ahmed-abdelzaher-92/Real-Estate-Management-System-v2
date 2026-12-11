import React from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { StatusBadge } from './ui/Display';
import { FavButton } from './FavButton';
import { useUI } from '../context/UIContext';

export function PropertyCard({ p }) {
  const { t, fmtEGP, fmtNum } = useUI();
  return (
    <div className="card card-wrap">
      <FavButton id={p.id} />
      <Link to={`/properties/${p.id}`} className="stretch" aria-label={p.title}>
        <div className="thumb">
          {p.cover_image ? <img src={p.cover_image} alt="" loading="lazy" /> : <div className="skeleton" style={{ height: '100%', borderRadius: 0 }} />}
          <StatusBadge status={p.status} className="badge" />
          <span className="price-chip">{fmtEGP(p.price)}</span>
        </div>
        <div className="body">
          <h3>{p.title}</h3>
          <span className="loc"><Icon name="pin" size={16} /><span>{p.location}</span></span>
          <span className="specs">
            {p.bedrooms ? <span title={t.beds}><Icon name="bed" size={16} /> {fmtNum(p.bedrooms)}</span> : null}
            {p.bathrooms ? <span title={t.baths}><Icon name="bath" size={16} /> {fmtNum(p.bathrooms)}</span> : null}
            {p.area_m2 ? <span title={t.areaLabel}><Icon name="area" size={16} /> {fmtNum(p.area_m2)} {t.area}</span> : null}
          </span>
        </div>
      </Link>
    </div>
  );
}

export function CardSkeletons({ n = 6 }) {
  return <div className="grid" aria-busy="true">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" style={{ height: 320 }} />)}</div>;
}
