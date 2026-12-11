'use strict';
/**
 * Excel features:
 *  - GET  /api/reports/export.xlsx            (admin)  real .xlsx report, Arabic or English, RTL sheets for Arabic
 *  - GET  /api/properties/import/template.xlsx (agent) blank import template with instructions
 *  - POST /api/properties/import               (agent) import properties from .xlsx (?dryRun=1 only checks the file)
 */
const ExcelJS = require('exceljs');
const multer = require('multer');

const MAX_ROWS = 500;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const L = {
  ar: {
    rtl: true,
    sheetSummary: 'الملخص', sheetProps: 'العقارات', sheetClients: 'العملاء', sheetPays: 'المدفوعات', sheetTemplate: 'العقارات', sheetHelp: 'تعليمات',
    title: 'تقرير النظام', generated: 'تاريخ التقرير', metric: 'البند', value: 'القيمة',
    totalProps: 'إجمالي العقارات', totalValue: 'إجمالي قيمة العقارات (ج.م)', clients: 'عدد العملاء', payCount: 'عدد المدفوعات', payTotal: 'إجمالي المدفوعات (ج.م)',
    id: 'الرقم', propTitle: 'العنوان', location: 'الموقع', type: 'النوع', price: 'السعر (ج.م)', beds: 'غرف النوم', baths: 'الحمامات', area: 'المساحة (م²)', status: 'الحالة', agent: 'الوكيل', created: 'تاريخ التسجيل', description: 'الوصف',
    client: 'العميل', email: 'البريد الإلكتروني', phone: 'الهاتف', requests: 'عدد الطلبات', approved: 'المعاملات المعتمدة',
    receipt: 'رقم الإيصال', property: 'العقار', due: 'تاريخ الاستحقاق', amount: 'المبلغ (ج.م)', paidAt: 'تاريخ الدفع',
    types: { apartment: 'شقة', duplex: 'دوبلكس', studio: 'استوديو', villa: 'فيلا' },
    statuses: { available: 'متاح', reserved: 'محجوز', sold: 'مباع', rented: 'مؤجر' },
    help: [
      'تعليمات الاستيراد',
      'اكتب كل عقار في صف واحد في ورقة "العقارات"، وابدأ من الصف الثاني (الصف الأول عناوين الأعمدة، لا تغيّره).',
      'الحقول المطلوبة: العنوان، الموقع، النوع، السعر.',
      'النوع: شقة أو دوبلكس أو استوديو أو فيلا (أو apartment / duplex / studio / villa).',
      'السعر رقم أكبر من صفر. غرف النوم والحمامات والمساحة اختيارية.',
      `الحد الأقصى ${MAX_ROWS} عقار في الملف الواحد. كل العقارات المستوردة تُسجّل بحالة "متاح" وتحت حسابك.`,
      'بعد الرفع يعرض الموقع ملخصًا بالصفوف الصحيحة والصفوف التي فيها أخطاء قبل أي حفظ.',
    ],
  },
  en: {
    rtl: false,
    sheetSummary: 'Summary', sheetProps: 'Properties', sheetClients: 'Clients', sheetPays: 'Payments', sheetTemplate: 'Properties', sheetHelp: 'Instructions',
    title: 'System report', generated: 'Report date', metric: 'Item', value: 'Value',
    totalProps: 'Total properties', totalValue: 'Total property value (EGP)', clients: 'Clients', payCount: 'Payments', payTotal: 'Total payments (EGP)',
    id: 'ID', propTitle: 'Title', location: 'Location', type: 'Type', price: 'Price (EGP)', beds: 'Bedrooms', baths: 'Bathrooms', area: 'Area (m²)', status: 'Status', agent: 'Agent', created: 'Created', description: 'Description',
    client: 'Client', email: 'Email', phone: 'Phone', requests: 'Requests', approved: 'Approved transactions',
    receipt: 'Receipt no.', property: 'Property', due: 'Due date', amount: 'Amount (EGP)', paidAt: 'Paid at',
    types: { apartment: 'Apartment', duplex: 'Duplex', studio: 'Studio', villa: 'Villa' },
    statuses: { available: 'Available', reserved: 'Reserved', sold: 'Sold', rented: 'Rented' },
    help: [
      'Import instructions',
      'Put one property per row in the "Properties" sheet, starting at row 2 (row 1 holds the column titles, do not change it).',
      'Required: title, location, type, price.',
      'Type: apartment, duplex, studio or villa (Arabic names also work).',
      'Price is a number greater than 0. Bedrooms, bathrooms and area are optional.',
      `At most ${MAX_ROWS} properties per file. Imported properties are registered as "Available" under your account.`,
      'After upload the site shows which rows are valid and which have errors before anything is saved.',
    ],
  },
};
const langOf = (req) => (String(req.query.lang || '').toLowerCase() === 'en' ? 'en' : 'ar');

const NAVY = 'FF101F35', GOLD = 'FFC49A45', ZEBRA = 'FFF5F6F9';
const thin = { style: 'thin', color: { argb: 'FFE2E7EF' } };

function styleHeader(ws, cols) {
  const row = ws.getRow(1);
  row.height = 26;
  row.eachCell((c) => {
    c.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = { bottom: { style: 'medium', color: { argb: GOLD } } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols } };
}
function styleBody(ws, startRow = 2) {
  ws.eachRow((row, n) => {
    if (n < startRow) return;
    row.eachCell({ includeEmpty: true }, (c) => {
      c.font = { name: 'Arial', size: 11 };
      c.border = { bottom: thin };
      if (!c.alignment) c.alignment = { vertical: 'middle' };
      if (n % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA } };
    });
  });
}
function newSheet(wb, name, L1, widths) {
  const ws = wb.addWorksheet(name, { views: [{ rightToLeft: L1.rtl, state: 'frozen', ySplit: 1 }], properties: { tabColor: { argb: GOLD } } });
  ws.columns = widths.map((w) => ({ width: w }));
  return ws;
}
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');

/* ---- reading an uploaded sheet ---- */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toLatinDigits = (s) => String(s).replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[٫]/g, '.').replace(/[٬،]/g, ',');
function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
    if (v.result !== undefined) return cellText(v.result);
    if (v.text !== undefined) return cellText(v.text);
    return '';
  }
  return String(v).trim();
}
const norm = (s) => String(s).toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9\u0600-\u06FF]/g, '');
const HEADER_KEYS = [
  ['title', ['title', 'عنوان']], ['location', ['location', 'موقع']], ['type', ['type', 'نوع']], ['price', ['price', 'سعر']],
  ['bedrooms', ['bedroom', 'غرف']], ['bathrooms', ['bathroom', 'حمام']], ['area_m2', ['area', 'مساحه']], ['description', ['description', 'وصف']],
];
const TYPE_WORDS = {
  apartment: ['apartment', 'flat', 'شقه'], duplex: ['duplex', 'دوبلكس'], studio: ['studio', 'استوديو', 'ستوديو'], villa: ['villa', 'فيلا'],
};
function parseType(raw) {
  const n = norm(raw);
  for (const [k, words] of Object.entries(TYPE_WORDS)) if (words.some((w) => n === norm(w))) return k;
  return raw;
}

function install(app, h) {
  const { authRequired, requireRole, err, db, PROPERTY_SELECT, validatePropertyInput, audit, now, numOrNull } = h;
  const uploadXlsx = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

  /* ---------------------------- admin report export ---------------------------- */
  app.get('/api/reports/export.xlsx', authRequired, requireRole('admin'), async (req, res) => {
    const T = L[langOf(req)];
    const props = await db.all(`${PROPERTY_SELECT} ORDER BY p.created_at DESC, p.id DESC`);
    const clients = await db.all(`
      SELECT u.full_name, u.email, u.phone,
        (SELECT COUNT(*) FROM purchase_requests r WHERE r.client_id = u.id) AS request_count,
        (SELECT COUNT(*) FROM transactions t JOIN purchase_requests r ON r.id = t.request_id WHERE r.client_id = u.id AND t.status = 'approved') AS approved_count
      FROM users u WHERE u.role = 'client' ORDER BY request_count DESC, u.id`);
    const pays = await db.all(`
      SELECT p.receipt_no, p.amount, p.paid_at, i.due_date, pr.title AS property_title, c.full_name AS client_name
      FROM payments p
      JOIN installments i ON i.id = p.installment_id
      JOIN transactions t ON t.id = i.transaction_id
      JOIN purchase_requests r ON r.id = t.request_id
      JOIN properties pr ON pr.id = r.property_id
      JOIN users c ON c.id = r.client_id
      ORDER BY p.paid_at DESC`);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'REMS';
    wb.created = new Date();

    // summary
    const s = newSheet(wb, T.sheetSummary, T, [38, 24]);
    s.addRow([T.metric, T.value]);
    const sum = [
      [T.totalProps, props.length],
      [T.totalValue, props.reduce((a, p) => a + Number(p.price || 0), 0)],
      ...['available', 'reserved', 'rented', 'sold'].map((k) => [T.statuses[k], props.filter((p) => p.status === k).length]),
      [T.clients, clients.length],
      [T.payCount, pays.length],
      [T.payTotal, pays.reduce((a, p) => a + Number(p.amount || 0), 0)],
      [T.generated, new Date().toISOString().slice(0, 10)],
    ];
    sum.forEach((r) => s.addRow(r));
    styleHeader(s, 2); styleBody(s);
    s.eachRow((row, n) => { if (n > 1) { row.getCell(1).font = { name: 'Arial', bold: true, size: 11 }; row.getCell(2).alignment = { horizontal: 'center' }; } });
    s.getCell('B3').numFmt = '#,##0';
    s.getCell(`B${sum.length}`).numFmt = '#,##0';
    s.autoFilter = undefined;

    // properties
    const ps = newSheet(wb, T.sheetProps, T, [8, 34, 28, 14, 18, 12, 12, 14, 14, 22, 14]);
    ps.addRow([T.id, T.propTitle, T.location, T.type, T.price, T.beds, T.baths, T.area, T.status, T.agent, T.created]);
    props.forEach((p) => ps.addRow([p.id, p.title, p.location, T.types[p.type] || p.type, Number(p.price), p.bedrooms, p.bathrooms, p.area_m2 == null ? null : Number(p.area_m2), T.statuses[p.status] || p.status, p.agent_name, dateOnly(p.created_at)]));
    styleHeader(ps, 11); styleBody(ps);
    ps.getColumn(5).numFmt = '#,##0';

    // clients
    const cs = newSheet(wb, T.sheetClients, T, [30, 32, 18, 14, 20]);
    cs.addRow([T.client, T.email, T.phone, T.requests, T.approved]);
    clients.forEach((c) => cs.addRow([c.full_name, c.email, String(c.phone || ''), Number(c.request_count), Number(c.approved_count)]));
    styleHeader(cs, 5); styleBody(cs);
    cs.getColumn(3).alignment = { horizontal: 'center' };

    // payments
    const pa = newSheet(wb, T.sheetPays, T, [18, 28, 34, 16, 18, 20]);
    pa.addRow([T.receipt, T.client, T.property, T.due, T.amount, T.paidAt]);
    pays.forEach((p) => pa.addRow([p.receipt_no, p.client_name, p.property_title, dateOnly(p.due_date), Number(p.amount), dateOnly(p.paid_at)]));
    styleHeader(pa, 6); styleBody(pa);
    pa.getColumn(5).numFmt = '#,##0';

    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="rems-report-${langOf(req)}.xlsx"`);
    res.setHeader('Cache-Control', 'no-store');
    await wb.xlsx.write(res);
    res.end();
  });

  /* ------------------------------- import template ------------------------------ */
  app.get('/api/properties/import/template.xlsx', authRequired, requireRole('agent'), async (req, res) => {
    const lang = langOf(req); const T = L[lang];
    const wb = new ExcelJS.Workbook();
    wb.creator = 'REMS';
    const ws = newSheet(wb, T.sheetTemplate, T, [34, 28, 14, 16, 12, 12, 14, 44]);
    const other = lang === 'ar' ? L.en : L.ar;
    ws.addRow([`${T.propTitle} / ${other.propTitle}`, `${T.location} / ${other.location}`, `${T.type} / ${other.type}`, `${T.price} / ${other.price}`,
      `${T.beds} / ${other.beds}`, `${T.baths} / ${other.baths}`, `${T.area} / ${other.area}`, `${T.description} / ${other.description}`]);
    styleHeader(ws, 8);
    ws.getRow(1).height = 38;
    const typeList = `"${Object.values(T.types).join(',')}"`;
    for (let r = 2; r <= MAX_ROWS + 1; r++) {
      ws.getCell(`C${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [typeList] };
      ws.getCell(`D${r}`).dataValidation = { type: 'decimal', operator: 'greaterThan', allowBlank: true, formulae: [0], showErrorMessage: true, error: lang === 'ar' ? 'السعر لازم يكون رقم أكبر من صفر' : 'Price must be a number greater than 0' };
    }
    ws.getColumn(4).numFmt = '#,##0';
    const help = wb.addWorksheet(T.sheetHelp, { views: [{ rightToLeft: T.rtl }] });
    help.getColumn(1).width = 100;
    T.help.forEach((line, i) => {
      const c = help.addRow([line]).getCell(1);
      c.alignment = { wrapText: true, vertical: 'top' };
      c.font = i === 0 ? { name: 'Arial', bold: true, size: 14, color: { argb: NAVY } } : { name: 'Arial', size: 11 };
    });
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="rems-properties-template-${lang}.xlsx"`);
    res.setHeader('Cache-Control', 'no-store');
    await wb.xlsx.write(res);
    res.end();
  });

  /* ---------------------------------- import ----------------------------------- */
  app.post('/api/properties/import', authRequired, requireRole('agent'), uploadXlsx.single('file'), async (req, res) => {
    const f = req.file;
    if (!f || !f.buffer || f.buffer.length < 4 || f.buffer[0] !== 0x50 || f.buffer[1] !== 0x4b)
      return err(res, 400, 'INVALID_FILE', 'Please upload an Excel (.xlsx) file.');
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(f.buffer); } catch { return err(res, 400, 'INVALID_FILE', 'Could not read this file. Please upload a valid .xlsx file.'); }
    const ws = wb.worksheets[0];
    if (!ws) return err(res, 400, 'INVALID_FILE', 'The workbook has no sheets.');

    // map columns by header text (Arabic or English)
    const colOf = {};
    ws.getRow(1).eachCell((c, n) => {
      const h = norm(cellText(c.value));
      for (const [key, words] of HEADER_KEYS) if (!colOf[key] && words.some((w) => h.includes(norm(w)))) colOf[key] = n;
    });
    const missing = ['title', 'location', 'type', 'price'].filter((k) => !colOf[k]);
    if (missing.length) return err(res, 400, 'MISSING_COLUMNS', 'Missing required columns: ' + missing.join(', '), missing.map((m) => ({ field: m, message: 'Column not found' })));
    if (ws.actualRowCount - 1 > MAX_ROWS || ws.rowCount > MAX_ROWS + 50) return err(res, 400, 'TOO_MANY_ROWS', `At most ${MAX_ROWS} rows per file.`);

    const rows = []; const errors = []; const seen = new Set();
    const mine = await db.all('SELECT title, location FROM properties WHERE agent_id = ?', [req.user.id]);
    const exists = new Set(mine.map((p) => `${norm(p.title)}|${norm(p.location)}`));
    for (let n = 2; n <= ws.rowCount; n++) {
      const row = ws.getRow(n);
      const get = (k) => (colOf[k] ? cellText(row.getCell(colOf[k]).value) : '');
      const raw = Object.fromEntries(HEADER_KEYS.map(([k]) => [k, get(k)]));
      if (Object.values(raw).every((v) => v === '')) continue;
      const b = {
        title: raw.title, location: raw.location, type: parseType(raw.type),
        price: toLatinDigits(raw.price).replace(/,/g, ''), description: raw.description,
        bedrooms: toLatinDigits(raw.bedrooms), bathrooms: toLatinDigits(raw.bathrooms), area_m2: toLatinDigits(raw.area_m2).replace(/,/g, ''),
      };
      const details = validatePropertyInput(b);
      if (details.length) { details.forEach((d) => errors.push({ row: n, field: d.field, reason: raw[d.field] === '' ? 'missing' : 'invalid' })); continue; }
      const key = `${norm(b.title)}|${norm(b.location)}`;
      if (exists.has(key) || seen.has(key)) { errors.push({ row: n, field: 'title', reason: 'duplicate' }); continue; }
      seen.add(key);
      rows.push({ n, b });
    }
    const dryRun = ['1', 'true'].includes(String(req.query.dryRun || ''));
    let imported = 0;
    if (!dryRun) {
      for (const { b } of rows) {
        const { insertId } = await db.run(
          'INSERT INTO properties (agent_id, title, location, type, price, description, status, bedrooms, bathrooms, area_m2, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          [req.user.id, String(b.title).trim(), String(b.location).trim(), b.type, Number(b.price), b.description || null, 'available',
            numOrNull(b.bedrooms), numOrNull(b.bathrooms), numOrNull(b.area_m2), now(), now()]);
        await audit(req.user.id, 'create', 'property', insertId);
        imported += 1;
      }
    }
    res.status(dryRun ? 200 : 201).json({ dryRun, total: rows.length + new Set(errors.map((e) => e.row)).size, valid: rows.length, imported, errors: errors.slice(0, 100), errorCount: errors.length });
  });
}

module.exports = { install };
