'use strict';
/**
 * Seed demo data (System Design PDF, 9.8 style illustrative records).
 * Works on both MySQL and the SQLite demo database.
 * Usage: npm run seed
 */
const db = require('./db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().replace('T', ' ').slice(0, 19);

async function wipe() {
  const tables = ['feedback', 'favorites', 'payments', 'installments', 'contracts', 'transactions', 'purchase_requests',
    'customer_inquiries', 'property_images', 'property_videos', 'properties', 'audit_logs', 'users'];
  for (const t of tables) await db.run(`DELETE FROM ${t}`);
  if (!db.usingMysql()) await db.run("DELETE FROM sqlite_sequence").catch(() => {});
}

async function main() {
  await db.migrate();
  await require('./staff').migrate(db);
  await wipe();

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  // Production (MySQL) never ships the documented demo passwords: each account
  // gets a unique strong password from env (REMS_*_PASSWORD) or one generated
  // here and printed once. Local/dev (SQLite) keeps the demo accounts.
  const isProd = db.usingMysql();
  const gen = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const b = crypto.randomBytes(14);
    let s = '';
    for (let i = 0; i < 14; i++) s += chars[b[i] % chars.length];
    return s + '#' + (10 + (crypto.randomBytes(1)[0] % 89));
  };
  const prodPw = {};
  const pw = (key, demo) => {
    if (!isProd) return demo;
    prodPw[key] = process.env['REMS_' + key.toUpperCase() + '_PASSWORD'] || gen();
    return prodPw[key];
  };
  const users = [
    ['Hossam Ramadan', 'admin@rems.app', '01000000001', hash(pw('admin', 'Admin@123')), 'admin', null, 'Tanta Office'],
    ['Mona Adel', 'mona@rems.app', '01000000002', hash(pw('agent1', 'Agent@123')), 'agent', null, 'Tanta'],
    ['Khaled Samy', 'khaled@rems.app', '01000000003', hash(pw('agent2', 'Agent@123')), 'agent', null, 'Tanta'],
    ['Ahmed Abdelzaher', 'ahmed@example.com', '01503809695', hash(pw('client1', 'Client@123')), 'client', '29907190123456', 'Tanta - El Geish Street'],
    ['Sara Mahmoud', 'sara@example.com', '01000000005', hash(pw('client2', 'Client@123')), 'client', '29801020123456', 'Tanta - Segar Area'],
    ['Omar Khaled', 'omar@example.com', '01000000006', hash(pw('client3', 'Client@123')), 'client', null, 'Tanta - Stadium District'],
  ];
  const uids = [];
  for (const u of users) {
    const { insertId } = await db.run(
      'INSERT INTO users (full_name, email, phone, password_hash, role, national_id, address, created_at) VALUES (?,?,?,?,?,?,?,?)',
      [...u, daysAgo(60)]);
    uids.push(insertId);
  }
  const [adminId, monaId, khaledId, ahmedId, saraId, omarId] = uids;

  const props = [
    [monaId, 'Sunny 2BR Apartment', 'Tanta - El Geish Street', 'apartment', 1250000, 'Bright 2-bedroom apartment, 2nd floor with elevator, close to services.', 'available', 3, 2, 110, 'p1'],
    [monaId, 'Modern Duplex, Garden View', 'Tanta - Stadium District', 'duplex', 2400000, 'Modern duplex with private garden and parking space.', 'available', 4, 3, 210, 'p2'],
    [monaId, 'Cozy Studio near University', 'Tanta - Segar Area', 'studio', 980000, 'Furnished studio, walking distance from Tanta University.', 'reserved', 1, 1, 65, 'p3'],
    [monaId, 'Family 3BR, Quiet Street', 'Tanta - El Bahr Street', 'apartment', 1750000, 'Spacious 3-bedroom on a quiet street, finished super lux.', 'available', 3, 2, 145, 'p4'],
    [khaledId, 'Villa with Pool', 'Tanta Outskirts - Kafr El-Sheikh Rd', 'villa', 6500000, 'Standalone villa, 3 floors, private pool and garden.', 'available', 6, 4, 420, 'p5'],
    [khaledId, 'Budget 1BR Starter', 'Tanta - Sigar Area', 'apartment', 720000, 'Practical 1-bedroom, semi-finished, great first home.', 'sold', 1, 1, 58, 'p6'],
    [monaId, 'Bright 2BR, New Building', 'Tanta - El Gish Street North', 'apartment', 1150000, 'New building, 2 bedrooms, sunny balcony.', 'rented', 2, 1, 95, 'p7'],
    [khaledId, 'Duplex near Hospital', 'Tanta - Hospital District', 'duplex', 2100000, 'Duplex near the university hospital, two entrances.', 'available', 4, 2, 190, 'p8'],
    [monaId, 'Panoramic 3BR, Nile View', 'Mansoura - Geish Street', 'apartment', 2150000, 'Ninth floor with a panoramic view, finished super lux, two elevators.', 'available', 3, 2, 160, 'p9'],
    [khaledId, 'Compact Studio, City Center', 'Tanta - El Said Street', 'studio', 850000, 'Practical studio in the heart of Tanta, semi-furnished.', 'available', 1, 1, 55, 'p10'],
    [monaId, 'Elegant 4BR Duplex', 'Zagazig - El Gomhoreya Street', 'duplex', 2750000, 'Elegant duplex in a quiet compound, wooden staircase, wide reception.', 'reserved', 4, 3, 240, 'p11'],
    [khaledId, 'Garden Apartment, Ground Floor', 'Tanta - El Mahalla Road', 'apartment', 1450000, 'Ground-floor apartment with a private garden entrance.', 'available', 3, 1, 130, 'p12'],
    [monaId, 'Luxury Villa, Corner Plot', 'Mansoura - Touril District', 'villa', 8900000, 'Corner-plot villa, modern finishing, pool and landscaped garden.', 'available', 7, 5, 550, 'p13'],
    [khaledId, 'Smart 1BR for Newlyweds', 'Tanta - Stadium District', 'apartment', 890000, 'Small smart-layout apartment, ready to move in, near services.', 'rented', 1, 1, 62, 'p14'],
    [monaId, 'Penthouse with Terrace', 'Tanta - El Bahr Street', 'apartment', 3300000, 'Top-floor penthouse with a 60 m² open terrace and city view.', 'available', 4, 2, 200, 'p15'],
    [khaledId, 'Family Duplex near Schools', 'El Mahalla - El Shoun Square', 'duplex', 1980000, 'Family duplex walking distance from schools and the club.', 'sold', 4, 2, 185, 'p16'],
    [monaId, 'Sunny Studio, Top Floor', 'Tanta - Segar Area', 'studio', 760000, 'Sunny top-floor studio, low maintenance fees.', 'available', 1, 1, 48, 'p17'],
    [khaledId, 'Classic 3BR, Wide Balcony', 'Kafr El-Zayat - City Center', 'apartment', 1150000, 'Classic high-ceiling apartment with a wide balcony.', 'available', 3, 1, 140, 'p18'],
  ];
  const pids = [];
  for (const [agent, title, loc, type, price, desc, status, beds, baths, area, img] of props) {
    const { insertId } = await db.run(
      'INSERT INTO properties (agent_id, title, location, type, price, description, status, bedrooms, bathrooms, area_m2, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [agent, title, loc, type, price, desc, status, beds, baths, area, daysAgo(30), daysAgo(2)]);
    pids.push(insertId);
    await db.run('INSERT INTO property_images (property_id, file_path, sort_order) VALUES (?,?,?)',
      [insertId, `/seed-media/${img}.jpg`, 0]);
    await db.run('INSERT INTO property_images (property_id, file_path, sort_order) VALUES (?,?,?)',
      [insertId, `/seed-media/${img}b.jpg`, 1]);
  }
  const [p1, p2, p3, p4, p5, p6, p7, p8] = pids;

  // Purchase requests: two pending (agent queue demo), one accepted -> pending transaction (admin demo)
  const r1 = (await db.run('INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)',
    [ahmedId, p1, 'pending', 'I would like to book this apartment.', daysAgo(0)])).insertId;
  (await db.run('INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)',
    [saraId, p3, 'pending', 'Is it still furnished?', daysAgo(1)]));
  const r3 = (await db.run('INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)',
    [omarId, p2, 'accepted', 'Ready to proceed this week.', daysAgo(3)])).insertId;
  await db.run("UPDATE properties SET status = 'reserved' WHERE id = ?", [p2]);

  // Pending transaction for the admin (UC6 demo)
  const t1 = (await db.run('INSERT INTO transactions (request_id, amount, status, created_at) VALUES (?,?,?,?)',
    [r3, 2400000, 'pending', daysAgo(2)])).insertId;

  // One approved transaction with contract + installments + one payment (NC-3 demo)
  const r4 = (await db.run('INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)',
    [ahmedId, p6, 'accepted', 'Agreed at asking price.', daysAgo(40)])).insertId;
  const t2 = (await db.run('INSERT INTO transactions (request_id, decided_by, amount, status, decision_note, created_at, decided_at) VALUES (?,?,?,?,?,?,?)',
    [r4, adminId, 720000, 'approved', 'Documents verified.', daysAgo(35), daysAgo(34)])).insertId;
  await db.run('INSERT INTO contracts (transaction_id, terms, contract_date) VALUES (?,?,?)',
    [t2, 'Standard sale contract. Installment plan: 4 quarterly payments.', daysAgo(34).slice(0, 10)]);
  for (let i = 1; i <= 4; i++) {
    const due = new Date(Date.now() - (120 - i * 30) * 86400000).toISOString().slice(0, 10);
    const status = i === 1 ? 'paid' : (new Date(due) < new Date() ? 'overdue' : 'due');
    const inst = (await db.run('INSERT INTO installments (transaction_id, due_date, amount, status) VALUES (?,?,?,?)',
      [t2, due, 180000, status])).insertId;
    if (i === 1) {
      await db.run('INSERT INTO payments (installment_id, amount, paid_at, receipt_no) VALUES (?,?,?,?)',
        [inst, 180000, daysAgo(28), 'RCPT-0001']);
    }
  }

  await db.run('INSERT INTO customer_inquiries (client_id, property_id, message, state, created_at) VALUES (?,?,?,?,?)',
    [saraId, p4, 'Is the price negotiable?', 'open', daysAgo(1)]);

  // History for charts, activity log and favorites (demo data)
  const [, , , , , , , , p9, p10, p11, p12] = pids;
  const hist = [
    [saraId, p9, 'declined', 150], [omarId, p10, 'declined', 125], [ahmedId, p12, 'declined', 95],
    [saraId, p10, 'declined', 70], [omarId, p9, 'declined', 50], [saraId, p12, 'declined', 20],
  ];
  for (const [c, p, st, d] of hist) {
    await db.run('INSERT INTO purchase_requests (client_id, property_id, state, note, created_at) VALUES (?,?,?,?,?)', [c, p, st, null, daysAgo(d)]);
  }
  const logs = [
    [monaId, 'create', 'property', p1, 58], [monaId, 'create', 'property', p2, 57], [khaledId, 'create', 'property', pids[5], 55],
    [ahmedId, 'create', 'purchase_request', r4, 41], [monaId, 'request:accepted', 'purchase_request', r4, 40],
    [adminId, 'transaction:approved', 'transaction', t2, 34], [adminId, 'payment', 'installment', 1, 28],
    [omarId, 'create', 'purchase_request', r3, 4], [monaId, 'request:accepted', 'purchase_request', r3, 3],
    [saraId, 'create', 'purchase_request', r1 + 1, 1], [ahmedId, 'create', 'purchase_request', r1, 0],
  ];
  for (const [u, a, e, id, d] of logs) {
    await db.run('INSERT INTO audit_logs (user_id, action, entity, entity_id, created_at) VALUES (?,?,?,?,?)', [u, a, e, id, daysAgo(d)]);
  }
  await db.run('INSERT INTO favorites (client_id, property_id, created_at) VALUES (?,?,?)', [ahmedId, p2, daysAgo(2)]);
  await db.run('INSERT INTO favorites (client_id, property_id, created_at) VALUES (?,?,?)', [ahmedId, p4, daysAgo(1)]);

  if (isProd) {
    console.log('Seeded PRODUCTION database with unique credentials (store these privately, they are not shown again):');
    const emails = { admin: 'admin@rems.app', agent1: 'mona@rems.app', agent2: 'khaled@rems.app', client1: 'ahmed@example.com', client2: 'sara@example.com', client3: 'omar@example.com' };
    for (const [k, v] of Object.entries(prodPw)) console.log(`  ${emails[k]} / ${v}`);
  } else {
    console.log('Seeded local demo database. Demo accounts (local only): admin@rems.app / Admin@123, mona@rems.app / Agent@123, khaled@rems.app / Agent@123, ahmed@example.com / Client@123');
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
