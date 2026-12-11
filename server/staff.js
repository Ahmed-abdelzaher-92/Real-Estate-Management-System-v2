/**
 * Staff-side modules that complete the System Vision Document:
 *   - Client records for the office staff (add/update client data, history, duplicate warnings)
 *   - Property review: the admin approves the property updates the agents make
 *   - Contract information prepared from the purchase data
 *   - Client feedback
 *   - Rule-based property recommendations (the "AI idea" in section 6, done without an AI service)
 *   - Backups (admin) and installment reminders for the staff
 * Installed from app.js like features.js. Everything here is additive.
 */
'use strict';

const TABLES = ['users', 'properties', 'property_images', 'property_videos', 'purchase_requests', 'transactions',
  'contracts', 'installments', 'payments', 'customer_inquiries', 'audit_logs', 'favorites', 'visits', 'notifications', 'feedback'];

/** Columns added after the first release; ALTER is ignored when the column already exists. */
async function migrate(db) {
  const cols = [
    ['properties', 'review_status', "TEXT NOT NULL DEFAULT 'approved'"],
    ['properties', 'review_note', 'TEXT'],
    ['properties', 'reviewed_by', 'INTEGER'],
    ['properties', 'reviewed_at', 'TEXT'],
    ['users', 'preferred_location', 'TEXT'],
    ['users', 'preferred_type', 'TEXT'],
    ['users', 'budget_max', 'REAL'],
    ['contracts', 'contract_no', 'TEXT'],
  ];
  for (const [table, col, ddl] of cols) {
    try { await db.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`); } catch { /* already there */ }
  }
  const auto = db.usingMysql() ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  try {
    await db.run(`CREATE TABLE IF NOT EXISTS feedback (
      id ${auto},
      transaction_id INT NOT NULL UNIQUE,
      client_id INT NOT NULL,
      rating INT NOT NULL,
      comment TEXT,
      created_at TEXT NOT NULL
    )`);
  } catch (e) { console.error('[feedback] table not created:', e.message); }
}

function install(app, { authRequired, requireRole, err, db, audit, now }) {
  const isPhone = (p) => /^\d{7,15}$/.test(String(p || ''));
  const num = (v) => Number(v || 0);
  const today = () => new Date().toISOString().slice(0, 10);

  async function notify(userId, type, refId, data) {
    try {
      await db.run('INSERT INTO notifications (user_id, type, ref_id, data, is_read, created_at) VALUES (?,?,?,?,0,?)',
        [userId, type, refId ?? null, JSON.stringify(data || {}), now()]);
    } catch (e) { console.error('[notify]', e.message); }
  }

  /* ------------------------- client records (staff) ------------------------- */

  const CLIENT_SELECT = `
    SELECT u.id, u.full_name, u.email, u.phone, u.national_id, u.address, u.is_active, u.created_at,
      (SELECT COUNT(*) FROM purchase_requests r WHERE r.client_id = u.id) AS requests_count,
      (SELECT COUNT(*) FROM transactions t JOIN purchase_requests r ON r.id = t.request_id
        WHERE r.client_id = u.id AND t.status = 'approved') AS purchases_count,
      (SELECT COALESCE(SUM(py.amount),0) FROM payments py
        JOIN installments i ON i.id = py.installment_id
        JOIN transactions t ON t.id = i.transaction_id
        JOIN purchase_requests r ON r.id = t.request_id
        WHERE r.client_id = u.id) AS paid_total,
      (SELECT COALESCE(SUM(i.amount),0) FROM installments i
        JOIN transactions t ON t.id = i.transaction_id
        JOIN purchase_requests r ON r.id = t.request_id
        WHERE r.client_id = u.id AND i.status <> 'paid') AS due_total
    FROM users u`;

  // GET /api/clients/duplicates - the duplicate check the office asked for before saving a client
  app.get('/api/clients/duplicates', authRequired, requireRole('agent', 'admin'), async (req, res) => {
    const phone = String(req.query.phone || '').trim();
    const nid = String(req.query.nationalId || '').trim();
    const name = String(req.query.name || '').trim();
    const exclude = Number(req.query.excludeId) || 0;
    const hits = [];
    if (!phone && !nid && !name) return res.json({ matches: [] });
    const rows = await db.all(`SELECT id, full_name, phone, national_id, email, role FROM users
      WHERE id <> ? AND (phone = ? OR (national_id IS NOT NULL AND national_id = ?) OR full_name LIKE ?) LIMIT 20`,
      [exclude, phone || '\u0000', nid || '\u0000', name ? `%${name}%` : '\u0000']);
    for (const r of rows) {
      const why = [];
      if (phone && r.phone === phone) why.push('phone');
      if (nid && r.national_id === nid) why.push('national_id');
      if (name && r.full_name.toLowerCase().includes(name.toLowerCase())) why.push('name');
      hits.push({ ...r, matches: why });
    }
    res.json({ matches: hits });
  });

  // GET /api/clients - client records with their history totals (agent + admin)
  app.get('/api/clients', authRequired, requireRole('agent', 'admin'), async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize) || 10));
    const where = ["u.role = 'client'"];
    const params = [];
    if (req.query.q) {
      const q = `%${String(req.query.q).trim()}%`;
      where.push('(u.full_name LIKE ? OR u.phone LIKE ? OR u.email LIKE ? OR u.national_id LIKE ?)');
      params.push(q, q, q, q);
    }
    const w = ' WHERE ' + where.join(' AND ');
    const total = Number((await db.get(`SELECT COUNT(*) AS c FROM users u${w}`, params)).c);
    const items = await db.all(`${CLIENT_SELECT}${w} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize]);
    res.json({ page, pageSize, total, items: items.map((c) => ({ ...c, paid_total: num(c.paid_total), due_total: num(c.due_total) })) });
  });

  // GET /api/clients/:id - one client's full record and history
  app.get('/api/clients/:id', authRequired, requireRole('agent', 'admin'), async (req, res) => {
    const c = await db.get(`${CLIENT_SELECT} WHERE u.id = ? AND u.role = 'client'`, [req.params.id]);
    if (!c) return err(res, 404, 'NOT_FOUND', 'Client not found.');
    const requests = await db.all(`
      SELECT r.id, r.state, r.note, r.created_at, p.id AS property_id, p.title AS property_title, p.location AS property_location,
        p.price AS property_price, t.id AS transaction_id, t.status AS transaction_status, t.amount AS transaction_amount
      FROM purchase_requests r JOIN properties p ON p.id = r.property_id
      LEFT JOIN transactions t ON t.request_id = r.id
      WHERE r.client_id = ? ORDER BY r.created_at DESC`, [c.id]);
    const installments = await db.all(`
      SELECT i.id, i.due_date, i.amount, i.status, t.id AS transaction_id, p.title AS property_title,
        (SELECT MAX(py.id) FROM payments py WHERE py.installment_id = i.id) AS payment_id
      FROM installments i JOIN transactions t ON t.id = i.transaction_id
      JOIN purchase_requests r ON r.id = t.request_id JOIN properties p ON p.id = r.property_id
      WHERE r.client_id = ? ORDER BY i.due_date`, [c.id]);
    const payments = await db.all(`
      SELECT py.id, py.amount, py.paid_at, py.receipt_no, p.title AS property_title
      FROM payments py JOIN installments i ON i.id = py.installment_id
      JOIN transactions t ON t.id = i.transaction_id JOIN purchase_requests r ON r.id = t.request_id
      JOIN properties p ON p.id = r.property_id WHERE r.client_id = ? ORDER BY py.paid_at DESC`, [c.id]);
    const visits = await db.all(`SELECT v.id, v.visit_at, v.state, p.title AS property_title
      FROM visits v JOIN properties p ON p.id = v.property_id WHERE v.client_id = ? ORDER BY v.visit_at DESC LIMIT 20`, [c.id]);
    const inquiries = await db.all(`SELECT id, message, state, created_at FROM customer_inquiries WHERE client_id = ? ORDER BY created_at DESC LIMIT 20`, [c.id]);
    const feedback = await db.all(`SELECT id, rating, comment, created_at FROM feedback WHERE client_id = ? ORDER BY created_at DESC`, [c.id]);
    res.json({
      client: { ...c, paid_total: num(c.paid_total), due_total: num(c.due_total) },
      requests: requests.map((r) => ({ ...r, property_price: num(r.property_price), transaction_amount: r.transaction_amount === null ? null : num(r.transaction_amount) })),
      installments: installments.map((i) => ({ ...i, amount: num(i.amount) })),
      payments: payments.map((p) => ({ ...p, amount: num(p.amount) })),
      visits, inquiries, feedback,
    });
  });

  // PATCH /api/clients/:id - staff edit a client's data (paper: "add and update client data")
  app.patch('/api/clients/:id', authRequired, requireRole('agent', 'admin'), async (req, res) => {
    const c = await db.get("SELECT * FROM users WHERE id = ? AND role = 'client'", [req.params.id]);
    if (!c) return err(res, 404, 'NOT_FOUND', 'Client not found.');
    const b = req.body || {};
    const m = {
      full_name: b.full_name !== undefined ? String(b.full_name).trim() : c.full_name,
      phone: b.phone !== undefined ? String(b.phone).trim() : c.phone,
      national_id: b.national_id !== undefined ? (String(b.national_id).trim() || null) : c.national_id,
      address: b.address !== undefined ? (String(b.address).trim() || null) : c.address,
    };
    const details = [];
    if (!m.full_name || m.full_name.length > 120) details.push({ field: 'full_name', message: 'Name is required (max 120 characters).' });
    if (!isPhone(m.phone)) details.push({ field: 'phone', message: 'Phone must be digits only (7-15).' });
    if (m.national_id && !/^\d{14}$/.test(m.national_id)) details.push({ field: 'national_id', message: 'National ID must be 14 digits.' });
    if (m.address && m.address.length > 255) details.push({ field: 'address', message: 'Address max 255 characters.' });
    if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
    const dupPhone = await db.get('SELECT id, full_name FROM users WHERE phone = ? AND id <> ?', [m.phone, c.id]);
    if (dupPhone) return err(res, 409, 'PHONE_TAKEN', `This phone number is already used by ${dupPhone.full_name}.`, [{ field: 'phone', message: 'This phone number is already used by another account.' }]);
    if (m.national_id) {
      const dupNid = await db.get('SELECT id, full_name FROM users WHERE national_id = ? AND id <> ?', [m.national_id, c.id]);
      if (dupNid) return err(res, 409, 'NATIONAL_ID_TAKEN', `This National ID is already registered to ${dupNid.full_name}.`, [{ field: 'national_id', message: 'This National ID is already registered.' }]);
    }
    await db.run('UPDATE users SET full_name=?, phone=?, national_id=?, address=? WHERE id=?',
      [m.full_name, m.phone, m.national_id, m.address, c.id]);
    await audit(req.user.id, 'client:update', 'user', c.id);
    res.json(await db.get('SELECT id, full_name, email, phone, national_id, address, is_active, created_at FROM users WHERE id = ?', [c.id]));
  });

  // POST /api/users - the admin creates accounts and gives the permissions (paper, section 2)
  app.post('/api/users', authRequired, requireRole('admin'), async (req, res) => {
    const { full_name, email, phone, password, role, national_id, address } = req.body || {};
    const details = [];
    if (!full_name || !String(full_name).trim()) details.push({ field: 'full_name', message: 'Name is required.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) details.push({ field: 'email', message: 'A valid email is required.' });
    if (!isPhone(phone)) details.push({ field: 'phone', message: 'Phone must be digits only (7-15).' });
    if (!password || String(password).length < 8) details.push({ field: 'password', message: 'Password must be at least 8 characters.' });
    if (!['client', 'agent', 'admin'].includes(role)) details.push({ field: 'role', message: 'Choose a role.' });
    if (national_id && !/^\d{14}$/.test(String(national_id))) details.push({ field: 'national_id', message: 'National ID must be 14 digits.' });
    if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
    if (await db.get('SELECT id FROM users WHERE email = ?', [email]))
      return err(res, 409, 'EMAIL_TAKEN', 'This email is already registered.', [{ field: 'email', message: 'This email is already registered.' }]);
    if (national_id && await db.get('SELECT id FROM users WHERE national_id = ?', [String(national_id)]))
      return err(res, 409, 'NATIONAL_ID_TAKEN', 'This National ID is already registered.', [{ field: 'national_id', message: 'This National ID is already registered.' }]);
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash(String(password), 10);
    const { insertId } = await db.run(
      'INSERT INTO users (full_name, email, phone, password_hash, role, national_id, address, created_at) VALUES (?,?,?,?,?,?,?,?)',
      [String(full_name).trim(), String(email), String(phone), hash, role, national_id ? String(national_id) : null, address || null, now()]);
    await audit(req.user.id, 'user:create:' + role, 'user', insertId);
    res.status(201).json({ id: insertId, full_name: String(full_name).trim(), email: String(email), role });
  });

  /* ----------------------- property review (admin) ------------------------ */

  // GET /api/property-reviews - what the admin still has to approve
  app.get('/api/property-reviews', authRequired, requireRole('admin'), async (req, res) => {
    const pending = await db.all(`SELECT p.id, p.title, p.location, p.type, p.price, p.status, p.review_status, p.updated_at,
        u.full_name AS agent_name, p.agent_id, p.description
      FROM properties p JOIN users u ON u.id = p.agent_id
      WHERE p.review_status = 'pending' ORDER BY p.updated_at DESC, p.id DESC`);
    const recent = await db.all(`SELECT p.id, p.title, p.review_status, p.review_note, p.reviewed_at, u.full_name AS agent_name
      FROM properties p JOIN users u ON u.id = p.agent_id
      WHERE p.review_status IN ('approved','rejected') AND p.reviewed_at IS NOT NULL
      ORDER BY p.reviewed_at DESC, p.id DESC LIMIT 10`);
    res.json({ pending: pending.map((p) => ({ ...p, price: num(p.price) })), recent });
  });

  // PATCH /api/property-reviews/:id - approve or reject an agent's listing/update
  app.patch('/api/property-reviews/:id', authRequired, requireRole('admin'), async (req, res) => {
    const { decision, note } = req.body || {};
    if (!['approved', 'rejected'].includes(decision))
      return err(res, 400, 'VALIDATION_ERROR', "Decision must be 'approved' or 'rejected'.");
    const p = await db.get('SELECT id, title, agent_id, review_status FROM properties WHERE id = ?', [req.params.id]);
    if (!p) return err(res, 404, 'NOT_FOUND', 'Property not found.');
    if (p.review_status !== 'pending') return err(res, 409, 'INVALID_STATUS', 'This property was already reviewed.');
    await db.run('UPDATE properties SET review_status=?, review_note=?, reviewed_by=?, reviewed_at=? WHERE id=?',
      [decision, note || null, req.user.id, now(), p.id]);
    await audit(req.user.id, 'property:' + decision, 'property', p.id);
    await notify(p.agent_id, decision === 'approved' ? 'property_approved' : 'property_rejected', p.id, { title: p.title, note: note || '' });
    res.json({ id: p.id, review_status: decision });
  });

  /* ------------------------- contract information ------------------------- */

  const contractNo = (t) => `CTR-${new Date(t.created_at).getFullYear()}-${String(t.id).padStart(5, '0')}`;

  async function contractData(transactionId) {
    const t = await db.get(`
      SELECT t.id, t.amount, t.status, t.decided_at, t.created_at, r.property_id, r.client_id, r.note,
        p.title AS property_title, p.location AS property_location, p.type AS property_type, p.area_m2, p.bedrooms, p.bathrooms,
        u.full_name AS client_name, u.national_id, u.phone AS client_phone, u.address AS client_address, u.email AS client_email,
        a.full_name AS agent_name, a.phone AS agent_phone
      FROM transactions t JOIN purchase_requests r ON r.id = t.request_id
      JOIN properties p ON p.id = r.property_id JOIN users u ON u.id = r.client_id
      JOIN users a ON a.id = p.agent_id WHERE t.id = ?`, [transactionId]);
    if (!t) return null;
    const c = await db.get('SELECT * FROM contracts WHERE transaction_id = ?', [t.id]);
    const schedule = await db.all(`SELECT i.id, i.due_date, i.amount, i.status,
        (SELECT MAX(py.id) FROM payments py WHERE py.installment_id = i.id) AS payment_id
      FROM installments i WHERE i.transaction_id = ? ORDER BY i.due_date, i.id`, [t.id]);
    return {
      transaction: { ...t, amount: num(t.amount) },
      contract: c ? { ...c, contract_no: c.contract_no || contractNo(t) } : null,
      schedule: schedule.map((i) => ({ ...i, amount: num(i.amount) })),
    };
  }

  // GET /api/contracts/by-transaction/:id - the contract information built from the purchase data
  app.get('/api/contracts/by-transaction/:id', authRequired, async (req, res) => {
    const d = await contractData(req.params.id);
    if (!d) return err(res, 404, 'NOT_FOUND', 'Transaction not found.');
    if (req.user.role === 'client' && d.transaction.client_id !== req.user.id)
      return err(res, 403, 'FORBIDDEN', 'You do not have permission for this action.');
    res.json(d);
  });

  // PATCH /api/contracts/:id - the admin prepares the contract information
  app.patch('/api/contracts/:id', authRequired, requireRole('admin'), async (req, res) => {
    const c = await db.get('SELECT * FROM contracts WHERE id = ?', [req.params.id]);
    if (!c) return err(res, 404, 'NOT_FOUND', 'Contract not found.');
    const { terms, contract_date } = req.body || {};
    if (terms !== undefined && String(terms).length > 4000)
      return err(res, 400, 'VALIDATION_ERROR', 'Terms are too long (max 4000 characters).');
    if (contract_date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(contract_date)))
      return err(res, 400, 'VALIDATION_ERROR', 'Contract date must be YYYY-MM-DD.', [{ field: 'contract_date', message: 'Use YYYY-MM-DD.' }]);
    await db.run('UPDATE contracts SET terms = ?, contract_date = ? WHERE id = ?',
      [terms !== undefined ? String(terms) : c.terms, contract_date !== undefined ? String(contract_date) : c.contract_date, c.id]);
    await audit(req.user.id, 'contract:update', 'contract', c.id);
    res.json(await db.get('SELECT * FROM contracts WHERE id = ?', [c.id]));
  });

  /* ------------------------------- feedback ------------------------------- */

  // POST /api/feedback - a client rates the office after an approved purchase
  app.post('/api/feedback', authRequired, requireRole('client'), async (req, res) => {
    const { transactionId, rating, comment } = req.body || {};
    const r = Number(rating);
    if (!transactionId || !Number.isInteger(r) || r < 1 || r > 5)
      return err(res, 400, 'VALIDATION_ERROR', 'Choose a rating from 1 to 5.', [{ field: 'rating', message: 'Rating must be 1-5.' }]);
    if (comment && String(comment).length > 500)
      return err(res, 400, 'VALIDATION_ERROR', 'Comment max 500 characters.');
    const t = await db.get(`SELECT t.id, t.status FROM transactions t JOIN purchase_requests r ON r.id = t.request_id
      WHERE t.id = ? AND r.client_id = ?`, [transactionId, req.user.id]);
    if (!t) return err(res, 404, 'NOT_FOUND', 'Transaction not found.');
    if (t.status !== 'approved') return err(res, 409, 'INVALID_STATUS', 'You can rate a purchase after it is approved.');
    if (await db.get('SELECT id FROM feedback WHERE transaction_id = ?', [t.id]))
      return err(res, 409, 'ALREADY_RATED', 'You already rated this purchase.');
    const { insertId } = await db.run('INSERT INTO feedback (transaction_id, client_id, rating, comment, created_at) VALUES (?,?,?,?,?)',
      [t.id, req.user.id, r, comment ? String(comment).trim() : null, now()]);
    await audit(req.user.id, 'feedback', 'transaction', t.id);
    res.status(201).json({ id: insertId, rating: r });
  });

  // GET /api/feedback - staff read the feedback (admin + agent)
  app.get('/api/feedback', authRequired, requireRole('agent', 'admin'), async (req, res) => {
    const items = await db.all(`SELECT f.id, f.rating, f.comment, f.created_at, u.full_name AS client_name, p.title AS property_title
      FROM feedback f JOIN users u ON u.id = f.client_id
      JOIN transactions t ON t.id = f.transaction_id JOIN purchase_requests r ON r.id = t.request_id
      JOIN properties p ON p.id = r.property_id ORDER BY f.created_at DESC, f.id DESC LIMIT 100`);
    const avg = await db.get('SELECT COALESCE(AVG(rating),0) AS avg, COUNT(*) AS count FROM feedback');
    res.json({ items, average: Number(num(avg.avg).toFixed(2)), count: Number(avg.count) });
  });

  // GET /api/feedback/mine - what the client already rated
  app.get('/api/feedback/mine', authRequired, requireRole('client'), async (req, res) => {
    const rows = await db.all('SELECT transaction_id, rating, comment, created_at FROM feedback WHERE client_id = ?', [req.user.id]);
    res.json({ items: rows });
  });

  /* --------------------------- recommendations --------------------------- */

  // GET /api/recommendations - the "AI idea" from section 6, done with simple scoring rules
  app.get('/api/recommendations', authRequired, requireRole('client'), async (req, res) => {
    const me = await db.get('SELECT preferred_location, preferred_type, budget_max FROM users WHERE id = ?', [req.user.id]);
    const favs = await db.all(`SELECT p.location, p.type, p.price FROM favorites f JOIN properties p ON p.id = f.property_id WHERE f.client_id = ?`, [req.user.id]);
    const searched = await db.all(`SELECT p.location, p.type FROM customer_inquiries i JOIN properties p ON p.id = i.property_id
      WHERE i.client_id = ? ORDER BY i.created_at DESC LIMIT 5`, [req.user.id]);
    const locs = new Set([me.preferred_location, ...favs.map((f) => f.location), ...searched.map((s) => s.location)].filter(Boolean).map((s) => String(s).toLowerCase()));
    const types = new Set([me.preferred_type, ...favs.map((f) => f.type), ...searched.map((s) => s.type)].filter(Boolean));
    const budget = me.budget_max ? Number(me.budget_max) : (favs.length ? Math.max(...favs.map((f) => num(f.price))) * 1.15 : 0);
    const pool = await db.all(`SELECT p.*, u.full_name AS agent_name,
        (SELECT file_path FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS cover_image
      FROM properties p JOIN users u ON u.id = p.agent_id
      WHERE p.status = 'available' AND p.review_status = 'approved' ORDER BY p.created_at DESC LIMIT 200`);
    const scored = pool.map((p) => {
      let score = 0; const why = [];
      if (locs.size && locs.has(String(p.location).toLowerCase())) { score += 4; why.push('location'); }
      else if (locs.size && [...locs].some((l) => String(p.location).toLowerCase().includes(l.split(' ')[0]))) { score += 2; why.push('area'); }
      if (types.size && types.has(p.type)) { score += 3; why.push('type'); }
      if (budget && num(p.price) <= budget) { score += 3; why.push('budget'); }
      else if (budget && num(p.price) <= budget * 1.2) { score += 1; why.push('near_budget'); }
      return { ...p, price: num(p.price), score, why };
    }).filter((p) => p.score > 0).sort((a, b) => b.score - a.score || b.id - a.id).slice(0, 6);
    const fallback = scored.length ? scored : pool.slice(0, 6).map((p) => ({ ...p, price: num(p.price), score: 0, why: [] }));
    res.json({ items: fallback, has_preferences: Boolean(locs.size || types.size || budget), budget: budget || null });
  });

  /* ------------------------- backups and reminders ------------------------- */

  // GET /api/backup - a full JSON backup the admin can keep (paper: "take backups regularly")
  app.get('/api/backup', authRequired, requireRole('admin'), async (req, res) => {
    const data = { meta: { app: 'REMS', created_at: now(), tables: TABLES.length }, tables: {} };
    for (const t of TABLES) {
      try { data.tables[t] = await db.all(`SELECT * FROM ${t}`); } catch { data.tables[t] = []; }
    }
    await audit(req.user.id, 'backup', 'system', null);
    res.setHeader('Content-Disposition', `attachment; filename="rems-backup-${today()}.json"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(data, null, 1));
  });

  // POST /api/restore - put a backup back (admin)
  app.post('/api/restore', authRequired, requireRole('admin'), async (req, res) => {
    const body = req.body || {};
    if (!body.tables || typeof body.tables !== 'object')
      return err(res, 400, 'VALIDATION_ERROR', 'This file is not a REMS backup.');
    const missing = TABLES.filter((t) => !Array.isArray(body.tables[t]));
    if (missing.length) return err(res, 400, 'VALIDATION_ERROR', 'This backup is incomplete.', missing.map((t) => ({ field: t, message: 'missing' })));
    const order = [...TABLES].reverse(); // children first
    for (const t of order) { try { await db.run(`DELETE FROM ${t}`); } catch { /* table may not exist */ } }
    for (const t of TABLES) {
      for (const row of body.tables[t]) {
        const keys = Object.keys(row);
        if (!keys.length) continue;
        await db.run(`INSERT INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, keys.map((k) => row[k]));
      }
    }
    await audit(req.user.id, 'restore', 'system', null);
    res.json({ restored: true });
  });

  // GET /api/reminders - installments the office must chase (due in 7 days or overdue)
  app.get('/api/reminders', authRequired, requireRole('admin', 'agent'), async (req, res) => {
    const rows = await db.all(`
      SELECT i.id, i.due_date, i.amount, i.status, p.title AS property_title,
        u.full_name AS client_name, u.phone AS client_phone, u.email AS client_email, t.id AS transaction_id
      FROM installments i JOIN transactions t ON t.id = i.transaction_id
      JOIN purchase_requests r ON r.id = t.request_id JOIN properties p ON p.id = r.property_id
      JOIN users u ON u.id = r.client_id
      WHERE i.status <> 'paid' AND t.status = 'approved'
      ORDER BY i.due_date LIMIT 200`);
    const t0 = Date.now();
    const items = rows.map((r) => {
      const due = String(r.due_date).slice(0, 10);
      const days = Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 86400000);
      return { ...r, amount: num(r.amount), due_date: due, days, overdue: days < 0 };
    }).filter((r) => r.days <= 7);
    res.json({ items, generated_at: new Date(t0).toISOString() });
  });

  return { notify };
}

module.exports = { install, migrate, TABLES };
