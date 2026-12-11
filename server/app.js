/**
 * REMS API (System Design PDF, section 11 endpoint list, 12 RBAC, 13 validation).
 * All 7 documented use cases + proposed inquiries / installments / payments (NC-3).
 */
'use strict';

const path = require('path');
const fs = require('fs');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'rems-dev-secret-change-me';
// Vercel functions run on a read-only filesystem; /tmp is the only writable path.
const UPLOAD_DIR = process.env.UPLOAD_DIR
  || (process.env.VERCEL ? '/tmp/rems-uploads' : path.join(__dirname, 'uploads'));

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Basic security headers (no extra dependency).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

if (!process.env.JWT_SECRET && (process.env.VERCEL || process.env.NODE_ENV === 'production')) {
  console.warn('[security] JWT_SECRET is not set - using the built-in development secret. Set JWT_SECRET in the environment.');
}

// Express 4 does not catch rejected promises from async handlers; forward them to the error middleware.
for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
  const orig = app[m].bind(app);
  app[m] = (p, ...handlers) => {
    if (m === 'get' && handlers.length === 0) return orig(p);
    return orig(p, ...handlers.map((fn) => (typeof fn !== 'function' || fn.length === 4 ? fn
      : (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next))));
  };
}

/* ---------------------------------- helpers ---------------------------------- */

function err(res, status, code, message, details = []) {
  return res.status(status).json({ error: { code, message, details } });
}

const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.full_name }, JWT_SECRET, { expiresIn: '7d' });
}

async function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return err(res, 401, 'UNAUTHORIZED', 'Login required.');
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return err(res, 401, 'UNAUTHORIZED', 'Session expired, please log in again.');
  }
  // Re-check the account on every request so a disabled user or changed role takes effect at once.
  const u = await db.get('SELECT id, role, full_name, is_active FROM users WHERE id = ?', [payload.id]);
  if (!u) return err(res, 401, 'UNAUTHORIZED', 'Session expired, please log in again.');
  if (!u.is_active) return err(res, 403, 'FORBIDDEN', 'This account is disabled.');
  req.user = { id: u.id, role: u.role, name: u.full_name };
  next();
}

// Like authRequired, but never blocks: sets req.viewer when a valid token is present.
// Used by public listings so staff can see their own pending listings.
async function optionalAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const u = await db.get('SELECT id, role, full_name, is_active FROM users WHERE id = ?', [payload.id]);
    if (u && u.is_active) req.viewer = { id: u.id, role: u.role, name: u.full_name };
  } catch { /* ignore an expired token on a public page */ }
  next();
}

// Tiny in-memory throttle for login attempts (best effort; per server instance).
const attempts = new Map();
function throttled(key) {
  const nowMs = Date.now();
  const rec = (attempts.get(key) || []).filter((t) => nowMs - t < 15 * 60 * 1000);
  attempts.set(key, rec);
  return rec.length >= 10;
}
const noteFailure = (key) => attempts.set(key, [...(attempts.get(key) || []), Date.now()]);

const monthKey = (v) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 7);
function lastMonths(n) {
  const out = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  }
  return out;
}
function pageParams(req, def = 20) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize) || def));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return err(res, 403, 'FORBIDDEN', 'You do not have permission for this action.');
  next();
};

async function audit(userId, action, entity, entityId) {
  await db.run('INSERT INTO audit_logs (user_id, action, entity, entity_id, created_at) VALUES (?,?,?,?,?)',
    [userId, action, entity, entityId, now()]);
}

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isPhone = (p) => /^\d{7,15}$/.test(p);
const PROPERTY_TYPES = ['apartment', 'duplex', 'studio', 'villa']; // NC-9: interview says apartments only; list is configurable
const PROPERTY_STATUSES = ['available', 'reserved', 'sold', 'rented'];
const MAX_PRICE = 10000000000; // NC-10

function validatePropertyInput(b) {
  const d = [];
  if (!b.title || String(b.title).trim().length < 3 || String(b.title).length > 150)
    d.push({ field: 'title', message: 'Title must be 3-150 characters.' });
  if (!b.location || String(b.location).trim().length === 0 || String(b.location).length > 200)
    d.push({ field: 'location', message: 'Location is required (max 200 characters).' });
  if (!PROPERTY_TYPES.includes(b.type))
    d.push({ field: 'type', message: 'Type must be one of: ' + PROPERTY_TYPES.join(', ') });
  const price = Number(b.price);
  if (!Number.isFinite(price) || price <= 0)
    d.push({ field: 'price', message: 'Price must be a number greater than 0.' });
  else if (price > MAX_PRICE)
    d.push({ field: 'price', message: 'Price looks too large - probably a typing error.' });
  if (b.description && String(b.description).length > 2000)
    d.push({ field: 'description', message: 'Description max 2000 characters.' });
  for (const [f, label, max] of [['bedrooms', 'Bedrooms', 50], ['bathrooms', 'Bathrooms', 50], ['area_m2', 'Area', 100000]]) {
    if (b[f] !== undefined && b[f] !== null && b[f] !== '') {
      const v = Number(b[f]);
      if (!Number.isInteger(v) || v < 0 || v > max) d.push({ field: f, message: `${label} must be a whole number between 0 and ${max}.` });
    }
  }
  return d;
}

/* ------------------------------------ auth ------------------------------------ */

// POST /api/auth/register - client self-registration (NC-5)
app.post('/api/auth/register', async (req, res) => {
  const { full_name, email, phone, password, national_id, address } = req.body || {};
  const details = [];
  if (!full_name || !String(full_name).trim()) details.push({ field: 'full_name', message: 'Name is required.' });
  if (!isEmail(email || '')) details.push({ field: 'email', message: 'A valid email is required.' });
  if (!isPhone(String(phone || ''))) details.push({ field: 'phone', message: 'Phone must be digits only (7-15).' });
  if (!password || String(password).length < 8) details.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  if (national_id && !/^\d{14}$/.test(String(national_id))) details.push({ field: 'national_id', message: 'National ID must be 14 digits.' });
  if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);

  const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) return err(res, 409, 'EMAIL_TAKEN', 'This email is already registered.', [{ field: 'email', message: 'This email is already registered.' }]);
  if (national_id && await db.get('SELECT id FROM users WHERE national_id = ?', [String(national_id)]))
    return err(res, 409, 'NATIONAL_ID_TAKEN', 'This National ID is already registered.', [{ field: 'national_id', message: 'This National ID is already registered.' }]);

  const hash = await bcrypt.hash(String(password), 10);
  const { insertId } = await db.run(
    'INSERT INTO users (full_name, email, phone, password_hash, role, national_id, address, created_at) VALUES (?,?,?,?,?,?,?,?)',
    [String(full_name).trim(), email, String(phone), hash, 'client', national_id ? String(national_id) : null, address || null, now()]);
  const user = await db.get('SELECT id, full_name, email, phone, role, national_id, address FROM users WHERE id = ?', [insertId]);
  await audit(insertId, 'register', 'user', insertId);
  res.status(201).json({ token: sign(user), user });
});

// POST /api/auth/login (R8)
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return err(res, 400, 'VALIDATION_ERROR', 'Email and password are required.');
  const key = `${req.ip}|${String(email).toLowerCase()}`;
  if (throttled(key)) return err(res, 429, 'TOO_MANY_ATTEMPTS', 'Too many failed attempts. Try again in a few minutes.');
  const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
    noteFailure(key);
    return err(res, 401, 'INVALID_CREDENTIALS', 'Wrong email or password.');
  }
  attempts.delete(key);
  if (!user.is_active) return err(res, 403, 'FORBIDDEN', 'This account is disabled.');
  const { password_hash, ...safe } = user;
  res.json({ token: sign(user), user: safe });
});

// POST /api/auth/logout - stateless JWT; client drops the token
app.post('/api/auth/logout', authRequired, (req, res) => res.status(204).end());

app.get('/api/auth/me', authRequired, async (req, res) => {
  const user = await db.get('SELECT id, full_name, email, phone, role, national_id, address, preferred_location, preferred_type, budget_max FROM users WHERE id = ?', [req.user.id]);
  if (!user) return err(res, 404, 'NOT_FOUND', 'User not found.');
  res.json(user);
});

// PATCH /api/auth/me - edit own profile
app.patch('/api/auth/me', authRequired, async (req, res) => {
  const cur = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const b = req.body || {};
  const m = {
    full_name: b.full_name !== undefined ? String(b.full_name).trim() : cur.full_name,
    phone: b.phone !== undefined ? String(b.phone).trim() : cur.phone,
    address: b.address !== undefined ? (String(b.address).trim() || null) : cur.address,
    national_id: b.national_id !== undefined ? (String(b.national_id).trim() || null) : cur.national_id,
    preferred_location: b.preferred_location !== undefined ? (String(b.preferred_location).trim() || null) : cur.preferred_location,
    preferred_type: b.preferred_type !== undefined ? (String(b.preferred_type).trim() || null) : cur.preferred_type,
    budget_max: b.budget_max !== undefined ? (String(b.budget_max).trim() === '' ? null : Number(b.budget_max)) : cur.budget_max,
  };
  const details = [];
  if (!m.full_name || m.full_name.length > 120) details.push({ field: 'full_name', message: 'Name is required (max 120 characters).' });
  if (!isPhone(m.phone)) details.push({ field: 'phone', message: 'Phone must be digits only (7-15).' });
  if (m.national_id && !/^\d{14}$/.test(m.national_id)) details.push({ field: 'national_id', message: 'National ID must be 14 digits.' });
  if (m.address && m.address.length > 255) details.push({ field: 'address', message: 'Address max 255 characters.' });
  if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
  if (m.national_id && m.national_id !== cur.national_id
    && await db.get('SELECT id FROM users WHERE national_id = ? AND id <> ?', [m.national_id, cur.id]))
    return err(res, 409, 'NATIONAL_ID_TAKEN', 'This National ID is already registered.', [{ field: 'national_id', message: 'This National ID is already registered.' }]);
  if (m.budget_max !== null && m.budget_max !== undefined && (!Number.isFinite(Number(m.budget_max)) || Number(m.budget_max) < 0))
    return err(res, 400, 'VALIDATION_ERROR', 'Budget must be a positive number.', [{ field: 'budget_max', message: 'Budget must be a positive number.' }]);
  if (m.preferred_type && !PROPERTY_TYPES.includes(m.preferred_type))
    return err(res, 400, 'VALIDATION_ERROR', 'Unknown property type.', [{ field: 'preferred_type', message: 'Unknown property type.' }]);
  await db.run('UPDATE users SET full_name=?, phone=?, address=?, national_id=?, preferred_location=?, preferred_type=?, budget_max=? WHERE id=?',
    [m.full_name, m.phone, m.address, m.national_id, m.preferred_location, m.preferred_type, m.budget_max === null ? null : Number(m.budget_max), cur.id]);
  await audit(cur.id, 'update', 'user', cur.id);
  res.json(await db.get('SELECT id, full_name, email, phone, role, national_id, address, preferred_location, preferred_type, budget_max FROM users WHERE id = ?', [cur.id]));
});

// POST /api/auth/password - change own password
app.post('/api/auth/password', authRequired, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  const user = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!current_password || !(await bcrypt.compare(String(current_password), user.password_hash)))
    return err(res, 400, 'VALIDATION_ERROR', 'Current password is wrong.', [{ field: 'current_password', message: 'Current password is wrong.' }]);
  if (!new_password || String(new_password).length < 8)
    return err(res, 400, 'VALIDATION_ERROR', 'Password must be at least 8 characters.', [{ field: 'new_password', message: 'Password must be at least 8 characters.' }]);
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(String(new_password), 10), user.id]);
  await audit(user.id, 'password', 'user', user.id);
  res.status(204).end();
});

/* --------------------------------- properties --------------------------------- */

const PROPERTY_SELECT = `
  SELECT p.*, u.full_name AS agent_name,
    (SELECT file_path FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS cover_image
  FROM properties p JOIN users u ON u.id = p.agent_id`;

// GET /api/properties - UC1 search: location, type, minPrice, maxPrice, status, page, pageSize
app.get('/api/properties', optionalAuth, async (req, res) => {
  const { location, type, minPrice, maxPrice, status, minBeds, agentId, sort } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize) || 20));

  const where = [];
  const params = [];
  // Only listings the admin approved are public (paper: the admin approves the property updates).
  if (!(req.viewer && ['agent', 'admin'].includes(req.viewer.role))) where.push("p.review_status = 'approved'");
  if (location) { where.push('(p.location LIKE ? OR p.title LIKE ?)'); params.push(`%${String(location).trim()}%`, `%${String(location).trim()}%`); }
  if (minBeds) { where.push('p.bedrooms >= ?'); params.push(Number(minBeds) || 0); }
  if (agentId) { where.push('p.agent_id = ?'); params.push(Number(agentId) || 0); }
  if (type) {
    if (!PROPERTY_TYPES.includes(type)) return err(res, 400, 'VALIDATION_ERROR', 'Unknown property type.');
    where.push('p.type = ?'); params.push(type);
  }
  if (minPrice !== undefined && minPrice !== '') { where.push('p.price >= ?'); params.push(Number(minPrice) || 0); }
  if (maxPrice !== undefined && maxPrice !== '') { where.push('p.price <= ?'); params.push(Number(maxPrice) || MAX_PRICE); }
  const st = status || 'available';
  if (st !== 'all') {
    if (!PROPERTY_STATUSES.includes(st)) return err(res, 400, 'VALIDATION_ERROR', 'Unknown status.');
    where.push('p.status = ?'); params.push(st);
  }
  const whereSql = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await db.get(`SELECT COUNT(*) AS c FROM properties p${whereSql}`, params)).c;
  const items = await db.all(
    `${PROPERTY_SELECT}${whereSql} ORDER BY ${{ price_asc: 'p.price ASC, p.id DESC', price_desc: 'p.price DESC, p.id DESC' }[sort] || 'p.created_at DESC, p.id DESC'} LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize]);
  res.json({ page, pageSize, total, items: items.map(normalizeProperty) });
});

function normalizeProperty(p) {
  return { ...p, price: Number(p.price) };
}

// GET /api/properties/:id - UC1 details with media
app.get('/api/properties/:id', optionalAuth, async (req, res) => {
  const p = await db.get(`SELECT p.*, u.full_name AS agent_name, u.phone AS agent_phone, u.email AS agent_email
    FROM properties p JOIN users u ON u.id = p.agent_id WHERE p.id = ?`, [req.params.id]);
  if (!p) return err(res, 404, 'NOT_FOUND', 'Property not found.');
  if (p.review_status && p.review_status !== 'approved' && !(req.viewer && ['agent', 'admin'].includes(req.viewer.role)))
    return err(res, 404, 'NOT_FOUND', 'Property not found.');
  const images = await db.all('SELECT id, file_path, sort_order FROM property_images WHERE property_id = ? ORDER BY sort_order, id', [p.id]);
  const videos = await db.all('SELECT id, file_path FROM property_videos WHERE property_id = ?', [p.id]);
  res.json({ ...normalizeProperty(p), images, videos });
});

// POST /api/properties - UC3 register new property (agent)
app.post('/api/properties', authRequired, requireRole('agent'), async (req, res) => {
  const details = validatePropertyInput(req.body || {});
  if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
  const b = req.body;
  const { insertId } = await db.run(
    "INSERT INTO properties (agent_id, title, location, type, price, description, status, bedrooms, bathrooms, area_m2, review_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [req.user.id, String(b.title).trim(), String(b.location).trim(), b.type, Number(b.price), b.description || null, 'available',
      numOrNull(b.bedrooms), numOrNull(b.bathrooms), numOrNull(b.area_m2), 'pending', now(), now()]);
  await audit(req.user.id, 'create', 'property', insertId);
  // Data-entry help from section 6: flag a listing that looks like an existing one.
  const similar = await db.get("SELECT id, title FROM properties WHERE id <> ? AND location = ? AND type = ? AND ABS(price - ?) <= ? LIMIT 1",
    [insertId, String(b.location).trim(), b.type, Number(b.price), Math.max(1000, Number(b.price) * 0.01)]);
  res.status(201).json({ id: insertId, status: 'available', agentId: req.user.id, review_status: 'pending', similar: similar || null });
});

function numOrNull(v) { return v === undefined || v === null || v === '' ? null : Number(v); }

async function ownedProperty(req, res) {
  const p = await db.get('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  if (!p) { err(res, 404, 'NOT_FOUND', 'Property not found.'); return null; }
  if (p.agent_id !== req.user.id) { err(res, 403, 'FORBIDDEN', 'Only the owning agent can change this property.'); return null; }
  return p;
}

// PUT /api/properties/:id - UC4 update details/price (owner agent)
app.put('/api/properties/:id', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const merged = { title: p.title, location: p.location, type: p.type, price: p.price, description: p.description,
    bedrooms: p.bedrooms, bathrooms: p.bathrooms, area_m2: p.area_m2, ...req.body };
  const details = validatePropertyInput(merged);
  if (details.length) return err(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', details);
  await db.run(
    "UPDATE properties SET title=?, location=?, type=?, price=?, description=?, bedrooms=?, bathrooms=?, area_m2=?, review_status='pending', review_note=NULL, reviewed_by=NULL, reviewed_at=NULL, updated_at=? WHERE id=?",
    [String(merged.title).trim(), String(merged.location).trim(), merged.type, Number(merged.price), merged.description || null,
      numOrNull(merged.bedrooms), numOrNull(merged.bathrooms), numOrNull(merged.area_m2), now(), p.id]);
  await audit(req.user.id, 'update', 'property', p.id);
  res.json(await db.get('SELECT * FROM properties WHERE id = ?', [p.id]));
});

// PATCH /api/properties/:id/status - UC4 change status (owner agent)
app.patch('/api/properties/:id/status', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const { status } = req.body || {};
  if (!PROPERTY_STATUSES.includes(status))
    return err(res, 400, 'VALIDATION_ERROR', 'Status must be one of: ' + PROPERTY_STATUSES.join(', '));
  await db.run('UPDATE properties SET status=?, updated_at=? WHERE id=?', [status, now(), p.id]);
  await audit(req.user.id, 'status:' + status, 'property', p.id);
  res.json({ id: p.id, status });
});

// DELETE /api/properties/:id - owner agent; blocked once customers have sent requests (keeps history intact)
app.delete('/api/properties/:id', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const reqs = await db.get('SELECT COUNT(*) AS c FROM purchase_requests WHERE property_id = ?', [p.id]);
  if (Number(reqs.c) > 0)
    return err(res, 409, 'HAS_REQUESTS', 'This property has purchase requests, so it cannot be deleted. Change its status to Sold or Rented instead.');
  await db.run('UPDATE customer_inquiries SET property_id = NULL WHERE property_id = ?', [p.id]);
  await db.run('DELETE FROM favorites WHERE property_id = ?', [p.id]);
  await db.run('DELETE FROM property_images WHERE property_id = ?', [p.id]);
  await db.run('DELETE FROM property_videos WHERE property_id = ?', [p.id]);
  await db.run('DELETE FROM properties WHERE id = ?', [p.id]);
  await audit(req.user.id, 'delete', 'property', p.id);
  res.status(204).end();
});

/* ------------------------------- media uploads -------------------------------- */

try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch { /* read-only fs: uploads disabled */ }
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 100 * 1024 * 1024 }, // NC-10: videos up to 100 MB
});

const MAGIC = {
  jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: 'RIFF', mp4: 'ftyp',
};
function sniffKind(file) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.slice(0, 4).equals(Buffer.from(MAGIC.png))) return 'png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.slice(4, 8).toString('ascii') === 'ftyp') return 'mp4';
  return null;
}

// Uploaded photos go into the database (see media_blobs in db/schema.*.sql) so
// they survive on hosts with a temporary filesystem such as Vercel. Videos stay
// on disk: they are too large for the database and for a serverless request body.
const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
const PHOTO_MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function sniffKindBuffer(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

// POST /api/properties/:id/images - UC4; the photo itself is kept in the database
app.post('/api/properties/:id/images', authRequired, requireRole('agent'), uploadPhoto.single('file'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  if (!req.file) return err(res, 400, 'VALIDATION_ERROR', 'No file uploaded.');
  const kind = sniffKindBuffer(req.file.buffer);
  if (!kind) return err(res, 415, 'UNSUPPORTED_FILE_TYPE', 'Photos must be JPG, PNG or WebP.');
  const { insertId: blobId } = await db.run(
    'INSERT INTO media_blobs (mime, byte_size, bytes) VALUES (?,?,?)',
    [PHOTO_MIME[kind], req.file.size, req.file.buffer]);
  const publicPath = '/api/media/' + blobId;
  const next = Number((await db.get('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM property_images WHERE property_id = ?', [p.id])).n);
  const { insertId } = await db.run('INSERT INTO property_images (property_id, file_path, sort_order) VALUES (?,?,?)',
    [p.id, publicPath, next]);
  await audit(req.user.id, 'upload:image', 'property', p.id);
  res.status(201).json({ id: insertId, file_path: publicPath });
});

// GET /api/media/:id - serve a stored photo; listings are public, so this is too
app.get('/api/media/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return err(res, 404, 'NOT_FOUND', 'Media not found.');
  const row = await db.get('SELECT mime, bytes FROM media_blobs WHERE id = ?', [id]);
  if (!row) return err(res, 404, 'NOT_FOUND', 'Media not found.');
  res.setHeader('Content-Type', row.mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.isBuffer(row.bytes) ? row.bytes : Buffer.from(row.bytes));
});

// POST /api/properties/:id/videos - UC4 (videos stay on the server's disk)
app.post('/api/properties/:id/videos', authRequired, requireRole('agent'), upload.single('file'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) { if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ } } return; }
  if (!req.file) return err(res, 400, 'VALIDATION_ERROR', 'No file uploaded.');
  if (req.file.size > 100 * 1024 * 1024) {
    try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
    return err(res, 413, 'FILE_TOO_LARGE', 'Videos must be 100 MB or less.');
  }
  if (sniffKind(req.file.path) !== 'mp4') {
    try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
    return err(res, 415, 'UNSUPPORTED_FILE_TYPE', 'Videos must be MP4.');
  }
  const publicPath = '/uploads/' + path.basename(req.file.path);
  const { insertId } = await db.run('INSERT INTO property_videos (property_id, file_path) VALUES (?,?)', [p.id, publicPath]);
  await audit(req.user.id, 'upload:video', 'property', p.id);
  res.status(201).json({ id: insertId, file_path: publicPath });
});

// DELETE /api/properties/:id/videos/:videoId - UC4
app.delete('/api/properties/:id/videos/:videoId', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const v = await db.get('SELECT * FROM property_videos WHERE id = ? AND property_id = ?', [req.params.videoId, p.id]);
  if (!v) return err(res, 404, 'NOT_FOUND', 'Video not found.');
  await db.run('DELETE FROM property_videos WHERE id = ?', [v.id]);
  await audit(req.user.id, 'delete:video', 'property', p.id);
  res.status(204).end();
});

// DELETE /api/properties/:id/images/:imageId - UC4
app.delete('/api/properties/:id/images/:imageId', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const img = await db.get('SELECT * FROM property_images WHERE id = ? AND property_id = ?', [req.params.imageId, p.id]);
  if (!img) return err(res, 404, 'NOT_FOUND', 'Image not found.');
  await db.run('DELETE FROM property_images WHERE id = ?', [img.id]);
  res.status(204).end();
});

// PATCH /api/properties/:id/images/:imageId/cover - make this photo the first one
app.patch('/api/properties/:id/images/:imageId/cover', authRequired, requireRole('agent'), async (req, res) => {
  const p = await ownedProperty(req, res);
  if (!p) return;
  const img = await db.get('SELECT * FROM property_images WHERE id = ? AND property_id = ?', [req.params.imageId, p.id]);
  if (!img) return err(res, 404, 'NOT_FOUND', 'Image not found.');
  const min = await db.get('SELECT COALESCE(MIN(sort_order), 0) AS m FROM property_images WHERE property_id = ?', [p.id]);
  await db.run('UPDATE property_images SET sort_order = ? WHERE id = ?', [Number(min.m) - 1, img.id]);
  res.json({ id: img.id });
});

/* ------------------------------ purchase requests ----------------------------- */

// POST /api/purchase-requests - UC2 (client)
app.post('/api/purchase-requests', authRequired, requireRole('client'), async (req, res) => {
  const { propertyId, note } = req.body || {};
  if (!propertyId) return err(res, 400, 'VALIDATION_ERROR', 'propertyId is required.');
  if (note && String(note).length > 500)
    return err(res, 400, 'VALIDATION_ERROR', 'Note max 500 characters.', [{ field: 'note', message: 'Max 500 characters.' }]);
  const p = await db.get('SELECT * FROM properties WHERE id = ?', [propertyId]);
  if (!p) return err(res, 404, 'NOT_FOUND', 'Property not found.');
  if (p.status !== 'available') return err(res, 409, 'PROPERTY_UNAVAILABLE', 'This property is not available.');
  const dup = await db.get(
    "SELECT id FROM purchase_requests WHERE client_id = ? AND property_id = ? AND state = 'pending'", [req.user.id, propertyId]);
  if (dup) return err(res, 409, 'DUPLICATE_REQUEST', 'You already have an open request for this property.');
  const { insertId } = await db.run(
    'INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)',
    [req.user.id, propertyId, 'pending', note || null, now()]);
  await audit(req.user.id, 'create', 'purchase_request', insertId);
  res.status(201).json({ id: insertId, propertyId: Number(propertyId), clientId: req.user.id, state: 'pending', createdAt: new Date().toISOString() });
});

// GET /api/purchase-requests - UC2 (client: own) / UC5 (agent: for own properties)
app.get('/api/purchase-requests', authRequired, requireRole('client', 'agent'), async (req, res) => {
  let rows;
  const base = `
    SELECT r.*, p.title AS property_title, p.location AS property_location, p.price AS property_price, p.status AS property_status,
           c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
           t.id AS transaction_id, t.status AS transaction_status, t.decision_note AS transaction_note
    FROM purchase_requests r
    JOIN properties p ON p.id = r.property_id
    JOIN users c ON c.id = r.client_id
    LEFT JOIN transactions t ON t.request_id = r.id`;
  if (req.user.role === 'client') {
    rows = await db.all(`${base} WHERE r.client_id = ? ORDER BY r.created_at DESC`, [req.user.id]);
  } else {
    rows = await db.all(`${base} WHERE p.agent_id = ? ORDER BY r.created_at DESC`, [req.user.id]);
  }
  res.json(rows.map(r => ({ ...r, property_price: Number(r.property_price) })));
});

// PATCH /api/purchase-requests/:id - UC5 follow up (agent, owner of property)
// Accepting creates the transaction (NC-1 Option A). 'declined' exists only if NC-2 is confirmed.
app.patch('/api/purchase-requests/:id', authRequired, requireRole('agent'), async (req, res) => {
  const r = await db.get(`
    SELECT r.*, p.agent_id, p.price, p.status AS property_status FROM purchase_requests r
    JOIN properties p ON p.id = r.property_id WHERE r.id = ?`, [req.params.id]);
  if (!r) return err(res, 404, 'NOT_FOUND', 'Request not found.');
  if (r.agent_id !== req.user.id) return err(res, 403, 'FORBIDDEN', 'This request belongs to another agent.');
  const { state, note } = req.body || {};
  if (!['accepted', 'declined'].includes(state))
    return err(res, 400, 'VALIDATION_ERROR', "State must be 'accepted' or 'declined'.");
  if (r.state !== 'pending') return err(res, 409, 'INVALID_STATUS', 'This request was already handled.');

  await db.run('UPDATE purchase_requests SET state = ? WHERE id = ?', [state, r.id]);
  let transactionId = null;
  if (state === 'accepted') {
    // NC-1 Option A: the system creates the transaction when the agent accepts.
    const t = await db.run(
      'INSERT INTO transactions (request_id, amount, status, created_at) VALUES (?,?,?,?)',
      [r.id, r.price, 'pending', now()]);
    transactionId = t.insertId;
    await db.run("UPDATE properties SET status = 'reserved', updated_at = ? WHERE id = ?", [now(), r.property_id]);
  }
  await audit(req.user.id, 'request:' + state, 'purchase_request', r.id);
  res.json({ id: r.id, state, transactionId });
});

/* --------------------------------- favorites ---------------------------------- */

app.get('/api/favorites', authRequired, requireRole('client'), async (req, res) => {
  const items = await db.all(`${PROPERTY_SELECT} JOIN favorites f ON f.property_id = p.id WHERE f.client_id = ? ORDER BY f.created_at DESC`, [req.user.id]);
  res.json({ ids: items.map((p) => p.id), items: items.map(normalizeProperty) });
});

app.put('/api/favorites/:propertyId', authRequired, requireRole('client'), async (req, res) => {
  const p = await db.get('SELECT id FROM properties WHERE id = ?', [req.params.propertyId]);
  if (!p) return err(res, 404, 'NOT_FOUND', 'Property not found.');
  const ex = await db.get('SELECT 1 AS x FROM favorites WHERE client_id = ? AND property_id = ?', [req.user.id, p.id]);
  if (!ex) await db.run('INSERT INTO favorites (client_id, property_id, created_at) VALUES (?,?,?)', [req.user.id, p.id, now()]);
  res.json({ propertyId: p.id, favorite: true });
});

app.delete('/api/favorites/:propertyId', authRequired, requireRole('client'), async (req, res) => {
  await db.run('DELETE FROM favorites WHERE client_id = ? AND property_id = ?', [req.user.id, req.params.propertyId]);
  res.status(204).end();
});

/* --------------------------- inquiries (proposed) ----------------------------- */

app.post('/api/inquiries', authRequired, requireRole('client'), async (req, res) => {
  const { propertyId, message } = req.body || {};
  if (!message || !String(message).trim()) return err(res, 400, 'VALIDATION_ERROR', 'Message is required.');
  const { insertId } = await db.run(
    'INSERT INTO customer_inquiries (client_id, property_id, message, state, created_at) VALUES (?,?,?,?,?)',
    [req.user.id, propertyId || null, String(message).trim(), 'open', now()]);
  res.status(201).json({ id: insertId, state: 'open' });
});

app.get('/api/inquiries', authRequired, requireRole('agent'), async (req, res) => {
  const rows = await db.all(`
    SELECT i.*, c.full_name AS client_name, c.phone AS client_phone, p.title AS property_title
    FROM customer_inquiries i JOIN users c ON c.id = i.client_id
    LEFT JOIN properties p ON p.id = i.property_id
    WHERE p.agent_id = ? OR i.property_id IS NULL
    ORDER BY i.created_at DESC`, [req.user.id]);
  res.json(rows);
});

app.get('/api/inquiries/:id', authRequired, requireRole('agent'), async (req, res) => {
  const row = await db.get(`
    SELECT i.*, c.full_name AS client_name, p.title AS property_title, p.agent_id
    FROM customer_inquiries i JOIN users c ON c.id = i.client_id
    LEFT JOIN properties p ON p.id = i.property_id WHERE i.id = ?`, [req.params.id]);
  if (!row) return err(res, 404, 'NOT_FOUND', 'Inquiry not found.');
  if (row.agent_id && row.agent_id !== req.user.id) return err(res, 403, 'FORBIDDEN', 'This inquiry belongs to another agent.');
  res.json(row);
});

app.patch('/api/inquiries/:id', authRequired, requireRole('agent'), async (req, res) => {
  const { state } = req.body || {};
  if (!['open', 'answered', 'closed'].includes(state))
    return err(res, 400, 'VALIDATION_ERROR', "State must be 'open', 'answered' or 'closed'.");
  const { changes } = await db.run('UPDATE customer_inquiries SET state = ? WHERE id = ?', [state, req.params.id]);
  if (!changes) return err(res, 404, 'NOT_FOUND', 'Inquiry not found.');
  res.json({ id: Number(req.params.id), state });
});

/* ------------------------------- transactions --------------------------------- */

// GET /api/transactions?status= - UC6 (admin)
app.get('/api/transactions', authRequired, requireRole('admin'), async (req, res) => {
  const { status } = req.query;
  const where = [];
  const params = [];
  if (status) {
    if (!['pending', 'approved', 'rejected'].includes(status))
      return err(res, 400, 'VALIDATION_ERROR', 'Unknown status.');
    where.push('t.status = ?'); params.push(status);
  }
  const rows = await db.all(`
    SELECT t.*, r.client_id, r.property_id, c.full_name AS client_name, c.national_id AS client_national_id, c.phone AS client_phone,
           p.title AS property_title, p.location AS property_location, p.price AS property_price, p.status AS property_status,
           a.full_name AS agent_name
    FROM transactions t
    JOIN purchase_requests r ON r.id = t.request_id
    JOIN users c ON c.id = r.client_id
    JOIN properties p ON p.id = r.property_id
    JOIN users a ON a.id = p.agent_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY t.created_at DESC`, params);
  res.json(rows.map(t => ({ ...t, amount: Number(t.amount), property_price: Number(t.property_price) })));
});

// GET /api/transactions/:id - UC6
app.get('/api/transactions/:id', authRequired, requireRole('admin'), async (req, res) => {
  const t = await db.get(`
    SELECT t.*, r.client_id, r.property_id, r.note AS request_note, c.full_name AS client_name, c.national_id AS client_national_id,
           c.phone AS client_phone, c.email AS client_email,
           p.title AS property_title, p.location AS property_location, p.price AS property_price, p.status AS property_status,
           a.full_name AS agent_name
    FROM transactions t
    JOIN purchase_requests r ON r.id = t.request_id
    JOIN users c ON c.id = r.client_id
    JOIN properties p ON p.id = r.property_id
    JOIN users a ON a.id = p.agent_id
    WHERE t.id = ?`, [req.params.id]);
  if (!t) return err(res, 404, 'NOT_FOUND', 'Transaction not found.');
  res.json({ ...t, amount: Number(t.amount), property_price: Number(t.property_price) });
});

// PATCH /api/transactions/:id/decision - UC6 approve/reject (admin)
app.patch('/api/transactions/:id/decision', authRequired, requireRole('admin'), async (req, res) => {
  const { decision, decision_note } = req.body || {};
  if (!['approved', 'rejected'].includes(decision))
    return err(res, 400, 'VALIDATION_ERROR', "Decision must be 'approved' or 'rejected'.");
  const t = await db.get(`
    SELECT t.*, r.property_id FROM transactions t
    JOIN purchase_requests r ON r.id = t.request_id WHERE t.id = ?`, [req.params.id]);
  if (!t) return err(res, 404, 'NOT_FOUND', 'Transaction not found.');
  if (t.status !== 'pending') return err(res, 409, 'INVALID_STATUS', 'This transaction was already decided.');

  await db.run('UPDATE transactions SET status = ?, decision_note = ?, decided_by = ?, decided_at = ? WHERE id = ?',
    [decision, decision_note || null, req.user.id, now(), t.id]);
  // Approving marks the property Sold; rejecting returns it to Available (System Design, UC6).
  await db.run('UPDATE properties SET status = ?, updated_at = ? WHERE id = ?',
    [decision === 'approved' ? 'sold' : 'available', now(), t.property_id]);
  if (decision === 'approved') {
    // Proposed (NC-3): contract + installment schedule (4 quarterly installments by default).
    const c = await db.run('INSERT INTO contracts (transaction_id, terms, contract_date) VALUES (?,?,?)',
      [t.id, 'Standard sale contract. Installment plan: 4 quarterly payments.', now().slice(0, 10)]);
    const quarter = Number(t.amount) / 4;
    for (let i = 1; i <= 4; i++) {
      const due = new Date(Date.now() + i * 91 * 86400000).toISOString().slice(0, 10);
      await db.run('INSERT INTO installments (transaction_id, due_date, amount, status) VALUES (?,?,?,?)',
        [t.id, due, quarter.toFixed(2), 'due']);
    }
  }
  await audit(req.user.id, 'transaction:' + decision, 'transaction', t.id);
  res.json({ id: t.id, status: decision, decided_at: now() });
});

/* ------------------------------ installments/payments (proposed, NC-3) -------- */

// GET /api/installments - client: own; admin: all
app.get('/api/installments', authRequired, requireRole('client', 'admin'), async (req, res) => {
  const base = `
    SELECT i.*, t.amount AS transaction_amount, p.title AS property_title, c.full_name AS client_name,
      (SELECT COALESCE(SUM(pay.amount),0) FROM payments pay WHERE pay.installment_id = i.id) AS paid_amount,
      (SELECT MAX(pay.id) FROM payments pay WHERE pay.installment_id = i.id) AS payment_id
    FROM installments i
    JOIN transactions t ON t.id = i.transaction_id
    JOIN purchase_requests r ON r.id = t.request_id
    JOIN properties p ON p.id = r.property_id
    JOIN users c ON c.id = r.client_id`;
  const rows = req.user.role === 'client'
    ? await db.all(`${base} WHERE r.client_id = ? ORDER BY i.due_date`, [req.user.id])
    : await db.all(`${base} ORDER BY i.due_date`, []);
  res.json(rows.map(i => ({ ...i, amount: Number(i.amount), paid_amount: Number(i.paid_amount), transaction_amount: Number(i.transaction_amount) })));
});

// POST /api/payments - record a payment, issue receipt (admin)
app.post('/api/payments', authRequired, requireRole('admin'), async (req, res) => {
  const { installmentId, amount } = req.body || {};
  const amt = Number(amount);
  if (!installmentId || !Number.isFinite(amt) || amt <= 0)
    return err(res, 400, 'VALIDATION_ERROR', 'installmentId and a positive amount are required.');
  const inst = await db.get('SELECT * FROM installments WHERE id = ?', [installmentId]);
  if (!inst) return err(res, 404, 'NOT_FOUND', 'Installment not found.');
  if (inst.status === 'paid') return err(res, 400, 'VALIDATION_ERROR', 'This installment is already paid.');
  const receipt = 'RCPT-' + Date.now();
  const { insertId } = await db.run('INSERT INTO payments (installment_id, amount, paid_at, receipt_no) VALUES (?,?,?,?)',
    [installmentId, amt, now(), receipt]);
  await db.run("UPDATE installments SET status = 'paid' WHERE id = ?", [installmentId]);
  await audit(req.user.id, 'payment', 'installment', installmentId);
  await features.notifyPayment(insertId);
  res.status(201).json({ id: insertId, receipt_no: receipt });
});

/* --------------------------------- reports (UC7) ------------------------------- */

app.get('/api/reports/properties', authRequired, requireRole('admin'), async (req, res) => {
  const byStatus = await db.all('SELECT status, COUNT(*) AS count FROM properties GROUP BY status');
  const byType = await db.all('SELECT type, COUNT(*) AS count, COALESCE(SUM(price),0) AS total_value FROM properties GROUP BY type');
  const recent = await db.all(`${PROPERTY_SELECT} ORDER BY p.created_at DESC LIMIT 10`);
  res.json({
    byStatus, byType: byType.map(t => ({ ...t, total_value: Number(t.total_value) })),
    recent: recent.map(normalizeProperty),
  });
});

app.get('/api/reports/clients', authRequired, requireRole('admin'), async (req, res) => {
  const rows = await db.all(`
    SELECT u.id, u.full_name, u.email, u.phone, u.national_id,
      (SELECT COUNT(*) FROM purchase_requests r WHERE r.client_id = u.id) AS request_count,
      (SELECT COUNT(*) FROM transactions t JOIN purchase_requests r ON r.id = t.request_id
        WHERE r.client_id = u.id AND t.status = 'approved') AS approved_count
    FROM users u WHERE u.role = 'client' ORDER BY request_count DESC`);
  res.json(rows);
});

app.get('/api/reports/payments', authRequired, requireRole('admin'), async (req, res) => {
  const monthExpr = db.usingMysql() ? "DATE_FORMAT(p.paid_at, '%Y-%m')" : "strftime('%Y-%m', p.paid_at)";
  const byMonth = await db.all(`
    SELECT ${monthExpr} AS month, COUNT(*) AS count, SUM(p.amount) AS total
    FROM payments p GROUP BY ${monthExpr} ORDER BY month DESC`);
  const recent = await db.all(`
    SELECT p.*, i.due_date, pr.title AS property_title, c.full_name AS client_name
    FROM payments p
    JOIN installments i ON i.id = p.installment_id
    JOIN transactions t ON t.id = i.transaction_id
    JOIN purchase_requests r ON r.id = t.request_id
    JOIN properties pr ON pr.id = r.property_id
    JOIN users c ON c.id = r.client_id
    ORDER BY p.paid_at DESC LIMIT 20`);
  res.json({
    byMonth: byMonth.map(m => ({ ...m, total: Number(m.total) })),
    recent: recent.map(p => ({ ...p, amount: Number(p.amount) })),
  });
});

// Excel export (admin report) and import (agent properties)
const features = require('./features').install(app, { authRequired, requireRole, err, db, audit, now });
require('./excel').install(app, { authRequired, requireRole, err, db, PROPERTY_SELECT, validatePropertyInput, audit, now, numOrNull });
const staff = require('./staff').install(app, { authRequired, requireRole, err, db, audit, now });

/* ------------------------------ dashboards & admin ----------------------------- */

const toMap = (rows, key) => Object.fromEntries(rows.map((r) => [r[key], Number(r.c)]));

app.get('/api/agent/stats', authRequired, requireRole('agent'), async (req, res) => {
  const id = req.user.id;
  const props = toMap(await db.all('SELECT status, COUNT(*) AS c FROM properties WHERE agent_id = ? GROUP BY status', [id]), 'status');
  const reqs = toMap(await db.all(`SELECT r.state, COUNT(*) AS c FROM purchase_requests r JOIN properties p ON p.id = r.property_id
    WHERE p.agent_id = ? GROUP BY r.state`, [id]), 'state');
  const trx = toMap(await db.all(`SELECT t.status, COUNT(*) AS c FROM transactions t JOIN purchase_requests r ON r.id = t.request_id
    JOIN properties p ON p.id = r.property_id WHERE p.agent_id = ? GROUP BY t.status`, [id]), 'status');
  const cutoff = lastMonths(6)[0] + '-01';
  const rows = await db.all(`SELECT r.created_at FROM purchase_requests r JOIN properties p ON p.id = r.property_id
    WHERE p.agent_id = ? AND r.created_at >= ?`, [id, cutoff]);
  const months = lastMonths(6);
  const monthly = months.map((m) => ({ month: m, requests: rows.filter((r) => monthKey(r.created_at) === m).length }));
  const value = await db.get("SELECT COALESCE(SUM(price),0) AS v FROM properties WHERE agent_id = ? AND status = 'available'", [id]);
  res.json({ properties: props, requests: reqs, transactions: trx, monthly, availableValue: Number(value.v) });
});

app.get('/api/admin/stats', authRequired, requireRole('admin'), async (req, res) => {
  const users = toMap(await db.all('SELECT role, COUNT(*) AS c FROM users GROUP BY role'), 'role');
  const props = toMap(await db.all('SELECT status, COUNT(*) AS c FROM properties GROUP BY status'), 'status');
  const reqs = toMap(await db.all('SELECT state, COUNT(*) AS c FROM purchase_requests GROUP BY state'), 'state');
  const trx = toMap(await db.all('SELECT status, COUNT(*) AS c FROM transactions GROUP BY status'), 'status');
  const sold = await db.get("SELECT COALESCE(SUM(amount),0) AS v FROM transactions WHERE status = 'approved'");
  const months = lastMonths(6);
  const cutoff = months[0] + '-01';
  const rq = await db.all('SELECT created_at FROM purchase_requests WHERE created_at >= ?', [cutoff]);
  const tx = await db.all("SELECT decided_at FROM transactions WHERE status = 'approved' AND decided_at >= ?", [cutoff]);
  const monthly = months.map((m) => ({
    month: m,
    requests: rq.filter((r) => monthKey(r.created_at) === m).length,
    approved: tx.filter((r) => monthKey(r.decided_at) === m).length,
  }));
  res.json({
    users: { client: users.client || 0, agent: users.agent || 0, admin: users.admin || 0, total: Object.values(users).reduce((a, b) => a + b, 0) },
    properties: { ...props, total: Object.values(props).reduce((a, b) => a + b, 0) },
    requests: reqs, transactions: trx, approvedValue: Number(sold.v), monthly,
  });
});

app.get('/api/users', authRequired, requireRole('admin'), async (req, res) => {
  const { page, pageSize, offset } = pageParams(req);
  const where = [];
  const params = [];
  if (req.query.role) {
    if (!['client', 'agent', 'admin'].includes(req.query.role)) return err(res, 400, 'VALIDATION_ERROR', 'Unknown role.');
    where.push('role = ?'); params.push(req.query.role);
  }
  if (req.query.q) { where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ?)'); const q = `%${String(req.query.q).trim()}%`; params.push(q, q, q); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = Number((await db.get(`SELECT COUNT(*) AS c FROM users${w}`, params)).c);
  const items = await db.all(`SELECT id, full_name, email, phone, role, is_active, created_at FROM users${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]);
  res.json({ page, pageSize, total, items: items.map((u) => ({ ...u, is_active: Boolean(Number(u.is_active)) })) });
});

app.patch('/api/users/:id', authRequired, requireRole('admin'), async (req, res) => {
  const u = await db.get('SELECT id, role, is_active FROM users WHERE id = ?', [req.params.id]);
  if (!u) return err(res, 404, 'NOT_FOUND', 'User not found.');
  if (u.id === req.user.id) return err(res, 400, 'VALIDATION_ERROR', 'You cannot change your own account here.');
  const { is_active, role } = req.body || {};
  if (is_active === undefined && role === undefined) return err(res, 400, 'VALIDATION_ERROR', 'Nothing to update.');
  if (role !== undefined) {
    if (!['client', 'agent', 'admin'].includes(role)) return err(res, 400, 'VALIDATION_ERROR', 'Unknown role.');
    await db.run('UPDATE users SET role = ? WHERE id = ?', [role, u.id]);
    await audit(req.user.id, 'user:role:' + role, 'user', u.id);
  }
  if (is_active !== undefined) {
    await db.run('UPDATE users SET is_active = ? WHERE id = ?', [is_active ? 1 : 0, u.id]);
    await audit(req.user.id, is_active ? 'user:enable' : 'user:disable', 'user', u.id);
  }
  res.json({ id: u.id });
});

app.get('/api/audit-logs', authRequired, requireRole('admin'), async (req, res) => {
  const { page, pageSize, offset } = pageParams(req);
  const where = [];
  const params = [];
  if (req.query.entity) { where.push('l.entity = ?'); params.push(String(req.query.entity)); }
  if (req.query.q) { where.push('(u.full_name LIKE ? OR l.action LIKE ?)'); const q = `%${String(req.query.q).trim()}%`; params.push(q, q); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = Number((await db.get(`SELECT COUNT(*) AS c FROM audit_logs l JOIN users u ON u.id = l.user_id${w}`, params)).c);
  const items = await db.all(`SELECT l.id, l.action, l.entity, l.entity_id, l.created_at, u.full_name AS user_name, u.role AS user_role
    FROM audit_logs l JOIN users u ON u.id = l.user_id${w} ORDER BY l.created_at DESC, l.id DESC LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({ page, pageSize, total, items });
});

/* ----------------------------------- misc ------------------------------------- */

app.get('/api/health', async (req, res) => {
  res.json({ ok: true, driver: db.usingMysql() ? 'mysql' : 'sqlite-demo', time: now() });
});

// Static: built client, uploaded media, SPA fallback
const DIST = path.join(__dirname, '..', 'client', 'dist');
app.use('/uploads', express.static(UPLOAD_DIR));
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

// JSON error fallback
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  if (error && error.code === 'LIMIT_FILE_SIZE')
    return err(res, 413, 'FILE_TOO_LARGE', 'File is too large.');
  console.error(error);
  err(res, 500, 'INTERNAL', 'Something went wrong.');
});

module.exports = app;
