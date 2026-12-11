import React, { useState } from 'react';
import { authApi } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { useBusy } from '../../hooks/useAsync';
import { Button, Input, Select } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/Display';
import { validate, v } from '../../utils/validators';
import { initial } from '../../utils/format';

export default function Profile() {
  const { t, toast, errMsg } = useUI();
  const { user, updateUser } = useAuth();
  const [f, setF] = useState({ full_name: user.full_name, phone: user.phone, national_id: user.national_id || '', address: user.address || '' });
  const [errs, setErrs] = useState({});
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const [prefs, setPrefs] = useState({
    preferred_location: user.preferred_location || '',
    preferred_type: user.preferred_type || '',
    budget_max: user.budget_max ?? '',
  });
  const [perrs, setPerrs] = useState({});
  const tr = (o) => Object.fromEntries(Object.entries(o).map(([k, key]) => [k, t[key] || key]));

  const [saveProfile, saving] = useBusy(async (e) => {
    e.preventDefault();
    const ve = validate(f, { full_name: [v.required], phone: [v.phone], national_id: [v.nationalId] });
    setErrs(tr(ve));
    if (Object.keys(ve).length) return;
    try { updateUser(await authApi.updateMe(f)); toast.success(t.updated); }
    catch (err) { toast.error(errMsg(err)); setErrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message]))); }
  });
  const [savePw, savingPw] = useBusy(async (e) => {
    e.preventDefault();
    const ve = validate(pw, { current_password: [v.required], new_password: [v.password] });
    if (!ve.new_password && pw.new_password !== pw.confirm) ve.confirm = 'vConfirm';
    setPerrs(tr(ve));
    if (Object.keys(ve).length) return;
    try { await authApi.changePassword(pw); toast.success(t.passwordChanged); setPw({ current_password: '', new_password: '', confirm: '' }); }
    catch (err) { setPerrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message]))); toast.error(errMsg(err)); }
  });
  const [savePrefs, savingPrefs] = useBusy(async (e) => {
    e.preventDefault();
    try {
      updateUser(await authApi.updateMe({ ...prefs, budget_max: prefs.budget_max === '' ? '' : Number(prefs.budget_max) }));
      toast.success(t.prefsSaved);
    } catch (err) { toast.error(errMsg(err)); }
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setP = (k) => (e) => setPrefs({ ...prefs, [k]: e.target.value });
  const roleLabel = { client: t.roleClient, agent: t.roleAgent, admin: t.roleAdmin }[user.role];
  return (
    <section className={user.role === 'client' ? 'section' : ''} style={user.role === 'client' ? { marginTop: 24 } : undefined}>
      <PageHeader title={t.profile} sub={t.profileSub} />
      <div className="two-col" style={{ alignItems: 'start' }}>
        <div className="panel panel-pad">
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 18 }}>
            <span className="avatar" style={{ width: 56, height: 56, fontSize: '1.4rem' }}>{initial(user.full_name)}</span>
            <div><b style={{ fontSize: '1.1rem' }}>{user.full_name}</b><div className="muted" dir="ltr" style={{ textAlign: 'start' }}>{user.email}</div><span className="pill role"><span className="dot" />{roleLabel}</span></div>
          </div>
          <form onSubmit={saveProfile} noValidate style={{ display: 'grid', gap: 14 }}>
            <Input id="pf-name" label={t.fullName} value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
            <Input id="pf-phone" label={t.phone} inputMode="numeric" dir="ltr" value={f.phone} onChange={set('phone')} error={errs.phone} />
            <Input id="pf-nid" label={t.nationalId} inputMode="numeric" dir="ltr" value={f.national_id} onChange={set('national_id')} error={errs.national_id} />
            <Input id="pf-addr" label={t.address} value={f.address} onChange={set('address')} error={errs.address} />
            <div><Button variant="gold" type="submit" busy={saving}>{t.save}</Button></div>
          </form>
        </div>
        <div className="panel panel-pad">
          <h3 className="title">{t.changePassword}</h3>
          <form onSubmit={savePw} noValidate style={{ display: 'grid', gap: 14 }}>
            <Input id="pw-cur" type="password" label={t.currentPassword} autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} error={perrs.current_password} />
            <Input id="pw-new" type="password" label={t.newPassword} autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} error={perrs.new_password} help={t.passwordHelp} />
            <Input id="pw-conf" type="password" label={t.confirmPassword} autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={perrs.confirm} />
            <div><Button variant="navy" type="submit" busy={savingPw}>{t.changePassword}</Button></div>
          </form>
        </div>
      </div>
      {user.role === 'client' && (
        <div className="panel panel-pad" style={{ marginTop: 18, maxWidth: 560 }}>
          <h3 className="title">{t.prefsTitle}</h3>
          <p className="muted" style={{ marginBottom: 14 }}>{t.recommendedSub}</p>
          <form onSubmit={savePrefs} noValidate style={{ display: 'grid', gap: 14 }}>
            <Input id="pf-loc" label={t.prefLocation} value={prefs.preferred_location} onChange={setP('preferred_location')} help={t.locationPh} />
            <Select id="pf-type" label={t.prefType} value={prefs.preferred_type} onChange={setP('preferred_type')}
              options={[['', t.anyType], ['apartment', t.t_apartment], ['duplex', t.t_duplex], ['studio', t.t_studio], ['villa', t.t_villa]]} />
            <Input id="pf-budget" label={`${t.prefBudget} (${t.egp})`} inputMode="decimal" value={prefs.budget_max} onChange={setP('budget_max')} />
            <div><Button variant="navy" type="submit" busy={savingPrefs}>{t.save}</Button></div>
          </form>
        </div>
      )}
    </section>
  );
}
