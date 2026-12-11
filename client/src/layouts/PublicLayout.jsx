import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { NotifBell } from '../components/NotifBell';
import { ChatWidget } from '../components/ChatWidget';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';

function TopNav() {
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useUI();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);
  const out = () => { logout(); nav('/'); };
  const items = [
    ['/', t.home, true],
    ['/search', t.search],
    ...(user?.role === 'client' ? [['/favorites', t.favorites], ['/requests', t.myRequests], ['/visits', t.myVisits], ['/payments', t.payments]] : []),
    ...(user?.role === 'agent' ? [['/agent', t.dashboard]] : []),
    ...(user?.role === 'admin' ? [['/admin', t.dashboard]] : []),
  ];
  return (
    <header className="topnav">
      <div className="bar">
        <Link to="/" className="brand">
          <img src="/logo.svg" alt="" />
          <span><b>REMS</b><small>{t.tagline}</small></span>
        </Link>
        <nav className="links" aria-label={t.mainNav}>
          {items.map(([to, label, end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}
        </nav>
        <div className="actions">
          <button className="btn btn-ghost btn-sm desk" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t.switchLang}><Icon name="globe" size={16} /> {t.langBtn}</button>
          {user ? (
            <>
              <NotifBell />
              <Link className="btn btn-ghost btn-sm desk" to="/profile"><Icon name="user" size={16} /> {user.full_name.split(' ')[0]}</Link>
              <button className="btn btn-ghost btn-sm desk" onClick={out}>{t.logout}</button>
            </>
          ) : (
            <>
              <Link className="btn btn-ghost btn-sm desk" to="/login">{t.login}</Link>
              <Link className="btn btn-navy btn-sm desk" to="/register">{t.signup}</Link>
            </>
          )}
          <button className="btn btn-ghost btn-sm btn-icon menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t.menu}><Icon name={open ? 'close' : 'menu'} size={22} /></button>
        </div>
      </div>
      {open && (
        <nav className="drawer" aria-label={t.mainNav}>
          {items.map(([to, label, end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}
          {user && <NavLink to="/profile"><Icon name="user" /> {t.profile}</NavLink>}
          <button className="link" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Icon name="globe" /> {t.langBtn}</button>
          {user ? <button className="link" onClick={out}><Icon name="logout" /> {t.logout}</button>
            : <><NavLink to="/login">{t.login}</NavLink><NavLink to="/register">{t.signup}</NavLink></>}
        </nav>
      )}
    </header>
  );
}

export function PublicLayout() {
  const { t } = useUI();
  return (
    <>
      <a href="#content" className="skip-link">{t.skipToContent}</a>
      <TopNav />
      <main id="content"><Outlet /></main>
      <ChatWidget />
      <footer className="site-footer"><b>REMS</b> · {t.tagline} · Tanta, Egypt</footer>
    </>
  );
}
