import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { notifApi } from '../services';
import { Icon } from './ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';

/** Bell with an unread badge. Opening the site also triggers the installment-reminder sweep on the server. */
export function NotifBell({ base = '' }) {
  const { user } = useAuth();
  const { t, fmtNum } = useUI();
  const loc = useLocation();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    notifApi.list().then((d) => live && setUnread(d.unread)).catch(() => {});
    return () => { live = false; };
  }, [user, loc.pathname]);
  if (!user) return null;
  return (
    <Link to={`${base}/notifications`} className="btn btn-ghost btn-sm btn-icon bell" aria-label={`${t.notifications}${unread ? ` (${unread})` : ''}`}>
      <Icon name="bell" size={20} />
      {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : fmtNum(unread)}</span>}
    </Link>
  );
}
