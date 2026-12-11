import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STR } from '../i18n';
import { Icon } from '../components/ui/Icon';

const UI = createContext(null);
let toastSeq = 0;

export function UIProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('rems_lang') || 'en');
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('rems_lang', lang);
  }, [lang]);

  const dismiss = useCallback((id) => setToasts((l) => l.filter((x) => x.id !== id)), []);
  const push = useCallback((message, type) => {
    const id = ++toastSeq;
    setToasts((l) => [...l.slice(-3), { id, message, type }]);
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3800);
  }, [dismiss]);

  const t = STR[lang];
  const value = useMemo(() => ({
    t, lang, setLang,
    toast: { success: (m) => push(m, 'success'), error: (m) => push(m, 'error') },
    fmtEGP: (n) => `${t.egp} ${Number(n || 0).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}`,
    fmtNum: (n) => Number(n || 0).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US'),
    /** Translate an API error into the active language. */
    errMsg: (e) => (e && (t['err_' + e.code] || (e.code === 'UNKNOWN' ? '' : '') || e.message)) || t.err_INTERNAL,
  }), [lang, push]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <UI.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite" role="status">
        {toasts.map((x) => (
          <div key={x.id} className={`toast ${x.type}`}>
            <span className="tick"><Icon name={x.type === 'error' ? 'alert' : 'check'} size={16} /></span>
            <span className="msg">{x.message}</span>
            <button aria-label={t.close} onClick={() => dismiss(x.id)}><Icon name="close" size={16} /></button>
          </div>
        ))}
      </div>
    </UI.Provider>
  );
}

export const useUI = () => useContext(UI);
