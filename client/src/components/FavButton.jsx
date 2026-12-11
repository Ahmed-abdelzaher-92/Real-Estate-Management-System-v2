import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';

export function FavButton({ id, inline }) {
  const { user, favs, toggleFav } = useAuth();
  const { t, toast, errMsg } = useUI();
  const nav = useNavigate();
  if (user && user.role !== 'client') return null;
  const on = favs.has(id);
  const click = async (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!user) { toast.error(t.loginFirstFav); nav('/login'); return; }
    try { const now = await toggleFav(id); toast.success(now ? t.favAdded : t.favRemoved); }
    catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <button type="button" className={`fav-btn${on ? ' on' : ''}${inline ? ' inline' : ''}`} onClick={click}
      aria-pressed={on} aria-label={on ? t.removeFav : t.addFav}>
      <Icon name={on ? 'heartFill' : 'heart'} size={20} />
    </button>
  );
}
