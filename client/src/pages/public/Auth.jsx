import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { useBusy } from '../../hooks/useAsync';
import { Button, Input } from '../../components/ui/Field';
import { validate, v } from '../../utils/validators';
import { homeFor } from '../../routes/ProtectedRoute';

const DEMOS = [['Admin', 'admin@rems.app', 'Admin@123'], ['Agent', 'mona@rems.app', 'Agent@123'], ['Client', 'ahmed@example.com', 'Client@123']];
// Demo credentials are shown only when the API reports the local demo database (never on production MySQL).
export function Login({ demo }) {
  const { t, toast, errMsg } = useUI();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: '', password: '' });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState('');
  const [submit, busy] = useBusy(async (e) => {
    e.preventDefault(); setError('');
    const ve = validate(f, { email: [v.email], password: [v.required] });
    setErrs(ve);
    if (Object.keys(ve).length) return;
    try {
      const d = await authApi.login(f);
      signIn(d.user, d.token);
      toast.success(t.welcomeToast(d.user.full_name.split(' ')[0]));
      const from = loc.state?.from;
      nav(d.user.role === 'client' && from ? from : homeFor(d.user.role), { replace: true });
    } catch (err) { setError(errMsg(err)); }
  });
  return (
    <div className="auth-wrap">
      <div className="panel panel-pad">
        <h1>{t.loginTitle}</h1>
        <p className="muted">{t.loginSub}</p>
        {error && <div className="alert err" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          <Input id="l-email" type="email" label={t.email} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errs.email && t[errs.email]} />
          <Input id="l-pass" type="password" label={t.password} autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} error={errs.password && t[errs.password]} />
          <Button variant="gold" type="submit" className="btn-block" busy={busy}>{t.login}</Button>
        </form>
        <p className="swap"><Link to="/register" style={{ fontWeight: 700 }}>{t.needAccount}</Link></p>
        {demo && (
          <div className="demo">
            <b>{t.demoTitle}</b>
            {DEMOS.map(([r, e, p]) => <button key={r} type="button" onClick={() => setF({ email: e, password: p })}>{r}: <code>{e} / {p}</code></button>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Register() {
  const { t, errMsg, toast } = useUI();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ full_name: '', email: '', phone: '', password: '', national_id: '', address: '' });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [submit, busy] = useBusy(async (e) => {
    e.preventDefault(); setError('');
    const ve = validate(f, { full_name: [v.required], email: [v.email], phone: [v.phone], password: [v.password], national_id: [v.nationalId] });
    const msgs = Object.fromEntries(Object.entries(ve).map(([k, key]) => [k, t[key]]));
    setErrs(msgs);
    if (Object.keys(ve).length) return;
    try {
      const d = await authApi.register(f);
      signIn(d.user, d.token);
      toast.success(t.accountCreated);
      nav('/', { replace: true });
    } catch (err) {
      setError(errMsg(err));
      setErrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message])));
    }
  });
  return (
    <div className="auth-wrap">
      <div className="panel panel-pad">
        <h1>{t.signupTitle}</h1>
        <p className="muted">{t.signupSub}</p>
        {error && <div className="alert err" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          <Input id="r-name" label={t.fullName} required autoComplete="name" value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
          <Input id="r-email" type="email" label={t.email} required autoComplete="email" value={f.email} onChange={set('email')} error={errs.email} />
          <Input id="r-phone" label={t.phone} required inputMode="numeric" autoComplete="tel" value={f.phone} onChange={set('phone')} error={errs.phone} help={t.phoneHelp} dir="ltr" />
          <Input id="r-pass" type="password" label={t.password} required autoComplete="new-password" value={f.password} onChange={set('password')} error={errs.password} help={t.passwordHelp} />
          <Input id="r-nid" label={t.nationalId} inputMode="numeric" value={f.national_id} onChange={set('national_id')} error={errs.national_id} help={t.optional} dir="ltr" />
          <Input id="r-addr" label={t.address} autoComplete="street-address" value={f.address} onChange={set('address')} help={t.optional} />
          <Button variant="gold" type="submit" className="btn-block" busy={busy}>{t.signup}</Button>
        </form>
        <p className="swap"><Link to="/login" style={{ fontWeight: 700 }}>{t.haveAccount}</Link></p>
      </div>
    </div>
  );
}
