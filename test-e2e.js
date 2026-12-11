// End-to-end API test (all roles). Run against a local SQLite demo server: SQLITE_FILE=/tmp/x.sqlite node server/seed.js && node test-e2e.js
const B = process.env.BASE || 'http://localhost:3001/api';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
async function call(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { s: r.status, j };
}
const login = async (e, p) => (await call('/auth/login', { method: 'POST', body: { email: e, password: p } })).j;
(async () => {
  const admin = await login('admin@rems.app', 'Admin@123'); const agent = await login('mona@rems.app', 'Agent@123'); const client = await login('ahmed@example.com', 'Client@123');
  ok(admin?.token && agent?.token && client?.token, 'three roles log in');
  ok((await call('/auth/login', { method: 'POST', body: { email: 'x@y.z', password: 'bad' } })).s === 401, 'bad login 401');
  // RBAC
  ok((await call('/users', { token: client.token })).s === 403, 'client cannot list users');
  ok((await call('/admin/stats', { token: agent.token })).s === 403, 'agent cannot read admin stats');
  ok((await call('/agent/stats', { token: client.token })).s === 403, 'client cannot read agent stats');
  ok((await call('/favorites', { token: agent.token })).s === 403, 'agent cannot use favorites');
  ok((await call('/audit-logs')).s === 401, 'logs need login');
  // public search
  let r = await call('/properties?pageSize=5&sort=price_asc&minBeds=2');
  ok(r.s === 200 && r.j.items.length > 0 && r.j.items[0].price <= r.j.items[r.j.items.length - 1].price, 'search with sort + minBeds');
  r = await call('/properties/1'); ok(r.j.agent_phone && r.j.images.length >= 1, 'details include agent contact + images');
  // favorites
  ok((await call('/favorites/3', { method: 'PUT', token: client.token })).s === 200, 'add favorite');
  ok((await call('/favorites', { token: client.token })).j.ids.includes(3), 'favorite listed');
  ok((await call('/favorites/3', { method: 'DELETE', token: client.token })).s === 204, 'remove favorite');
  // agent create/edit/delete
  r = await call('/properties', { method: 'POST', token: agent.token, body: { title: 'E2E Test Flat', location: 'Tanta - Test', type: 'apartment', price: 999000, bedrooms: 2, bathrooms: 1, area_m2: 90 } });
  ok(r.s === 201, 'agent creates property'); const pid = r.j.id;
  ok((await call('/properties', { method: 'POST', token: agent.token, body: { title: 'x', location: '', type: 'bad', price: -1 } })).s === 400, 'validation rejects bad property');
  r = await call(`/properties/${pid}`, { method: 'PUT', token: agent.token, body: { bedrooms: 3, title: 'E2E Test Flat 2' } }); ok(r.s === 200 && r.j.bedrooms === 3, 'agent edits property');
  ok((await call(`/properties/${pid}`, { method: 'PUT', token: (await login('khaled@rems.app', 'Agent@123')).token, body: { title: 'hack' } })).s === 403, 'other agent cannot edit');
  // purchase cycle
  r = await call('/purchase-requests', { method: 'POST', token: client.token, body: { propertyId: pid, note: 'e2e' } }); ok(r.s === 201, 'client sends request'); const rid = r.j.id;
  ok((await call('/purchase-requests', { method: 'POST', token: client.token, body: { propertyId: pid } })).s === 409, 'duplicate request blocked');
  ok((await call(`/properties/${pid}`, { method: 'DELETE', token: agent.token })).s === 409, 'cannot delete property with requests');
  ok((await call(`/purchase-requests/${rid}`, { method: 'PATCH', token: client.token, body: { state: 'accepted' } })).s === 403, 'client cannot accept');
  r = await call(`/purchase-requests/${rid}`, { method: 'PATCH', token: agent.token, body: { state: 'accepted' } }); ok(r.s === 200 && r.j.transactionId, 'agent accepts -> transaction'); const tid = r.j.transactionId;
  r = await call('/purchase-requests', { token: agent.token }); const row = r.j.find((x) => x.id === rid); ok(row.transaction_status === 'pending', 'agent sees transaction status');
  r = await call(`/transactions/${tid}/decision`, { method: 'PATCH', token: admin.token, body: { decision: 'approved', decision_note: 'ok' } }); ok(r.s === 200, 'admin approves');
  r = await call('/installments', { token: client.token }); ok(r.j.some((i) => i.transaction_id === tid), 'installments created for client');
  const inst = r.j.find((i) => i.transaction_id === tid);
  r = await call('/payments', { method: 'POST', token: admin.token, body: { installmentId: inst.id, amount: inst.amount } }); ok(r.s === 201, 'admin records payment');
  const payId = r.j.id;
  // ---- receipts ----
  r = await call(`/payments/${payId}/receipt`, { token: client.token });
  ok(r.s === 200 && /^RCPT-/.test(r.j.receipt_no) && r.j.amount > 0 && r.j.installment_no >= 1 && r.j.remaining < r.j.total_price && r.j.client_name, 'client reads own receipt');
  ok((await call(`/payments/${payId}/receipt`, { token: admin.token })).s === 200, 'admin reads receipt');
  ok((await call(`/payments/${payId}/receipt`, { token: agent.token })).s === 200, 'owning agent reads receipt');
  const other = await login('sara@example.com', 'Client@123');
  ok((await call(`/payments/${payId}/receipt`, { token: other.token })).s === 404, 'another client cannot read it');
  ok((await call(`/payments/${payId}/receipt`)).s === 401, 'receipt needs login');
  ok((await call('/installments', { token: client.token })).j.find((i) => i.id === inst.id).payment_id === payId, 'paid installment links to its payment');
  // ---- notifications ----
  r = await call('/notifications', { token: client.token });
  ok(r.s === 200 && r.j.items.some((n) => n.type === 'payment_received' && n.data.receipt_no), 'client is notified about the payment');
  const unread0 = r.j.unread; ok(unread0 >= 1, 'unread count');
  ok((await call('/notifications/read', { method: 'POST', token: client.token, body: {} })).s === 200 && (await call('/notifications', { token: client.token })).j.unread === 0, 'mark all read');
  // installment reminders: seeded clients have installments due soon or overdue; reminders are created once only
  const ra = await call('/notifications', { token: client.token }); const rb = await call('/notifications', { token: client.token });
  ok(ra.j.items.length === rb.j.items.length, 'reminders are not duplicated on every visit');
  // ---- visits ----
  const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 16);
  const avail = (await call('/properties?pageSize=10&status=available')).j.items.find((p) => p.agent_id === agent.user.id);
  ok(!!avail, 'found an available property of the agent');
  ok((await call('/visits', { method: 'POST', token: client.token, body: { propertyId: avail.id, visitAt: '2020-01-01T10:00' } })).s === 400, 'visit in the past rejected');
  ok((await call('/visits', { method: 'POST', token: client.token, body: { propertyId: avail.id, visitAt: 'tomorrow' } })).s === 400, 'bad visit time rejected');
  ok((await call('/visits', { method: 'POST', token: agent.token, body: { propertyId: avail.id, visitAt: tomorrow } })).s === 403, 'agent cannot book a visit');
  r = await call('/visits', { method: 'POST', token: client.token, body: { propertyId: avail.id, visitAt: tomorrow, note: 'e2e visit' } });
  ok(r.s === 201 && r.j.state === 'pending', 'client books a visit'); const vid = r.j.id;
  ok((await call('/visits', { method: 'POST', token: client.token, body: { propertyId: avail.id, visitAt: tomorrow } })).s === 409, 'duplicate open visit blocked');
  ok((await call('/visits', { token: client.token })).j.some((v) => v.id === vid && v.property_title), 'client lists own visit');
  ok((await call('/visits', { token: other.token })).j.every((v) => v.id !== vid), 'other client does not see it');
  ok((await call('/visits', { token: agent.token })).j.some((v) => v.id === vid), 'agent sees the visit on own property');
  ok((await call('/notifications', { token: agent.token })).j.items.some((n) => n.type === 'visit_requested'), 'agent notified of the request');
  ok((await call('/notifications', { token: admin.token })).j.items.some((n) => n.type === 'visit_requested'), 'admin notified of the request');
  ok((await call(`/visits/${vid}/decision`, { method: 'PATCH', token: agent.token, body: { decision: 'approved' } })).s === 403, 'agent cannot approve');
  ok((await call(`/visits/${vid}/attended`, { method: 'PATCH', token: agent.token })).s === 409, 'cannot mark attended before approval');
  ok((await call(`/visits/${vid}/decision`, { method: 'PATCH', token: admin.token, body: { decision: 'maybe' } })).s === 400, 'bad decision rejected');
  ok((await call(`/visits/${vid}/decision`, { method: 'PATCH', token: admin.token, body: { decision: 'approved', note: 'ok' } })).s === 200, 'admin approves the visit');
  ok((await call(`/visits/${vid}/decision`, { method: 'PATCH', token: admin.token, body: { decision: 'rejected' } })).s === 409, 'visit decided only once');
  ok((await call('/notifications', { token: client.token })).j.items.some((n) => n.type === 'visit_approved'), 'client notified of approval');
  ok((await call(`/visits/${vid}/attended`, { method: 'PATCH', token: other.token })).s === 403, 'client cannot confirm attendance');
  ok((await call(`/visits/${vid}/attended`, { method: 'PATCH', token: agent.token })).s === 200, 'agent confirms attendance');
  r = await call('/visits', { method: 'POST', token: client.token, body: { propertyId: avail.id, visitAt: tomorrow } });
  ok(r.s === 201, 'client can book again after the first is finished'); const vid2 = r.j.id;
  ok((await call(`/visits/${vid2}/cancel`, { method: 'PATCH', token: other.token })).s === 404, 'another client cannot cancel it');
  ok((await call(`/visits/${vid2}/cancel`, { method: 'PATCH', token: client.token })).s === 200, 'client cancels a visit');
  // dashboards
  r = await call('/agent/stats', { token: agent.token }); ok(r.s === 200 && r.j.monthly.length === 6, 'agent stats');
  r = await call('/admin/stats', { token: admin.token }); ok(r.s === 200 && r.j.users.total >= 6 && r.j.monthly.length === 6, 'admin stats');
  r = await call('/users?role=client&pageSize=2', { token: admin.token }); ok(r.s === 200 && r.j.items.length === 2 && r.j.total >= 3, 'admin lists users (paged)');
  r = await call('/audit-logs?pageSize=5', { token: admin.token }); ok(r.s === 200 && r.j.items.length === 5, 'activity log');
  // user management: disable -> blocked immediately
  const sara = (await login('sara@example.com', 'Client@123'));
  ok((await call(`/users/${sara.user.id}`, { method: 'PATCH', token: admin.token, body: { is_active: false } })).s === 200, 'admin disables user');
  ok((await call('/purchase-requests', { token: sara.token })).s === 403, 'disabled token rejected at once');
  ok((await call('/auth/login', { method: 'POST', body: { email: 'sara@example.com', password: 'Client@123' } })).s === 403, 'disabled user cannot log in');
  await call(`/users/${sara.user.id}`, { method: 'PATCH', token: admin.token, body: { is_active: true } });
  ok((await call(`/users/${admin.user.id}`, { method: 'PATCH', token: admin.token, body: { is_active: false } })).s === 400, 'admin cannot disable self');
  // profile
  r = await call('/auth/me', { method: 'PATCH', token: client.token, body: { phone: '01503809695', address: 'Tanta' } }); ok(r.s === 200, 'profile update');
  ok((await call('/auth/me', { method: 'PATCH', token: client.token, body: { phone: 'abc' } })).s === 400, 'profile validation');
  ok((await call('/auth/password', { method: 'POST', token: client.token, body: { current_password: 'wrong', new_password: 'Newpass@123' } })).s === 400, 'wrong current password rejected');
  // delete a fresh property
  r = await call('/properties', { method: 'POST', token: agent.token, body: { title: 'Delete Me', location: 'X', type: 'studio', price: 1000 } });
  ok((await call(`/properties/${r.j.id}`, { method: 'DELETE', token: agent.token })).s === 204, 'agent deletes unrequested property');
  // ---- Excel export / import ----
  const ExcelJS = require('exceljs');
  const raw = async (path, { method = 'GET', token, form } = {}) => {
    const rr = await fetch(B + path, { method, headers: token ? { Authorization: 'Bearer ' + token } : {}, body: form });
    return { s: rr.status, ct: rr.headers.get('content-type') || '', buf: Buffer.from(await rr.arrayBuffer()) };
  };
  for (const lang of ['ar', 'en']) {
    const x = await raw(`/reports/export.xlsx?lang=${lang}`, { token: admin.token });
    ok(x.s === 200 && x.ct.includes('spreadsheetml') && x.buf[0] === 0x50 && x.buf[1] === 0x4b, `admin exports .xlsx report (${lang})`);
    const wbx = new ExcelJS.Workbook(); await wbx.xlsx.load(x.buf);
    ok(wbx.worksheets.length === 4 && wbx.worksheets[1].rowCount > 5, `report has 4 sheets with data (${lang})`);
    if (lang === 'ar') ok(wbx.worksheets[1].views[0].rightToLeft === true && wbx.worksheets[1].getRow(1).getCell(2).value === 'العنوان', 'Arabic report is right-to-left with Arabic headings');
  }
  ok((await raw('/reports/export.xlsx', { token: agent.token })).s === 403, 'agent cannot export admin report');
  ok((await raw('/reports/export.xlsx', { token: client.token })).s === 403, 'client cannot export admin report');
  ok((await raw('/reports/export.xlsx')).s === 401, 'export needs login');
  const tpl = await raw('/properties/import/template.xlsx?lang=ar', { token: agent.token });
  ok(tpl.s === 200 && tpl.ct.includes('spreadsheetml'), 'agent downloads import template');
  ok((await raw('/properties/import/template.xlsx', { token: client.token })).s === 403, 'client cannot download import template');
  const mkXlsx = async (rows, headers = ['العنوان / Title', 'الموقع / Location', 'النوع / Type', 'السعر / Price', 'غرف النوم / Bedrooms', 'الحمامات / Bathrooms', 'المساحة / Area', 'الوصف / Description']) => {
    const w = new ExcelJS.Workbook(); const sh = w.addWorksheet('P'); sh.addRow(headers); rows.forEach((r) => sh.addRow(r)); return Buffer.from(await w.xlsx.writeBuffer());
  };
  const upload = (buf, token, q = '') => { const fd = new FormData(); fd.append('file', new Blob([buf]), 'p.xlsx'); return raw('/properties/import' + q, { method: 'POST', token, form: fd }); };
  const stamp = Date.now();
  const good = await mkXlsx([
    [`Import A ${stamp}`, 'Tanta - Test', 'شقة', 1500000, 3, 2, 120, 'first'],
    [`Import B ${stamp}`, 'Mansoura - Test', 'villa', '٢٬٥٠٠٬٠٠٠', '', '', '', ''],
    ['', 'Tanta', 'شقة', 100000, '', '', '', ''],            // missing title
    [`Import C ${stamp}`, 'Tanta', 'castle', 100000, '', '', '', ''], // bad type
    [`Import D ${stamp}`, 'Tanta', 'studio', -5, '', '', '', ''],      // bad price
    [`Import A ${stamp}`, 'Tanta - Test', 'duplex', 900000, '', '', '', ''], // duplicate of row 2 in same file
  ]);
  let imp = await upload(good, agent.token, '?dryRun=1'); let j = JSON.parse(imp.buf.toString());
  ok(imp.s === 200 && j.dryRun && j.valid === 2 && j.imported === 0 && j.errorCount === 4, 'import dry run: 2 valid, 4 errors, nothing saved');
  ok(j.errors.some((e) => e.row === 4 && e.field === 'title' && e.reason === 'missing') && j.errors.some((e) => e.row === 7 && e.reason === 'duplicate'), 'import errors name row and field');
  const before = (await call('/properties?status=all&pageSize=50&location=Import%20A%20' + stamp)).j.total;
  ok(before === 0, 'dry run saved nothing');
  imp = await upload(good, agent.token); j = JSON.parse(imp.buf.toString());
  ok(imp.s === 201 && j.imported === 2, 'import saves the 2 valid rows');
  r = await call('/properties?status=all&pageSize=50&location=' + encodeURIComponent('Import ') );
  const mine = r.j.items.filter((p) => String(p.title).includes(String(stamp)));
  ok(mine.length === 2 && mine.every((p) => p.status === 'available' && p.agent_id === agent.user.id), 'imported properties are available and owned by the agent');
  ok(mine.find((p) => p.title.startsWith('Import B')).price === 2500000 && mine.find((p) => p.title.startsWith('Import A')).type === 'apartment', 'Arabic digits and Arabic type names are understood');
  imp = await upload(good, agent.token, '?dryRun=1'); j = JSON.parse(imp.buf.toString());
  ok(j.valid === 0 && j.errors.filter((e) => e.reason === 'duplicate').length >= 2, 're-importing the same file is blocked as duplicates');
  ok((await upload(good, client.token)).s === 403, 'client cannot import');
  ok((await upload(Buffer.from('not an excel file'), agent.token)).s === 400, 'non-xlsx upload rejected');
  ok((await upload(await mkXlsx([['x']], ['Foo', 'Bar']), agent.token)).s === 400, 'file without required columns rejected');
  for (const p of mine) await call(`/properties/${p.id}`, { method: 'DELETE', token: agent.token });
  // register validation
  ok((await call('/auth/register', { method: 'POST', body: { full_name: 'T', email: 'bad', phone: '1', password: 'x' } })).s === 400, 'register validation');
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
