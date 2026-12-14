'use strict';
// Clay shop core: catalog + requests + custom orders + sales/expenses ledger.
// Host-agnostic: server.js (laptop, JSON file) and worker.js (Cloudflare, D1 + R2) both call handle(req, store).
const { Buffer } = require('node:buffer');
const config = require('./config.json');
const SHOP = { name: config.shopName || 'Clay Charms', tagline: config.tagline || '', whatsapp: config.whatsapp || '' };

// A store gives: load() -> { db, meta }, save(db, meta, files), getUpload(name) -> { body, type } | null
const emptyDb = () => ({ users: [], sessions: {}, products: [], requests: [], sales: [], expenses: [], resets: [], pushsubs: [], fails: {} });
let db, dirty, pendingFiles, events;
const save = () => { dirty = true; };

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const newId = () => hex(rand(6));
const now = () => new Date().toISOString();

// ---------- auth ----------
// PBKDF2 via WebCrypto: light enough for the Workers free plan's CPU budget. A 4-digit PIN can't be
// protected by hashing alone anyway; the real guard is the lockout below.
const PIN_ITER = 20000;
async function pbkdf2(pin, saltHex, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(saltHex.match(/../g), h => parseInt(h, 16));
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256)));
}
async function hashPin(pin) { const salt = hex(rand(16)); return `pbkdf2$${PIN_ITER}$${salt}$${await pbkdf2(pin, salt, PIN_ITER)}`; }
const sameHex = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function checkPin(pin, stored) {
  if (stored.startsWith('pbkdf2$')) { const [, iter, salt, h] = stored.split('$'); return sameHex(await pbkdf2(pin, salt, +iter), h); }
  const [salt, h] = stored.split(':'); // laptop-era scrypt hash, converted on this sign-in
  return sameHex(require('node:crypto').scryptSync(pin, salt, 32).toString('hex'), h);
}

// Owner account, created the first time the store has no admin, from ADMIN_PHONE / ADMIN_PIN / ADMIN_NAME
// (env vars or Worker secrets; never in this public repo). Without them no owner is created.
let SEED_ADMIN = null, VAPID_PUBLIC = '';
const setSeedAdmin = env => {
  if (env && env.ADMIN_PHONE && env.ADMIN_PIN) SEED_ADMIN = { phone: env.ADMIN_PHONE, pin: env.ADMIN_PIN, name: env.ADMIN_NAME || 'Owner' };
  if (env && env.VAPID_PUBLIC) VAPID_PUBLIC = env.VAPID_PUBLIC;
};
setSeedAdmin(typeof process !== 'undefined' ? process.env : null);
async function ensureAdmin() {
  if (!SEED_ADMIN || db.users.some(u => u.role === 'admin')) return;
  db.users.push({ id: newId(), name: SEED_ADMIN.name, phone: SEED_ADMIN.phone, pin: await hashPin(SEED_ADMIN.pin), role: 'admin', createdAt: now() });
  save();
}

// 4-digit PINs are guessable: lock a number after 5 misses for 15 min, and an IP after 20.
function locked(key) { const f = db.fails[key]; return f && f.until > Date.now(); }
function miss(key, limit) {
  const f = db.fails[key] || { n: 0, until: 0 };
  f.n++; if (f.n >= limit) { f.until = Date.now() + 15 * 60e3; f.n = 0; }
  db.fails[key] = f; save();
}

const SESSION_DAYS = 180;
function startSession(ctx, user) {
  const token = hex(rand(32));
  db.sessions[token] = { userId: user.id, exp: Date.now() + SESSION_DAYS * 864e5 };
  save();
  ctx.cookies.push(`sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${ctx.https ? '; Secure' : ''}`);
}
const sidOf = ctx => { const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(ctx.headers.cookie || ''); return m && m[1]; };
function currentUser(ctx) {
  const sid = sidOf(ctx), s = sid && db.sessions[sid];
  if (!s) return null;
  if (s.exp < Date.now()) { delete db.sessions[sid]; save(); return null; }
  return db.users.find(u => u.id === s.userId) || null;
}
const pubUser = u => u && { id: u.id, name: u.name, phone: u.phone, role: u.role, mustChange: !!u.mustChange };

// ---------- validation ----------
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = msg => { throw new HttpError(400, msg); };
function str(v, max, field, required = true) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) bad(`${field} is required`);
  if (s.length > max) bad(`${field} is too long`);
  return s;
}
function money(v, field, required = true) {
  if ((v === '' || v == null) && !required) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e8) bad(`${field} must be a valid amount`);
  return Math.round(n * 100) / 100;
}
function int(v, field, min = 1, max = 10000) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(`${field} must be a whole number`);
  return n;
}
const phoneOk = p => /^[6-9]\d{9}$/.test(p);
const dateOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d);

// Images arrive as data URLs (the browser shrinks them first).
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };
const UPLOAD_NAME = /^[a-f0-9]{12}\.(jpg|png|webp)$/;
function saveImages(list, max) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > max) bad(`Up to ${max} photos allowed`);
  return list.map(item => {
    if (typeof item === 'string' && item.startsWith('/uploads/') && UPLOAD_NAME.test(item.slice(9))) return item; // already stored
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(item || '');
    if (!m) bad('Unsupported photo');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 4 * 1024 * 1024) bad('Photo is too large');
    if (!MAGIC[ext].every((b, i) => buf[i] === b)) bad('Unsupported photo');
    const name = `${newId()}.${ext}`;
    pendingFiles.push({ name, buf, type: 'image/' + m[1] });
    return '/uploads/' + name;
  });
}

// ---------- routes ----------
const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:\w+/g, '([\\w-]+)') + '$'), fn });
const needUser = u => { if (!u) throw new HttpError(401, 'Please sign in first'); return u; };
const needAdmin = u => { if (!u || u.role !== 'admin') throw new HttpError(403, 'Admins only'); return u; };
const find = (list, id) => { const x = list.find(i => i.id === id); if (!x) throw new HttpError(404, 'Not found'); return x; };

route('GET', '/api/shop', () => SHOP);
route('GET', '/api/me', (ctx) => ({ user: pubUser(ctx.user) }));

route('POST', '/api/signup', async (ctx, body) => {
  const name = str(body.name, 60, 'Name');
  const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
  if (!phoneOk(phone)) bad('Enter a valid 10-digit mobile number');
  if (!/^\d{4}$/.test(body.pin || '')) bad('PIN must be 4 digits');
  if (db.users.some(u => u.phone === phone)) throw new HttpError(409, 'This number already has an account. Sign in instead.');
  const user = { id: newId(), name, phone, pin: await hashPin(body.pin), role: 'customer', createdAt: now() };
  db.users.push(user); save();
  startSession(ctx, user);
  return { user: pubUser(user) };
});

route('POST', '/api/login', async (ctx, body) => {
  const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
  const ipKey = 'ip:' + ctx.ip, phKey = 'ph:' + phone;
  if (locked(ipKey) || locked(phKey)) throw new HttpError(429, 'Too many wrong attempts. Try again in 15 minutes.');
  const user = db.users.find(u => u.phone === phone);
  const pin = String(body.pin || '');
  if (!user || !(await checkPin(pin, user.pin))) {
    miss(phKey, 5); miss(ipKey, 20);
    throw new HttpError(401, user ? 'Wrong PIN' : 'No account with this number. Sign up first.');
  }
  if (db.fails[phKey]) { delete db.fails[phKey]; save(); }
  if (!user.pin.startsWith('pbkdf2$')) { user.pin = await hashPin(pin); save(); } // upgrade laptop-era scrypt hash
  startSession(ctx, user);
  return { user: pubUser(user) };
});

route('POST', '/api/logout', (ctx) => {
  const sid = sidOf(ctx);
  if (sid && db.sessions[sid]) { delete db.sessions[sid]; save(); }
  ctx.cookies.push('sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  return { ok: true };
});

// PIN change (signed in). Signs out the user's other devices.
route('POST', '/api/pin', async (ctx, body) => {
  const u = needUser(ctx.user), key = 'ph:' + u.phone;
  if (!/^\d{4}$/.test(body.pin || '')) bad('New PIN must be 4 digits');
  if (locked(key)) throw new HttpError(429, 'Too many wrong attempts. Try again in 15 minutes.');
  if (!(await checkPin(String(body.current || ''), u.pin))) { miss(key, 5); throw new HttpError(401, 'Current PIN is wrong'); }
  u.pin = await hashPin(body.pin); delete u.mustChange;
  const sid = sidOf(ctx);
  for (const [k, s] of Object.entries(db.sessions)) if (s.userId === u.id && k !== sid) delete db.sessions[k];
  save();
  return { user: pubUser(u) };
});

// Forgot PIN: no SMS (costs money), so the customer asks and the owner, who can call or WhatsApp
// that number, sets a temporary PIN. The answer is the same whether or not the number exists.
route('POST', '/api/pin-reset', (ctx, body) => {
  const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
  if (!phoneOk(phone)) bad('Enter a valid 10-digit mobile number');
  const key = 'reset:' + phone;
  if (locked(key)) return { ok: true };
  miss(key, 3);
  const u = db.users.find(x => x.phone === phone);
  if (u && u.role !== 'admin' && !db.resets.some(r => r.userId === u.id && r.status === 'open')) {
    db.resets.push({ id: newId(), userId: u.id, name: u.name, phone: u.phone, status: 'open', createdAt: now() });
    save(); events.push('reset');
  }
  return { ok: true };
});
route('GET', '/api/resets', (ctx) => { needAdmin(ctx.user); return db.resets.filter(r => r.status === 'open'); });
route('POST', '/api/resets/:id', async (ctx, body, id) => {
  needAdmin(ctx.user);
  const r = find(db.resets, id);
  if (r.status !== 'open') bad('Already handled');
  if (body.dismiss) { r.status = 'dismissed'; r.closedAt = now(); save(); return r; }
  if (!/^\d{4}$/.test(body.pin || '')) bad('Temporary PIN must be 4 digits');
  const u = find(db.users, r.userId);
  u.pin = await hashPin(body.pin); u.mustChange = true;
  for (const [k, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[k];
  delete db.fails['ph:' + u.phone];
  r.status = 'done'; r.closedAt = now(); save();
  return r;
});

// Owner alerts (web push). Only push services' own hosts are accepted as endpoints.
const PUSH_HOSTS = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
route('GET', '/api/push/key', () => ({ key: VAPID_PUBLIC }));
route('POST', '/api/push/subscribe', (ctx, body) => {
  const u = needAdmin(ctx.user), ep = String(body.endpoint || '');
  if (ep.length > 1000 || !PUSH_HOSTS.test(ep)) bad('This browser\'s push service is not supported');
  if (!db.pushsubs.some(x => x.endpoint === ep)) { db.pushsubs.push({ id: newId(), userId: u.id, endpoint: ep, createdAt: now() }); save(); }
  return { ok: true };
});
route('POST', '/api/push/unsubscribe', (ctx, body) => {
  needAdmin(ctx.user);
  const n = db.pushsubs.length; db.pushsubs = db.pushsubs.filter(x => x.endpoint !== body.endpoint);
  if (db.pushsubs.length !== n) save();
  return { ok: true };
});
route('POST', '/api/push/test', (ctx) => { needAdmin(ctx.user); events.push('test'); return { devices: db.pushsubs.length }; });
// What the alert says: the newest new request or open PIN reset.
route('GET', '/api/push/latest', (ctx) => {
  needAdmin(ctx.user);
  const items = [
    ...db.requests.filter(r => r.status === 'new').map(r => ({ at: r.createdAt, title: 'New request from ' + r.name, body: (r.type === 'custom' ? 'Custom ' + (r.custom.kind || 'piece').toLowerCase() + ': ' + r.custom.description.slice(0, 80) : r.productName + (r.qty > 1 ? ' × ' + r.qty : '')), tag: 'req-' + r.id })),
    ...db.resets.filter(r => r.status === 'open').map(r => ({ at: r.createdAt, title: r.name + ' forgot their PIN', body: 'Tap to send a temporary PIN', tag: 'reset-' + r.id })),
  ].sort((a, b) => (b.at > a.at ? 1 : -1));
  const open = items.length;
  const n = items[0] || { title: SHOP.name, body: 'Alerts are on. New requests will show up here.', tag: 'clay-test' };
  return { title: n.title, body: open > 1 ? n.body + ` (+${open - 1} more waiting)` : n.body, tag: n.tag, url: '/#requests' };
});

// Products
route('GET', '/api/products', (ctx) => {
  const admin = ctx.user && ctx.user.role === 'admin';
  return db.products.filter(p => admin || p.status !== 'hidden').sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
});
function productFields(body, p) {
  if ('name' in body || !p.name) p.name = str(body.name, 80, 'Name');
  if ('description' in body || p.description == null) p.description = str(body.description, 1500, 'Description', false);
  if ('price' in body || p.price == null) p.price = money(body.price, 'Price');
  if ('category' in body || !p.category) p.category = str(body.category, 30, 'Category', false) || 'Keychains';
  if ('status' in body) { if (!['available', 'soldout', 'hidden'].includes(body.status)) bad('Bad status'); p.status = body.status; }
  if ('images' in body) { p.images = saveImages(body.images, 8); if (!p.images.length) bad('Add at least one photo'); }
}
route('POST', '/api/products', (ctx, body) => {
  needAdmin(ctx.user);
  const p = { id: newId(), status: 'available', createdAt: now() };
  if (!body.images || !body.images.length) bad('Add at least one photo');
  productFields(body, p);
  p.updatedAt = now();
  db.products.push(p); save();
  return p;
});
route('PATCH', '/api/products/:id', (ctx, body, id) => {
  needAdmin(ctx.user);
  const p = find(db.products, id);
  productFields(body, p);
  p.updatedAt = now(); save();
  return p;
});
route('DELETE', '/api/products/:id', (ctx, body, id) => {
  needAdmin(ctx.user);
  find(db.products, id);
  db.products = db.products.filter(p => p.id !== id); save(); // photos kept: old requests still show them
  return { ok: true };
});

// Requests (orders + custom)
route('POST', '/api/requests', (ctx, body) => {
  const user = needUser(ctx.user);
  const r = {
    id: newId(), userId: user.id, name: user.name, phone: user.phone,
    qty: int(body.qty ?? 1, 'Quantity', 1, 500),
    note: str(body.note, 1000, 'Note', false),
    address: str(body.address, 400, 'Address', false),
    contact: ['whatsapp', 'call'].includes(body.contact) ? body.contact : 'whatsapp',
    status: 'new', createdAt: now(), updatedAt: now(),
  };
  if (body.type === 'custom') {
    r.type = 'custom';
    const description = str(body.description, 3000, 'Description');
    if (description.length < 20) bad('Please describe what you want in a bit more detail');
    r.custom = {
      kind: str(body.kind, 40, 'Type', false),
      description,
      budget: money(body.budget, 'Budget', false),
      neededBy: dateOk(body.neededBy || '') ? body.neededBy : '',
      images: saveImages(body.images, 4),
    };
  } else {
    const p = find(db.products, String(body.productId || ''));
    if (p.status !== 'available') bad('This piece is not available right now');
    Object.assign(r, { type: 'product', productId: p.id, productName: p.name, productImage: p.images[0], unitPrice: p.price });
  }
  db.requests.push(r); save(); events.push('request');
  return r;
});
route('GET', '/api/requests', (ctx) => {
  const user = needUser(ctx.user);
  return db.requests.filter(r => user.role === 'admin' || r.userId === user.id).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
});
route('PATCH', '/api/requests/:id', (ctx, body, id) => {
  const user = needUser(ctx.user);
  const r = find(db.requests, id);
  if (user.role !== 'admin') {
    if (r.userId !== user.id) throw new HttpError(404, 'Not found');
    if (body.status !== 'cancelled' || r.status !== 'new') bad('You can only cancel a request that is not yet accepted');
    r.status = 'cancelled'; r.updatedAt = now(); save();
    return r;
  }
  if (r.status === 'done') {
    // Undo "Mark done": drop the recorded sale and put the request back in progress.
    if (body.status !== 'accepted') bad('This request is already completed. Undo it first.');
    db.sales = db.sales.filter(x => x.id !== r.saleId);
    delete r.saleId; delete r.amount;
    r.status = 'accepted'; r.updatedAt = now(); save();
    return r;
  }
  if ('adminNote' in body) r.adminNote = str(body.adminNote, 1000, 'Note', false);
  if ('quote' in body) r.quote = money(body.quote, 'Quote', false);
  if ('status' in body) {
    if (!['new', 'accepted', 'done', 'cancelled'].includes(body.status)) bad('Bad status');
    if (body.status === 'done') {
      const sale = {
        id: newId(), requestId: r.id, productId: r.productId || null, type: r.type,
        title: r.type === 'custom' ? `Custom: ${r.custom.kind || r.custom.description.slice(0, 40)}` : r.productName,
        image: r.productImage || (r.custom && r.custom.images[0]) || null,
        qty: r.qty, amount: money(body.amount, 'Amount'),
        customerName: r.name, phone: r.phone, date: dateOk(body.date || '') ? body.date : now().slice(0, 10), createdAt: now(),
      };
      db.sales.push(sale);
      r.saleId = sale.id; r.amount = sale.amount;
    }
    r.status = body.status;
  }
  r.updatedAt = now(); save();
  return r;
});

// Sales
route('GET', '/api/sales', (ctx) => { needAdmin(ctx.user); return [...db.sales].sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1)); });
route('PATCH', '/api/sales/:id', (ctx, body, id) => {
  needAdmin(ctx.user);
  const s = find(db.sales, id);
  if ('amount' in body) s.amount = money(body.amount, 'Amount');
  if ('date' in body) { if (!dateOk(body.date)) bad('Bad date'); s.date = body.date; }
  const r = db.requests.find(x => x.id === s.requestId); if (r) r.amount = s.amount;
  save(); return s;
});

// Expenses
function expenseFields(body, e) {
  e.name = str(body.name, 100, 'Item name');
  e.qty = str(String(body.qty ?? ''), 30, 'Quantity', false); // free text: "2 packs", "500 g"
  e.price = money(body.price, 'Price');
  e.date = dateOk(body.date || '') ? body.date : now().slice(0, 10);
}
route('GET', '/api/expenses', (ctx) => { needAdmin(ctx.user); return [...db.expenses].sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1)); });
route('POST', '/api/expenses', (ctx, body) => {
  needAdmin(ctx.user);
  const e = { id: newId(), createdAt: now() }; expenseFields(body, e);
  db.expenses.push(e); save(); return e;
});
route('PATCH', '/api/expenses/:id', (ctx, body, id) => {
  needAdmin(ctx.user);
  const e = find(db.expenses, id); expenseFields(body, e); e.updatedAt = now(); save(); return e;
});
route('DELETE', '/api/expenses/:id', (ctx, body, id) => {
  needAdmin(ctx.user); find(db.expenses, id);
  db.expenses = db.expenses.filter(e => e.id !== id); save(); return { ok: true };
});

// ---------- request handling ----------
const MAX_BODY = 5.5 * 1024 * 1024;
const UPLOAD_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// req: { method, pathname, headers (lower-case), body: Buffer, ip, https }. Static files are the host's job.
async function handle(req, store) {
  if (req.pathname === '/healthz') return { status: 200, headers: { 'Content-Type': 'text/plain' }, body: 'ok' };
  if (req.pathname.startsWith('/uploads/')) {
    const name = req.pathname.slice(9);
    const f = UPLOAD_NAME.test(name) && await store.getUpload(name);
    if (!f) return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: 'Not found' };
    return { status: 200, headers: { 'Content-Type': UPLOAD_TYPES[name.split('.')[1]], 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }, body: f.body };
  }
  const json = (status, obj, cookies = []) => ({ status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cookies, body: JSON.stringify(obj) });
  try {
    const r = routes.find(x => x.method === req.method && x.re.test(req.pathname));
    if (!r) return json(404, { error: 'Not found' });
    // JSON-only writes + SameSite cookie keep other sites from posting on a user's behalf.
    if (!['GET', 'DELETE'].includes(req.method) && !/^application\/json/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'JSON expected');
    if (req.body.length > MAX_BODY) throw new HttpError(413, 'Upload too large');
    let body = {};
    if (req.method !== 'GET' && req.method !== 'DELETE' && req.body.length) {
      try { body = JSON.parse(req.body.toString('utf8')); } catch { throw new HttpError(400, 'Bad JSON'); }
    }
    const loaded = await store.load();
    db = { ...emptyDb(), ...loaded.db }; dirty = false; pendingFiles = []; events = [];
    await ensureAdmin();
    const ctx = { headers: req.headers, ip: req.ip, https: req.https, cookies: [] };
    ctx.user = currentUser(ctx);
    let result, err;
    try { result = await r.fn(ctx, body, ...r.re.exec(req.pathname).slice(1)); } catch (e) { err = e; }
    if (dirty || pendingFiles.length) await store.save(db, loaded.meta, pendingFiles); // also keeps lockout counters when the route failed
    if (err) throw err;
    return { ...json(200, result, ctx.cookies), events };
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    return json(e instanceof HttpError ? e.code : 500, { error: e instanceof HttpError ? e.message : 'Something went wrong' });
  }
}

module.exports = { setSeedAdmin, handle, emptyDb, SHOP, MAX_BODY, hashPin, checkPin };
