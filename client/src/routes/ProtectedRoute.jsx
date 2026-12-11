import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loading } from '../components/ui/Display';

/** Role guard: not signed in -> /login (remembers where you were); wrong role -> your own home. */
export function ProtectedRoute({ roles }) {
  const { user, booted } = useAuth();
  const loc = useLocation();
  if (!booted) return <Loading height={300} />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

export const homeFor = (role) => (role === 'agent' ? '/agent' : role === 'admin' ? '/admin' : '/');
