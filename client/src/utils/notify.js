import { fmtDate, fmtVisit } from './format';

/** Turn a stored notification into one readable sentence in the active language. */
export function notifText(n, t, lang, fmtEGP) {
  const d = n.data || {};
  const f = t['n_' + n.type];
  if (!f) return n.type;
  return f({
    ...d,
    visit_at_label: fmtVisit(d.visit_at, lang),
    due_label: fmtDate(d.due_date, lang),
    amount_label: d.amount != null ? fmtEGP(d.amount) : '',
  });
}
