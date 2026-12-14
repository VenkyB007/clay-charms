// Prototype-only backend: same routes as server.js, kept in this browser's localStorage.
{
const Q = new URLSearchParams(location.search);
const KEY = 'cc.proto.v1' + (Q.get('os') ? '.' + Q.get('os') : '');
const pad = n => String(n).padStart(2, '0');
const day = off => { const d = new Date(); d.setDate(d.getDate() - off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const id = () => Math.random().toString(16).slice(2, 14);
const I = window.SEED_IMG;

function seed() {
  const P = [
    { id: 'p1', name: 'Shinchan & Shiro keychain', price: 249, category: 'Keychains', images: [I.shinchan], description: 'Shinchan in his red tee hugging Shiro. Glossy glaze finish on a silver ring.\nAbout 6 cm tall.', status: 'available', createdAt: ago(30) },
    { id: 'p2', name: 'Bunny in blue overalls charm', price: 179, category: 'Charms', images: [I.bunny], description: 'Soft pink bunny with a twisted scarf and flower buttons. Comes with a loop for bags or zips.\nAbout 4.5 cm tall.', status: 'available', createdAt: ago(40) },
    { id: 'p3', name: 'Bear & panda keychain pair', price: 349, category: 'Keychains', images: [I['bear-panda']], description: 'A brown bear with a dango stick and a panda holding a heart. Perfect for best friends or couples.\nSet of 2.', status: 'available', createdAt: ago(50) },
  ];
  return {
    users: [
      { id: 'admin', name: 'Sowjanya', phone: '9000000000', role: 'admin' },
      { id: 'demo', name: 'Priya Sharma', phone: '9876543210', role: 'customer', pin: '1234' },
      { id: 'u2', name: 'Rahul Varma', phone: '9123456780', role: 'customer' },
    ],
    me: null,
    products: P,
    requests: [
      { id: 'r1', type: 'custom', userId: 'u2', name: 'Rahul Varma', phone: '9123456780', qty: 2, note: '', address: 'Madhapur, Hyderabad', contact: 'whatsapp', status: 'new', createdAt: ago(3), updatedAt: ago(3),
        custom: { kind: 'Couple / gift set', description: 'Two keychains of me and my wife for our anniversary. Me in a blue shirt with glasses, her in a yellow saree. Names "Rahul" and "Anu" on small hearts.', budget: 600, neededBy: day(-10), images: [] } },
      { id: 'r2', type: 'product', userId: 'demo', name: 'Priya Sharma', phone: '9876543210', productId: 'p2', productName: P[1].name, productImage: I.bunny, unitPrice: 179, qty: 3, note: 'Can one be in pink overalls?', address: '', contact: 'call', status: 'accepted', createdAt: ago(26), updatedAt: ago(20) },
      { id: 'r3', type: 'product', userId: 'u2', name: 'Rahul Varma', phone: '9123456780', productId: 'p1', productName: P[0].name, productImage: I.shinchan, unitPrice: 249, qty: 1, note: '', address: '', contact: 'whatsapp', status: 'done', amount: 249, saleId: 's1', createdAt: ago(24 * 9), updatedAt: ago(24 * 8) },
    ],
    sales: [
      { id: 's1', requestId: 'r3', title: P[0].name, image: I.shinchan, qty: 1, amount: 249, customerName: 'Rahul Varma', phone: '9123456780', date: day(8), createdAt: ago(24 * 8) },
      { id: 's2', requestId: null, title: P[2].name, image: I['bear-panda'], qty: 2, amount: 650, customerName: 'Priya Sharma', phone: '9876543210', date: day(40), createdAt: ago(24 * 40) },
    ],
    expenses: [
      { id: 'e1', name: 'Polymer clay, assorted colours', qty: '10 blocks', price: 850, date: day(12), createdAt: ago(24 * 12) },
      { id: 'e2', name: 'Keychain rings', qty: '50 pcs', price: 220, date: day(12), createdAt: ago(24 * 12) },
      { id: 'e3', name: 'Gloss varnish', qty: '1 bottle', price: 180, date: day(45), createdAt: ago(24 * 45) },
    ],
  };
}
let db; try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!db) db = seed();
if (Q.get('as')) db.me = Q.get('as') === 'admin' ? 'admin' : Q.get('as') === 'guest' ? null : 'demo';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const err = (m, status = 400) => { throw Object.assign(new Error(m), { status }); };
const pub = u => u && { id: u.id, name: u.name, phone: u.phone, role: u.role };
const me = () => db.users.find(u => u.id === db.me) || null;
const admin = () => { const u = me(); if (!u || u.role !== 'admin') err('Admins only', 403); return u; };
const find = (l, i) => l.find(x => x.id === i) || err('Not found', 404);
const num = (v, f, opt) => { if ((v === '' || v == null) && opt) return null; const n = Number(v); if (!(n >= 0)) err(`${f} must be a valid amount`); return Math.round(n * 100) / 100; };
const byNew = k => (a, b) => (b[k] > a[k] ? 1 : -1);

const R = {
  'GET /api/shop': () => ({ name: 'Clay Charms', whatsapp: '' }),
  'GET /api/me': () => ({ user: pub(me()) }),
  'POST /api/demo': b => { db.me = b.role === 'admin' ? 'admin' : 'demo'; save(); return { user: pub(me()) }; },
  'POST /api/signup': b => {
    if (db.users.some(u => u.phone === b.phone)) err('This number already has an account. Sign in instead.', 409);
    const u = { id: id(), name: b.name, phone: b.phone, pin: b.pin, role: 'customer' }; db.users.push(u); db.me = u.id; save(); return { user: pub(u) };
  },
  'POST /api/login': b => {
    const u = db.users.find(x => x.phone === b.phone);
    if (!u) err('No account with this number. Sign up first.', 401);
    if (u.role === 'admin') err('Prototype: use the "Sowjanya (admin)" button below.', 401);
    if (u.pin !== b.pin) err('Wrong PIN', 401);
    db.me = u.id; save(); return { user: pub(u) };
  },
  'POST /api/logout': () => { db.me = null; save(); return { ok: true }; },
  'GET /api/products': () => db.products.filter(p => (me() && me().role === 'admin') || p.status !== 'hidden').sort(byNew('createdAt')),
  'POST /api/products': b => { admin(); const p = { id: id(), createdAt: new Date().toISOString(), ...fields(b) }; db.products.push(p); save(); return p; },
  'PATCH /api/products/:id': (b, i) => { admin(); const p = find(db.products, i); Object.assign(p, fields(b)); save(); return p; },
  'DELETE /api/products/:id': (b, i) => { admin(); db.products = db.products.filter(p => p.id !== i); save(); return { ok: true }; },
  'GET /api/requests': () => { const u = me() || err('Please sign in first', 401); return db.requests.filter(r => u.role === 'admin' || r.userId === u.id).sort(byNew('createdAt')); },
  'POST /api/requests': b => {
    const u = me() || err('Please sign in first', 401);
    const r = { id: id(), userId: u.id, name: u.name, phone: u.phone, qty: +b.qty || 1, note: b.note || '', address: b.address || '', contact: b.contact || 'whatsapp', status: 'new', createdAt: new Date().toISOString() };
    if (b.type === 'custom') { r.type = 'custom'; r.custom = { kind: b.kind || '', description: b.description, budget: num(b.budget, 'Budget', true), neededBy: b.neededBy || '', images: b.images || [] }; }
    else { const p = find(db.products, b.productId); Object.assign(r, { type: 'product', productId: p.id, productName: p.name, productImage: p.images[0], unitPrice: p.price }); }
    db.requests.push(r); save(); return r;
  },
  'PATCH /api/requests/:id': (b, i) => {
    const u = me() || err('Please sign in first', 401); const r = find(db.requests, i);
    if (u.role !== 'admin') { if (r.status !== 'new') err('You can only cancel a request that is not yet accepted'); r.status = 'cancelled'; save(); return r; }
    if (r.status === 'done') err('This request is already completed');
    if (b.status === 'done') {
      const s = { id: id(), requestId: r.id, title: r.type === 'custom' ? `Custom: ${r.custom.kind || r.custom.description.slice(0, 40)}` : r.productName, image: r.productImage || r.custom.images[0] || null, qty: r.qty, amount: num(b.amount, 'Amount'), customerName: r.name, phone: r.phone, date: b.date || new Date().toISOString().slice(0, 10), createdAt: new Date().toISOString() };
      db.sales.push(s); r.saleId = s.id; r.amount = s.amount;
    }
    if (b.status) r.status = b.status; save(); return r;
  },
  'GET /api/resets': () => [],
  'GET /api/sales': () => { admin(); return [...db.sales].sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1)); },
  'PATCH /api/sales/:id': (b, i) => { admin(); const s = find(db.sales, i); s.amount = num(b.amount, 'Amount'); s.date = b.date || s.date; save(); return s; },
  'GET /api/expenses': () => { admin(); return [...db.expenses].sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1)); },
  'POST /api/expenses': b => { admin(); const e = { id: id(), createdAt: new Date().toISOString(), name: b.name.trim(), qty: b.qty || '', price: num(b.price, 'Price'), date: b.date }; db.expenses.push(e); save(); return e; },
  'PATCH /api/expenses/:id': (b, i) => { admin(); const e = find(db.expenses, i); Object.assign(e, { name: b.name.trim(), qty: b.qty || '', price: num(b.price, 'Price'), date: b.date }); save(); return e; },
  'DELETE /api/expenses/:id': (b, i) => { admin(); db.expenses = db.expenses.filter(e => e.id !== i); save(); return { ok: true }; },
};
function fields(b) { const o = {}; ['name', 'description', 'category', 'status', 'images'].forEach(k => { if (k in b) o[k] = b[k]; }); if ('price' in b) o.price = num(b.price, 'Price'); return o; }

window.MockApi = async (method, url, body = {}) => {
  await new Promise(r => setTimeout(r, 180)); // feel of a network
  for (const [k, fn] of Object.entries(R)) {
    const [m, pat] = k.split(' ');
    const mm = m === method && new RegExp('^' + pat.replace(':id', '([\\w-]+)') + '$').exec(url);
    if (mm) return JSON.parse(JSON.stringify(fn(body, mm[1])));
  }
  err('Not found', 404);
};
window.resetPrototype = () => { db = seed(); save(); location.hash = ''; location.reload(); };
}
