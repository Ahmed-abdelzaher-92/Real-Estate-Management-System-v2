import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../services';
import { getToken, setToken } from '../services/http';
import { favoriteApi } from '../services';

const Auth = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const [booted, setBooted] = useState(false);
  const [favs, setFavs] = useState(() => new Set());

  const loadFavs = useCallback(async (u) => {
    if (u?.role !== 'client') { setFavs(new Set()); return; }
    try { setFavs(new Set((await favoriteApi.list()).ids)); } catch { /* non-critical */ }
  }, []);

  useEffect(() => {
    (async () => {
      if (getToken()) {
        try { const u = await authApi.me(); setUserState(u); loadFavs(u); } catch { setToken(null); }
      }
      setBooted(true);
    })();
  }, [loadFavs]);

  const logout = useCallback(() => { setToken(null); setUserState(null); setFavs(new Set()); }, []);
  useEffect(() => {
    window.addEventListener('rems:unauthorized', logout);
    return () => window.removeEventListener('rems:unauthorized', logout);
  }, [logout]);

  const value = useMemo(() => ({
    user, booted, favs,
    signIn: (u, token) => { setToken(token); setUserState(u); loadFavs(u); },
    updateUser: (u) => setUserState(u),
    logout,
    toggleFav: async (id) => {
      const on = favs.has(id);
      setFavs((s) => { const n = new Set(s); on ? n.delete(id) : n.add(id); return n; });
      try { on ? await favoriteApi.remove(id) : await favoriteApi.add(id); }
      catch (e) { setFavs((s) => { const n = new Set(s); on ? n.add(id) : n.delete(id); return n; }); throw e; }
      return !on;
    },
  }), [user, booted, favs, logout, loadFavs]);

  return <Auth.Provider value={value}>{children}</Auth.Provider>;
}

export const useAuth = () => useContext(Auth);
