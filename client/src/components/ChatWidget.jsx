import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './ui/Icon';
import { useUI } from '../context/UIContext';
import { propertyApi, inquiryApi } from '../services';
import { useAuth } from '../context/AuthContext';
import { FALLBACK, INTENTS, QUICK, match } from '../chatbot/knowledge';

/** Floating FAQ assistant. Rule-based, bilingual, works offline (no AI service). */
export function ChatWidget() {
  const { t, lang, fmtNum, toast } = useUI();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState([]);
  const [typing, setTyping] = useState(false);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const L = lang === 'ar' ? 'ar' : 'en';

  useEffect(() => { // greeting once per language
    setMsgs([{ from: 'bot', ...INTENTS[0][L], id: 'g' }]);
  }, [L]);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [msgs, typing, open]);
  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const reply = async (userText, forced) => {
    const { intent, place } = forced ? { intent: INTENTS.find((i) => i.id === forced), place: null } : match(userText);
    let bot;
    if (intent?.dynamic === 'count') {
      try {
        const d = await propertyApi.list({ status: 'available', pageSize: 1 });
        bot = { text: L === 'ar' ? `فيه حالياً ${fmtNum(d.total)} عقار متاح.` : `There are ${fmtNum(d.total)} available properties right now.`, links: [{ to: '/search', label: t.browseAll }] };
      } catch { bot = FALLBACK[L]; }
    } else if (place && (!intent || intent.id === 'search')) {
      const base = INTENTS.find((i) => i.id === 'search')[L];
      bot = { text: L === 'ar' ? `دي نتائج العقارات في ${place.words[0]}. ${base.text}` : `Here are the properties in ${place.q}. ${base.text}`, links: [{ to: `/search?location=${encodeURIComponent(place.q)}`, label: L === 'ar' ? `عقارات ${place.words[0]}` : `Properties in ${place.q}` }, ...base.links] };
    } else bot = intent ? intent[L] : FALLBACK[L];
    setTyping(true);
    await new Promise((r) => setTimeout(r, 350));
    setTyping(false);
    setMsgs((m) => [...m, { from: 'bot', ...bot, id: `b${Date.now()}` }]);
  };
  const askAgent = async () => {
    const question = (text.trim() || [...msgs].reverse().find((m) => m.from === 'me')?.text || '').trim();
    if (!question) return;
    if (!user || user.role !== 'client') {
      setMsgs((m) => [...m, { from: 'bot', text: t.chatLoginToAsk, id: `b${Date.now()}`, links: [{ to: '/login', label: t.login }] }]);
      return;
    }
    try {
      await inquiryApi.create({ message: question });
      setText('');
      toast.success(t.chatAgentSent);
      setMsgs((m) => [...m, { from: 'bot', text: t.chatAgentSent, id: `b${Date.now()}` }]);
    } catch { setMsgs((m) => [...m, { from: 'bot', text: FALLBACK[L].text, id: `b${Date.now()}` }]); }
  };
  const send = (userText, forced) => {
    const v = (userText ?? text).trim();
    if (!v) return;
    setMsgs((m) => [...m, { from: 'me', text: v, id: `u${Date.now()}` }]);
    setText('');
    reply(v, forced);
  };

  return (
    <>
      {!open && (
        <button className="chat-fab" onClick={() => setOpen(true)} aria-label={t.chatOpen} aria-haspopup="dialog">
          <Icon name="chat" size={24} />
        </button>
      )}
      {open && (
        <section className="chat-panel" role="dialog" aria-label={t.chatTitle}>
          <header className="chat-head">
            <span className="chat-av"><Icon name="chat" size={18} /></span>
            <div><b>{t.chatTitle}</b><small>{t.chatSub}</small></div>
            <button className="chat-x" onClick={() => setOpen(false)} aria-label={t.close}><Icon name="close" size={18} /></button>
          </header>
          <div className="chat-log" ref={logRef} role="log" aria-live="polite">
            {msgs.map((m) => (
              <div key={m.id} className={`chat-msg ${m.from}`}>
                <p>{m.text}</p>
                {m.links && <div className="chat-links">{m.links.map((l) => <Link key={l.to + l.label} to={l.to} onClick={() => setOpen(false)}>{l.label}</Link>)}</div>}
              </div>
            ))}
            {typing && <div className="chat-msg bot"><p className="chat-dots" aria-label={t.loading}><i /><i /><i /></p></div>}
          </div>
          <div className="chat-quick">
            {QUICK.map((q) => <button key={q.id} type="button" onClick={() => send(q[L], q.id)}>{q[L]}</button>)}
          </div>
          <div className="chat-ask"><button type="button" onClick={askAgent}><Icon name="mail" size={16} /> {t.chatSendAgent}</button></div>
          <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label htmlFor="chat-in" className="sr-only">{t.chatPlaceholder}</label>
            <input id="chat-in" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.chatPlaceholder} maxLength={200} autoComplete="off" />
            <button type="submit" className="chat-send" aria-label={t.send} disabled={!text.trim()}><Icon name="send" size={18} className="icon-flip" /></button>
          </form>
        </section>
      )}
    </>
  );
}
