/**
 * Visit booking (client asks, admin approves, agent confirms attendance), in-app notifications
 * (visit events, payment received, installment reminders) and payment receipts.
 * Installed from app.js like excel.js. Everything here is additive.
 */
'use strict';

function install(app, { authRequired, requireRole, err, db, audit, now }) {
  const num = (v) => (v === null || v === undefined ? 0 : Number(v));
  const pad = (n) => String(n).padStart(2, '0');
  // Wall-clock time in Egypt, "YYYY-MM-DDTHH:mm" (visit times are stored as the wall time the client picked).
  const cairoParts = () => {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const o = {}; for (const p of f.formatToParts(new Date())) o[p.type] = p.value;
    return o;
  };
  const cairoNow = () => { const o = cairoParts(); return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`; };
  const cairoToday = () => cairoNow().slice(0, 10);
  // DATE columns come back as Date objects on MySQL and as strings on SQLite.
  const ymd = (v) => (v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` : String(v).slice(0, 10));
  const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);

  async function notify(userId, type, refId, data) {
    try {
      if (refId !== null && refId !== undefined) {
        const dup = await db.get('SELECT id FROM notifications WHERE user_id = ? AND type = ? AND ref_id = ?', [userId, type, refId]);
        if (dup) return false;
      }
      await db.run('INSERT INTO notifications (user_id, type, ref_id, data, is_read, created_at) VALUES (?,?,?,?,0,?)',
        [userId, type, refId ?? null, JSON.stringify(data || {}), now()]);
      return true;
    } catch (e) { console.error('[notify]', e.message); return false; }
  }
  const notifyAdmins = async (type, refId, data) => {
    const admins = await db.all("SELECT id FROM users WHERE role = 'admin' AND is_active = 1", []);
    for (const a of admins) await notify(a.id, type, refId, data);
  };

  /* ------------------------------- visits ------------------------------- */

  const VISIT_SELECT = `
    SELECT v.id, v.property_id, v.client_id, v.agent_id, v.visit_at, v.note, v.state, v.decision_note, v.decided_at, v.created_at,
      p.title AS property_title, p.location AS property_location, c.full_name AS client_name, c.phone AS client_phone, a.full_name AS agent_name
    FROM visits v JOIN properties p ON p.id = v.property_id JOIN users c ON c.id = v.client_id JOIN users a ON a.id = v.agent_id`;

  app.post('/api/visits', authRequired, requireRole('client'), async (req, res) => {
    const { propertyId, visitAt, note } = req.body || {};
    const d = [];
    if (!propertyId) d.push({ field: 'propertyId', message: 'propertyId is required.' });
    const at = String(visitAt || '');
    const okShape = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) && !Number.isNaN(Date.parse(at + ':00Z'));
    if (!okShape) d.push({ field: 'visitAt', message: 'Choose a valid date and time.' });
    else if (at <= cairoNow()) d.push({ field: 'visitAt', message: 'The visit time must be in the future.' });
    else if (dayDiff(at.slice(0, 10), cairoToday()) > 90) d.push({ field: 'visitAt', message: 'Visits can be booked up to 90 days ahead.' });
    if (note && String(note).length > 300) d.push({ field: 'note', message: 'Note max 300 characters.' });
    if (d.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', d);
    const p = await db.get('SELECT id, title, agent_id, status FROM properties WHERE id = ?', [propertyId]);
    if (!p) return err(res, 404, 'NOT_FOUND', 'Property not found.');
    if (p.status !== 'available') return err(res, 409, 'PROPERTY_UNAVAILABLE', 'This property is not available.');
    const open = await db.get("SELECT id FROM visits WHERE client_id = ? AND property_id = ? AND state IN ('pending','approved')", [req.user.id, p.id]);
    if (open) return err(res, 409, 'DUPLICATE_VISIT', 'You already have an open visit request for this property.');
    const { insertId } = await db.run('INSERT INTO visits (property_id, client_id, agent_id, visit_at, note, state, created_at) VALUES (?,?,?,?,?,?,?)',
      [p.id, req.user.id, p.agent_id, at, note ? String(note).trim() : null, 'pending', now()]);
    await audit(req.user.id, 'visit:request', 'visit', insertId);
    const info = { property_title: p.title, visit_at: at, client_name: req.user.name };
    await notify(p.agent_id, 'visit_requested', insertId, info);
    await notifyAdmins('visit_requested', insertId, info);
    res.status(201).json({ id: insertId, state: 'pending', visitAt: at });
  });

  app.get('/api/visits', authRequired, async (req, res) => {
    const w = req.user.role === 'client' ? ' WHERE v.client_id = ?' : req.user.role === 'agent' ? ' WHERE v.agent_id = ?' : '';
    const params = req.user.role === 'admin' ? [] : [req.user.id];
    res.json(await db.all(`${VISIT_SELECT}${w} ORDER BY v.created_at DESC, v.id DESC`, params));
  });

  app.patch('/api/visits/:id/decision', authRequired, requireRole('admin'), async (req, res) => {
    const { decision, note } = req.body || {};
    if (!['approved', 'rejected'].includes(decision)) return err(res, 400, 'VALIDATION_ERROR', "Decision must be 'approved' or 'rejected'.");
    const v = await db.get(`${VISIT_SELECT} WHERE v.id = ?`, [req.params.id]);
    if (!v) return err(res, 404, 'NOT_FOUND', 'Visit not found.');
    if (v.state !== 'pending') return err(res, 409, 'INVALID_STATUS', 'This visit was already handled.');
    await db.run('UPDATE visits SET state = ?, decision_note = ?, decided_by = ?, decided_at = ? WHERE id = ?',
      [decision, note ? String(note).trim().slice(0, 300) : null, req.user.id, now(), v.id]);
    await audit(req.user.id, 'visit:' + decision, 'visit', v.id);
    const info = { property_title: v.property_title, visit_at: v.visit_at, note: note ? String(note).trim().slice(0, 300) : '' };
    await notify(v.client_id, decision === 'approved' ? 'visit_approved' : 'visit_rejected', v.id, info);
    await notify(v.agent_id, decision === 'approved' ? 'visit_approved' : 'visit_rejected', v.id, { ...info, client_name: v.client_name });
    res.json({ id: v.id, state: decision });
  });

  app.patch('/api/visits/:id/cancel', authRequired, requireRole('client'), async (req, res) => {
    const v = await db.get(`${VISIT_SELECT} WHERE v.id = ?`, [req.params.id]);
    if (!v || v.client_id !== req.user.id) return err(res, 404, 'NOT_FOUND', 'Visit not found.');
    if (!['pending', 'approved'].includes(v.state)) return err(res, 409, 'INVALID_STATUS', 'This visit can no longer be cancelled.');
    await db.run("UPDATE visits SET state = 'cancelled' WHERE id = ?", [v.id]);
    await audit(req.user.id, 'visit:cancelled', 'visit', v.id);
    await notify(v.agent_id, 'visit_cancelled', v.id, { property_title: v.property_title, visit_at: v.visit_at, client_name: v.client_name });
    res.json({ id: v.id, state: 'cancelled' });
  });

  app.patch('/api/visits/:id/attended', authRequired, requireRole('agent'), async (req, res) => {
    const v = await db.get(`${VISIT_SELECT} WHERE v.id = ?`, [req.params.id]);
    if (!v) return err(res, 404, 'NOT_FOUND', 'Visit not found.');
    if (v.agent_id !== req.user.id) return err(res, 403, 'FORBIDDEN', 'This visit belongs to another agent.');
    if (v.state !== 'approved') return err(res, 409, 'INVALID_STATUS', 'Only an approved visit can be marked as attended.');
    await db.run("UPDATE visits SET state = 'attended' WHERE id = ?", [v.id]);
    await audit(req.user.id, 'visit:attended', 'visit', v.id);
    res.json({ id: v.id, state: 'attended' });
  });

  /* --------------------------- notifications ---------------------------- */

  // Reminders are created when the client opens the site (there is no background scheduler on serverless hosting).
  async function sweepReminders(userId) {
    const rows = await db.all(`
      SELECT i.id, i.due_date, i.amount, p.title AS property_title
      FROM installments i JOIN transactions t ON t.id = i.transaction_id
      JOIN purchase_requests r ON r.id = t.request_id JOIN properties p ON p.id = r.property_id
      WHERE r.client_id = ? AND i.status <> 'paid'`, [userId]);
    const today = cairoToday();
    for (const i of rows) {
      const due = ymd(i.due_date); const days = dayDiff(due, today);
      const data = { property_title: i.property_title, due_date: due, amount: num(i.amount), days };
      if (days < 0) await notify(userId, 'installment_overdue', i.id, data);
      else if (days <= 7) await notify(userId, 'installment_soon', i.id, data);
    }
  }

  app.get('/api/notifications', authRequired, async (req, res) => {
    if (req.user.role === 'client') await sweepReminders(req.user.id).catch((e) => console.error('[reminders]', e.message));
    const items = await db.all('SELECT id, type, ref_id, data, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50', [req.user.id]);
    const unread = Number((await db.get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id])).c);
    res.json({ unread, items: items.map((n) => { let data = {}; try { data = JSON.parse(n.data || '{}'); } catch { /* ignore */ } return { id: n.id, type: n.type, ref_id: n.ref_id, data, is_read: !!Number(n.is_read), created_at: n.created_at }; }) });
  });

  app.post('/api/notifications/read', authRequired, async (req, res) => {
    const id = req.body && req.body.id;
    if (id) await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id = ?', [req.user.id, id]);
    else await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    res.json({ ok: true });
  });

  // Called by POST /api/payments after a payment is recorded.
  async function notifyPayment(paymentId) {
    try {
      const x = await db.get(`
        SELECT pay.id, pay.amount, pay.receipt_no, r.client_id, p.title AS property_title
        FROM payments pay JOIN installments i ON i.id = pay.installment_id JOIN transactions t ON t.id = i.transaction_id
        JOIN purchase_requests r ON r.id = t.request_id JOIN properties p ON p.id = r.property_id WHERE pay.id = ?`, [paymentId]);
      if (x) await notify(x.client_id, 'payment_received', x.id, { property_title: x.property_title, amount: num(x.amount), receipt_no: x.receipt_no });
    } catch (e) { console.error('[notifyPayment]', e.message); }
  }

  /* ------------------------------ receipts ------------------------------ */

  app.get('/api/payments/:id/receipt', authRequired, async (req, res) => {
    const x = await db.get(`
      SELECT pay.id, pay.amount, pay.paid_at, pay.receipt_no, i.id AS installment_id, i.due_date, i.transaction_id,
        t.amount AS transaction_amount, p.title AS property_title, p.location AS property_location, p.agent_id,
        c.id AS client_id, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email, c.national_id AS client_national_id,
        a.full_name AS agent_name
      FROM payments pay JOIN installments i ON i.id = pay.installment_id JOIN transactions t ON t.id = i.transaction_id
      JOIN purchase_requests r ON r.id = t.request_id JOIN properties p ON p.id = r.property_id
      JOIN users c ON c.id = r.client_id JOIN users a ON a.id = p.agent_id WHERE pay.id = ?`, [req.params.id]);
    if (!x) return err(res, 404, 'NOT_FOUND', 'Receipt not found.');
    const role = req.user.role;
    if (!(role === 'admin' || (role === 'client' && x.client_id === req.user.id) || (role === 'agent' && x.agent_id === req.user.id)))
      return err(res, 404, 'NOT_FOUND', 'Receipt not found.');
    const sibs = await db.all('SELECT id FROM installments WHERE transaction_id = ? ORDER BY due_date, id', [x.transaction_id]);
    const paidRow = await db.get(`SELECT COALESCE(SUM(pay.amount),0) AS s FROM payments pay JOIN installments i ON i.id = pay.installment_id
      WHERE i.transaction_id = ? AND pay.id <= ?`, [x.transaction_id, x.id]);
    const total = num(x.transaction_amount); const paidSoFar = num(paidRow.s);
    res.json({
      id: x.id, receipt_no: x.receipt_no, amount: num(x.amount), paid_at: x.paid_at,
      installment_no: sibs.findIndex((s) => s.id === x.installment_id) + 1, installment_count: sibs.length, due_date: ymd(x.due_date),
      total_price: total, paid_so_far: paidSoFar, remaining: Math.max(0, total - paidSoFar),
      property_title: x.property_title, property_location: x.property_location,
      client_name: x.client_name, client_phone: x.client_phone, client_email: x.client_email, client_national_id: x.client_national_id,
      agent_name: x.agent_name,
    });
  });

  return { notifyPayment, notify };
}

module.exports = { install };
