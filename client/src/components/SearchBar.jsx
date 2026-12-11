import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { Button, Input, Select } from './ui/Field';
import { useUI } from '../context/UIContext';

/** Search filters. On /search it updates the URL; on the home page it navigates to /search. flat = no hero overlap. */
export function SearchBar({ flat }) {
  const { t } = useUI();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [f, setF] = useState({
    location: sp.get('location') || '', type: sp.get('type') || '',
    minPrice: sp.get('minPrice') || '', maxPrice: sp.get('maxPrice') || '',
    minBeds: sp.get('minBeds') || '', status: sp.get('status') || '', sort: sp.get('sort') || '',
  });
  const [err, setErr] = useState('');
  const [more, setMore] = useState(Boolean(sp.get('minBeds') || sp.get('status') || sp.get('sort')));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (e) => {
    e.preventDefault();
    if (f.minPrice && f.maxPrice && Number(f.minPrice) > Number(f.maxPrice)) { setErr(t.vPriceRange); return; }
    setErr('');
    nav(`/search?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`);
  };
  const reset = () => { setF({ location: '', type: '', minPrice: '', maxPrice: '', minBeds: '', status: '', sort: '' }); setErr(''); nav('/search'); };
  const types = [['', t.anyType], ['apartment', t.t_apartment], ['duplex', t.t_duplex], ['studio', t.t_studio], ['villa', t.t_villa]];
  return (
    <form className={`search-card${flat ? ' flat' : ''}`} onSubmit={go} role="search" aria-label={t.search} noValidate>
      <Input id="f-loc" label={t.locationOrName} placeholder={t.locationPh} value={f.location} onChange={set('location')} />
      <Select id="f-type" label={t.type} value={f.type} onChange={set('type')} options={types} />
      <Input id="f-min" label={t.minPrice} inputMode="numeric" placeholder={t.egp} value={f.minPrice} onChange={set('minPrice')} />
      <Input id="f-max" label={t.maxPrice} inputMode="numeric" placeholder={t.egp} value={f.maxPrice} onChange={set('maxPrice')} error={err} />
      <Button variant="gold" type="submit"><Icon name="search" /> {t.searchBtn}</Button>
      {more && (
        <div className="more">
          <Select id="f-beds" label={t.minBeds} value={f.minBeds} onChange={set('minBeds')} options={[['', t.any], ['1', '1+'], ['2', '2+'], ['3', '3+'], ['4', '4+']]} />
          <Select id="f-status" label={t.status} value={f.status} onChange={set('status')} options={[['', t.available], ['all', t.allStatuses], ['reserved', t.reserved], ['rented', t.rented], ['sold', t.sold]]} />
          <Select id="f-sort" label={t.sortBy} value={f.sort} onChange={set('sort')} options={[['', t.sortNewest], ['price_asc', t.sortPriceAsc], ['price_desc', t.sortPriceDesc]]} />
        </div>
      )}
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMore(!more)} aria-expanded={more}><Icon name="filter" size={16} /> {more ? t.fewerFilters : t.moreFilters}</button>
        {(sp.toString() || f.location) && <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>{t.clearFilters}</button>}
      </div>
    </form>
  );
}
