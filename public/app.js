{
// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const localDay = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fmtDay = ymd => { if (!ymd) return ''; const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
const fmtWhen = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const shortMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }); };
const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };

const api = window.MockApi || (async (method, url, body) => {
  let r;
  try {
    r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status });
  return j;
});

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  bag: 'M5.5 8h13l1 13h-15zM9 8V7a3 3 0 0 1 6 0v1',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  inbox: 'M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  tag: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 7.5h.01',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  wallet: 'M3 7a2 2 0 0 1 2-2h12v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16.5 14.5h.01',
  x: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  chat: 'M4 20l1.3-3.9A8 8 0 1 1 8 18.8zM9 10h.01M12 10h.01M15 10h.01',
  check: 'M5 12.5l4.5 4.5L19 7',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
};
const ic = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}><path d="${P[n]}"/></svg>`;

let toastT;
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast' + (bad ? ' bad' : ''), 2800);
}
async function busy(btn, fn) {
  if (btn.disabled) return;
  const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  try { return await fn(); } catch (e) { toast(e.message, true); throw e; } finally { btn.disabled = false; btn.innerHTML = html; }
}
document.addEventListener('load', e => { if (e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);

// Shrink photos in the browser before upload: phones shoot 4-12 MB.
async function shrink(file, max = 1600, q = 0.84) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error('Could not read that photo. Try a JPG or PNG.');
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

// ---------- sheets ----------
const sheets = [];
function sheet(html, { wide, onClose } = {}) {
  const root = $('#sheet-root');
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const el = document.createElement('div'); el.className = 'sheet' + (wide ? ' wide' : '');
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="grab"></div><button class="icon-btn close" aria-label="Close">${ic('x')}</button>${html}`;
  root.append(scrim, el); document.body.classList.add('sheet-open');
  const close = (silent) => {
    if (el.dead) return; el.dead = true; sheets.splice(sheets.indexOf(el), 1);
    scrim.classList.add('out'); el.classList.add('out');
    setTimeout(() => { scrim.remove(); el.remove(); if (!sheets.length) document.body.classList.remove('sheet-open'); }, 200);
    if (!silent && onClose) onClose();
  };
  scrim.onclick = () => close(); $('.close', el).onclick = () => close();
  el.close = close; sheets.push(el);
  // Swipe down on the grab bar to dismiss (mobile).
  let y0 = null;
  $('.grab', el).addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  $('.grab', el).addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) close(); y0 = null; });
  setTimeout(() => { const f = $('[autofocus]', el); if (f && matchMedia('(min-width:760px)').matches) f.focus(); }, 50);
  return el;
}
const closeSheets = () => [...sheets].forEach(s => s.close(true));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close(); });

function lightbox(src) {
  const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${esc(src)}" alt="">`;
  lb.onclick = () => lb.remove(); document.body.append(lb);
}
document.addEventListener('click', e => { const z = e.target.closest('[data-zoom]'); if (z) lightbox(z.dataset.zoom); });

function confetti() {
  const c = document.createElement('div'); c.className = 'confetti';
  const cols = ['#E2604A', '#F6C95A', '#8DB7EA', '#F4A7B9', '#7FD1AE'];
  c.innerHTML = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.random() * 5 | 0]};animation-delay:${Math.random() * .5}s;animation-duration:${1.4 + Math.random()}s"></i>`).join('');
  document.body.append(c); setTimeout(() => c.remove(), 2800);
}

// ---------- state ----------
const S = { resets: [], me: null, shop: { name: 'Clay Charms' }, products: null, requests: null, sales: null, expenses: null, cat: 'All', view: null };
const isAdmin = () => S.me && S.me.role === 'admin';

async function loadProducts() { S.products = await api('GET', '/api/products'); return S.products; }

// ---------- nav ----------
const CUST_TABS = [['shop', 'Shop', 'home'], ['custom', 'Custom', 'spark'], ['orders', 'My orders', 'bag'], ['account', 'Account', 'user']];
const ADMIN_TABS = [['requests', 'Requests', 'inbox'], ['products', 'Products', 'grid'], ['sold', 'Sold', 'tag'], ['expenses', 'Expenses', 'receipt'], ['money', 'P & L', 'wallet']];
function renderNav() {
  const tabs = isAdmin() ? ADMIN_TABS : CUST_TABS;
  const newCount = isAdmin() && S.requests ? S.requests.filter(r => r.status === 'new').length + S.resets.length : 0;
  const link = ([id, label, icon]) => `<a href="#${id}" data-tab="${id}">${ic(icon)}<span>${label}</span>${id === 'requests' && newCount ? `<b class="badge">${newCount}</b>` : ''}</a>`;
  $('#tabbar').innerHTML = tabs.map(link).join('');
  const top = isAdmin() ? [['shop', 'View shop'], ...ADMIN_TABS.map(t => [t[0], t[1]]), ['account', 'Account']] : CUST_TABS.map(t => [t[0], t[1]]);
  $('#top-nav').innerHTML = top.map(([id, label]) => `<a href="#${id}" data-tab="${id}">${label}${id === 'requests' && newCount ? `<b class="badge">${newCount}</b>` : ''}</a>`).join('');
  $('#top-acc').hidden = !isAdmin();
  markNav();
}
function markNav() {
  const v = S.view && S.view.startsWith('p-') ? 'shop' : S.view;
  $$('[data-tab]').forEach(a => a.classList.toggle('on', a.dataset.tab === v));
}
addEventListener('scroll', () => $('.top').classList.toggle('scrolled', scrollY > 4), { passive: true });

// ---------- router ----------
const VIEWS = {};
async function route() {
  let h = location.hash.slice(1);
  if (!h) h = isAdmin() ? 'requests' : 'shop';
  const adminOnly = ['requests', 'products', 'sold', 'expenses', 'money'];
  if (adminOnly.includes(h) && !isAdmin()) h = 'shop';
  if (h === 'orders' && isAdmin()) h = 'requests';
  if (h.startsWith('p-')) {
    if (S.view !== 'shop' || !$('#view').dataset.v) { S.view = 'shop'; await paint('shop'); }
    S.view = h; markNav();
    const p = (S.products || []).find(x => x.id === h.slice(2));
    if (p) openProduct(p); else history.replaceState(null, '', '#shop');
    return;
  }
  closeSheets();
  const same = S.view === h || (h === 'shop' && S.view && S.view.startsWith('p-'));
  S.view = h; markNav();
  if (!same || !VIEWS[h].keep) await paint(h);
}
async function paint(name) {
  const v = $('#view');
  v.dataset.v = name;
  const fn = VIEWS[name] || VIEWS.shop;
  try { await fn(v); } catch (e) { v.innerHTML = `<div class="empty"><div class="art">☁️</div><h3>Couldn't load this</h3><p>${esc(e.message)}</p><button class="btn ghost" onclick="location.reload()">Try again</button></div>`; }
  v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter');
  if (!name.startsWith('p-')) scrollTo({ top: 0 });
}
addEventListener('hashchange', route);

// ---------- auth ----------
function requireAuth(then) {
  if (S.me) return then();
  const el = sheet(`<h2>Almost there</h2><p class="page-sub">Sign in with your mobile number to send your request. It takes 20 seconds.</p><div id="auth-slot"></div>`);
  authForm($('#auth-slot', el), 'signup', () => { el.close(true); then(); });
}
function pinBox(id) {
  return `<div class="pin" data-pin><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="4-digit PIN"><i></i><i></i><i></i><i></i></div>`;
}
function wirePins(root) {
  $$('[data-pin]', root).forEach(box => {
    const inp = $('input', box), cells = $$('i', box);
    const draw = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); cells.forEach((c, i) => { c.classList.toggle('f', i < inp.value.length); c.classList.toggle('cur', i === Math.min(inp.value.length, 3)); }); };
    inp.addEventListener('input', draw); inp.addEventListener('focus', () => box.classList.add('focus')); inp.addEventListener('blur', () => box.classList.remove('focus'));
    draw();
  });
}
function authForm(slot, mode, done) {
  const demo = window.MockApi ? `<div class="panel" style="margin-top:18px;background:var(--butter);box-shadow:none"><b>Prototype only:</b> skip sign-in and look around as
    <div class="actions" style="margin-top:10px"><button class="btn sm ghost" data-demo="customer">A customer</button><button class="btn sm" data-demo="admin">Sowjanya (admin)</button></div></div>` : '';
  slot.innerHTML = `
    <div class="seg" role="tablist"><button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">Create account</button><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Sign in</button></div>
    <form novalidate>
      ${mode === 'signup' ? `<label class="field"><span>Your name</span><input class="input" name="name" autocomplete="name" placeholder="e.g. Priya" maxlength="60" required></label>` : ''}
      <label class="field"><span>Mobile number</span><div class="prefix"><b>+91</b><input class="input" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="98765 43210" maxlength="11" required></div></label>
      <div class="field"><span>${mode === 'signup' ? 'Set a 4-digit PIN' : 'Your 4-digit PIN'}</span>${pinBox('pin1')}</div>
      ${mode === 'signup' ? `<div class="field"><span>Confirm PIN</span>${pinBox('pin2')}<div class="hint">You'll use this PIN to sign in next time.</div></div>` : ''}
      <div class="err" aria-live="polite"></div>
      <button class="btn accent block" type="submit">${mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      ${mode === 'login' ? '<button type="button" class="btn ghost block" id="forgot" style="margin-top:10px">Forgot PIN?</button>' : ''}
    </form>${demo}`;
  if (mode === 'login') $('#forgot', slot).onclick = () => forgotPin(slot.querySelector('[name=phone]').value);
  wirePins(slot);
  $$('[data-m]', slot).forEach(b => b.onclick = () => authForm(slot, b.dataset.m, done));
  $$('[data-demo]', slot).forEach(b => b.onclick = async () => { S.me = (await api('POST', '/api/demo', { role: b.dataset.demo })).user; await afterAuth(done); });
  const form = $('form', slot), err = $('.err', slot);
  const phone = form.phone; phone.addEventListener('input', () => { const d = phone.value.replace(/\D/g, '').slice(0, 10); phone.value = d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d; });
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const body = { phone: phone.value.replace(/\D/g, ''), pin: $('#pin1', slot).value };
    const fail = (m, sel) => { err.textContent = m; const t = sel && $(sel, slot); if (t) { t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); } };
    if (mode === 'signup') { body.name = form.name.value.trim(); if (!body.name) return fail('Please enter your name'); }
    if (!/^[6-9]\d{9}$/.test(body.phone)) return fail('Enter a valid 10-digit mobile number');
    if (!/^\d{4}$/.test(body.pin)) return fail('PIN must be 4 digits', '[data-pin]');
    if (mode === 'signup' && $('#pin2', slot).value !== body.pin) return fail("PINs don't match", '[data-pin]:last-of-type');
    try {
      await busy($('button[type=submit]', form), async () => { S.me = (await api('POST', mode === 'signup' ? '/api/signup' : '/api/login', body)).user; });
      S.lastPin = body.pin;
      await afterAuth(done);
    } catch (e2) { fail(e2.message, e2.message.includes('PIN') ? '[data-pin]' : null); }
  };
}
async function afterAuth(done) {
  toast(`Welcome${S.me.role === 'admin' ? ' back' : ''}, ${S.me.name.split(' ')[0]}!`);
  S.requests = null;
  if (isAdmin()) { await loadProducts(); await loadAdminInbox(); }
  renderNav();
  if (S.me.mustChange) changePin(true);
  if (done) return done();
  if (isAdmin()) location.hash = 'requests'; else route();
}

async function loadAdminInbox() { [S.requests, S.resets] = await Promise.all([api('GET', '/api/requests'), api('GET', '/api/resets')]); }
function forgotPin(prefill) {
  const el = sheet(`<h2>Forgot your PIN?</h2><p class="page-sub">Enter your mobile number. We'll call or WhatsApp you on it with a temporary PIN, then you can set a new one.</p>
    <form novalidate><label class="field"><span>Mobile number</span><div class="prefix"><b>+91</b><input class="input" name="phone" type="tel" inputmode="numeric" maxlength="11" value="${esc(prefill || '')}" autofocus></div></label>
    <div class="err"></div><button class="btn accent block" type="submit">Ask for a temporary PIN</button></form>`);
  $('form', el).onsubmit = async e => {
    e.preventDefault(); const phone = e.target.phone.value.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(phone)) return $('.err', el).textContent = 'Enter a valid 10-digit mobile number';
    try {
      await busy($('button', e.target), () => api('POST', '/api/pin-reset', { phone }));
      el.close(true);
      const ok = sheet(`<div style="text-align:center;padding:6px 0"><h2>Request sent</h2><p class="page-sub" style="margin:8px auto 18px;max-width:34ch">If +91 ${esc(phone)} has an account, we'll call or WhatsApp you on it with a temporary PIN soon.</p><button class="btn ghost" data-x>OK</button></div>`);
      $('[data-x]', ok).onclick = () => ok.close();
    } catch {}
  };
}
function changePin(forced) {
  const el = sheet(`<h2>${forced ? 'Set your new PIN' : 'Change PIN'}</h2><p class="page-sub">${forced ? "You signed in with a temporary PIN. Choose your own 4-digit PIN now." : 'Your other devices will be signed out.'}</p>
    <form novalidate>${forced ? '' : `<div class="field"><span>Current PIN</span>${pinBox('cp0')}</div>`}
    <div class="field"><span>New PIN</span>${pinBox('cp1')}</div><div class="field"><span>Confirm new PIN</span>${pinBox('cp2')}</div>
    <div class="err"></div><button class="btn accent block" type="submit">Save new PIN</button></form>`, { onClose: () => { if (forced && S.me && S.me.mustChange) setTimeout(() => changePin(true), 300); } });
  wirePins(el);
  $('form', el).onsubmit = async e => {
    e.preventDefault(); const err = $('.err', el);
    const current = forced ? S.lastPin : $('#cp0', el).value, pin = $('#cp1', el).value;
    if (!/^\d{4}$/.test(pin)) return err.textContent = 'New PIN must be 4 digits';
    if (pin !== $('#cp2', el).value) return err.textContent = "PINs don't match";
    if (forced && pin === current) return err.textContent = 'Choose a PIN different from the temporary one';
    try { await busy($('button[type=submit]', el), async () => { S.me = (await api('POST', '/api/pin', { current, pin })).user; }); el.close(true); toast('New PIN saved'); }
    catch (e2) { err.textContent = e2.message; }
  };
}

// ---------- owner alerts (web push) ----------
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const b64uBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function pushSub() {
  if (!pushOk()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}
async function enablePush() {
  if (!pushOk()) throw new Error(isIOS && !standalone() ? 'On iPhone: tap Share, then "Add to Home Screen", open Clay Charms from the Home Screen, and turn alerts on there.' : "This browser can't show notifications. Try Chrome on Android.");
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked for this site. Allow them in the browser settings, then try again.');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { key } = await api('GET', '/api/push/key');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(key) });
  await api('POST', '/api/push/subscribe', { endpoint: sub.endpoint });
}
async function renderAlerts(box, onlyIfOff) {
  const sub = await pushSub().catch(() => null);
  if (onlyIfOff && sub) { box.innerHTML = ''; box.hidden = true; return; }
  box.innerHTML = sub
    ? `<b>New-order alerts are on</b> for this device.<div class="actions" style="margin-top:12px"><button class="btn sm" data-p="test">Send a test alert</button><button class="btn sm ghost" data-p="off">Turn off</button></div>`
    : `<b>Get an alert on this phone for every new request</b><p class="hint" style="margin:4px 0 12px">Free. Works on Android Chrome${isIOS ? ', and on iPhone once the site is added to the Home Screen' : ''}.</p><button class="btn sm accent" data-p="on">${ic('spark', 'width="16" height="16"')} Turn on alerts</button>`;
  $$('[data-p]', box).forEach(b => b.onclick = async () => {
    try {
      await busy(b, async () => {
        if (b.dataset.p === 'on') { await enablePush(); toast('Alerts are on'); }
        if (b.dataset.p === 'off') { const x = await pushSub(); if (x) { await api('POST', '/api/push/unsubscribe', { endpoint: x.endpoint }); await x.unsubscribe(); } toast('Alerts turned off'); }
        if (b.dataset.p === 'test') { const r = await api('POST', '/api/push/test', {}); toast(r.devices ? 'Test sent. It should arrive in a few seconds.' : 'No devices are signed up for alerts'); }
      });
      renderAlerts(box, onlyIfOff);
    } catch {}
  });
}

// ---------- customer: shop ----------
function productCard(p, i) {
  const tag = p.status === 'soldout' ? '<span class="tag out">Sold out</span>' : p.status === 'hidden' ? '<span class="tag hid">Hidden</span>' : '';
  return `<a class="card ${p.status !== 'available' ? 'dim' : ''}" href="#p-${esc(p.id)}" style="animation-delay:${Math.min(i, 12) * 40}ms">
    <div class="ph"><img src="${esc(p.images[0])}" alt="${esc(p.name)}" loading="lazy"></div>${tag}
    <div class="meta"><div class="name">${esc(p.name)}</div><div class="price">${rs(p.price)}</div></div></a>`;
}
VIEWS.shop = async v => {
  if (!S.products) v.innerHTML = `<div class="skel" style="height:260px;margin:6px 0 26px"></div><div class="grid">${'<div class="skel" style="aspect-ratio:4/5.9"></div>'.repeat(4)}</div>`;
  const products = (S.products || await loadProducts()).filter(p => p.status !== 'hidden');
  const cats = ['All', ...new Set(products.map(p => p.category).filter(Boolean))];
  if (!cats.includes(S.cat)) S.cat = 'All';
  const first = S.me ? S.me.name.split(' ')[0] : '';
  v.innerHTML = `
    <section class="hero">
      <i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i>
      <h1>${first ? `Hi ${esc(first)}, meet your next <em>tiny friend</em>` : `Tiny clay friends, <em>made by hand</em>`}</h1>
      <p>Keychains, charms and little figurines, each one shaped, painted and glazed by hand. Pick one you love, or tell us your idea and we'll make it just for you.</p>
      <div class="cta"><a class="btn accent" href="#collection">Browse the collection</a><a class="btn ghost" href="#custom">${ic('spark', 'width="18" height="18"')} Make it custom</a></div>
    </section>
    <div class="section-head" id="collection"><div><h2>The collection</h2><div class="sub">${products.length} handmade piece${products.length === 1 ? '' : 's'}</div></div></div>
    ${cats.length > 2 ? `<div class="chips" role="tablist">${cats.map(c => `<button class="chip ${c === S.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
    <div class="grid" id="grid"></div>
    <section class="custom-banner">
      <i class="blob b1" style="opacity:.25"></i>
      <div><h2>Have something special in mind?</h2><p>Your pet, your favourite character, a couple keychain with names, a gift for a birthday. Describe it and we'll shape it for you.</p></div>
      <a class="btn accent" href="#custom" style="position:relative">Request a custom piece</a>
    </section>
    <div class="steps">
      <div class="step"><span class="n" style="background:var(--pink)">1</span><div><b>Pick or describe</b><span>Choose a piece or tell us your custom idea with photos.</span></div></div>
      <div class="step"><span class="n" style="background:var(--butter)">2</span><div><b>We confirm with you</b><span>We call or WhatsApp you to confirm details, price and timing.</span></div></div>
      <div class="step"><span class="n" style="background:var(--mint)">3</span><div><b>Handmade for you</b><span>Shaped, baked and glazed by hand, then handed over to you.</span></div></div>
    </div>
    <footer class="foot">${esc(S.shop.name)} · handmade with love${S.shop.whatsapp ? ` · <a href="https://wa.me/91${esc(S.shop.whatsapp)}" target="_blank" rel="noopener">WhatsApp us</a> (+91 ${esc(S.shop.whatsapp)})` : ''}</footer>`;
  const draw = () => {
    const list = products.filter(p => S.cat === 'All' || p.category === S.cat);
    $('#grid', v).innerHTML = list.length ? list.map(productCard).join('') : `<div class="empty" style="grid-column:1/-1"><div class="art">🌱</div><h3>New pieces coming soon</h3><p>Meanwhile, request a custom piece.</p></div>`;
  };
  draw();
  $$('[data-cat]', v).forEach(b => b.onclick = () => { S.cat = b.dataset.cat; $$('[data-cat]', v).forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('a[href="#collection"]', v).onclick = e => { e.preventDefault(); $('#collection').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
};
VIEWS.shop.keep = true;

function gallery(images, alt) {
  return `<div class="gallery"><div class="slides" tabindex="0" aria-label="Photos">${images.map(src => `<img src="${esc(src)}" alt="${esc(alt)}">`).join('')}</div>
    ${images.length > 1 ? `<div class="dots">${images.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>`;
}
function wireGallery(root) {
  const sl = $('.slides', root), dots = $$('.dots i', root);
  if (!sl || !dots.length) return;
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); dots.forEach((d, j) => d.classList.toggle('on', i === j)); }, { passive: true });
  sl.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); sl.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * sl.clientWidth, behavior: 'smooth' }); } });
}

let cameFromApp = false;
document.addEventListener('click', e => { if (e.target.closest('a[href^="#p-"]')) cameFromApp = true; });
function openProduct(p) {
  closeSheets();
  let qty = 1;
  const avail = p.status === 'available';
  const el = sheet(`<div class="pd">
      ${gallery(p.images, p.name)}
      <div>
        <span class="pill">${esc(p.category || 'Handmade')}</span>
        <h2 style="margin-top:10px">${esc(p.name)}</h2>
        <div class="price-lg">${rs(p.price)}</div>
        ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
        ${avail ? `
        <div class="field"><span>Quantity</span><div class="stepper"><button type="button" data-q="-1" aria-label="Less">−</button><output>1</output><button type="button" data-q="1" aria-label="More">+</button></div></div>
        <label class="field"><span>Anything to add? <small>optional</small></span><textarea class="input" id="note" rows="3" style="min-height:84px" placeholder="Colour change, a name to add, gift wrap, when you need it..." maxlength="1000"></textarea></label>
        <div class="sticky-cta"><button class="btn accent block" id="req">Request this · <span id="tot">${rs(p.price)}</span></button>
        <p class="hint" style="text-align:center;margin-bottom:0">No payment now. We'll contact you to confirm.</p></div>`
        : `<div class="panel" style="text-align:center"><b>This one is sold out</b><p class="hint">Want something like it? We can make one for you.</p><a class="btn ghost" href="#custom">Request a custom piece</a></div>`}
      </div></div>`, { wide: true, onClose: () => { if (cameFromApp) history.back(); else history.replaceState(null, '', '#shop'); cameFromApp = false; S.view = 'shop'; } });
  wireGallery(el);
  if (!avail) return;
  $$('[data-q]', el).forEach(b => b.onclick = () => { qty = Math.max(1, Math.min(99, qty + +b.dataset.q)); $('output', el).textContent = qty; $('#tot', el).textContent = rs(p.price * qty); });
  $('#req', el).onclick = () => requireAuth(async () => {
    await busy($('#req', el), async () => {
      const r = await api('POST', '/api/requests', { type: 'product', productId: p.id, qty, note: $('#note', el).value });
      S.requests = null;
      el.close(); success(`We've got your request for ${r.qty > 1 ? r.qty + ' × ' : ''}${p.name}.`);
    }).catch(() => {});
  });
}
function success(line) {
  confetti();
  const el = sheet(`<div style="text-align:center;padding:10px 0 4px">
    <div class="done-art"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${P.check}"/></svg></div>
    <h2>Request sent!</h2><p class="page-sub" style="margin:8px auto 22px;max-width:34ch">${esc(line)} We'll reach you on <b>+91 ${esc(S.me.phone)}</b> to confirm the details.</p>
    <div class="actions" style="justify-content:center"><a class="btn" href="#orders">See my orders</a><button class="btn ghost" data-x>Keep browsing</button></div></div>`);
  $('[data-x]', el).onclick = () => el.close();
  $('a', el).onclick = () => el.close(true);
}

// ---------- customer: custom request ----------
const KINDS = ['Keychain', 'Fridge magnet', 'Mini figurine', 'Name plate', 'Couple / gift set', 'Something else'];
const PROMPTS = ['Character or person:', 'Colours:', 'Size:', 'Name / text on it:', 'Occasion:'];
VIEWS.custom = async v => {
  const d = store.get('cc.draft') || { kind: '', description: '', qty: 1, budget: '', neededBy: '', contact: 'whatsapp', address: '', images: [] };
  v.innerHTML = `<div class="narrow">
    <h1 class="page-title">Make it yours</h1>
    <p class="page-sub">Tell us what you'd love, the more detail the better. We'll call or WhatsApp you with a price before we start.</p>
    <form class="panel" novalidate>
      <div class="field"><span>What should we make?</span><div class="pick" id="kinds">${KINDS.map(k => `<button type="button" class="${d.kind === k ? 'on' : ''}">${k}</button>`).join('')}</div></div>
      <label class="field"><span>Describe it in detail <small class="counter" id="cnt"></small></span>
        <textarea class="input" id="desc" rows="6" maxlength="3000" placeholder="e.g. A keychain of my golden retriever sitting, with a red collar and his name 'Bruno' on a small heart tag. About 5 cm tall.">${esc(d.description)}</textarea>
        <div class="prompts">${PROMPTS.map(p => `<button type="button">+ ${p.replace(':', '')}</button>`).join('')}</div></label>
      <div class="field"><span>Reference photos <small>up to 4, optional</small></span><div class="uploads" id="ups"></div><div class="hint">A photo of your pet, a character, a design you like, anything that helps.</div></div>
      <div class="row2">
        <div class="field"><span>Quantity</span><div class="stepper"><button type="button" data-q="-1" aria-label="Less">−</button><output id="qty">${d.qty}</output><button type="button" data-q="1" aria-label="More">+</button></div></div>
        <label class="field"><span>Budget <small>optional</small></span><div class="prefix rs"><b>₹</b><input class="input" id="budget" inputmode="decimal" placeholder="500" value="${esc(d.budget)}"></div></label>
      </div>
      <label class="field"><span>Needed by <small>optional</small></span><input class="input" type="date" id="needed" min="${today()}" value="${esc(d.neededBy)}"></label>
      <div class="field"><span>Best way to reach you</span><div class="seg" style="margin:0" id="contact"><button type="button" data-c="whatsapp" class="${d.contact !== 'call' ? 'on' : ''}">WhatsApp</button><button type="button" data-c="call" class="${d.contact === 'call' ? 'on' : ''}">Phone call</button></div></div>
      <label class="field"><span>Delivery area / address <small>optional</small></span><input class="input" id="addr" maxlength="400" placeholder="Area, city" value="${esc(d.address)}"></label>
      <div class="err" aria-live="polite"></div>
      <button class="btn accent block" type="submit">${S.me ? 'Send my request' : 'Continue'}</button>
      <p class="hint" style="text-align:center">No payment now. Nothing is made until you say yes.</p>
    </form></div>`;
  const form = $('form', v), desc = $('#desc', v), cnt = $('#cnt', v), err = $('.err', v);
  const saveDraft = () => store.set('cc.draft', d);
  const count = () => { const n = desc.value.trim().length; cnt.textContent = n < 20 ? `${20 - n} more characters` : `${n} / 3000`; cnt.classList.toggle('low', n < 20); };
  desc.addEventListener('input', () => { d.description = desc.value; count(); saveDraft(); }); count();
  $$('#kinds button', v).forEach(b => b.onclick = () => { d.kind = d.kind === b.textContent ? '' : b.textContent; $$('#kinds button', v).forEach(x => x.classList.toggle('on', x.textContent === d.kind)); saveDraft(); });
  $$('.prompts button', v).forEach((b, i) => b.onclick = () => { desc.value = (desc.value.trim() ? desc.value.replace(/\s*$/, '\n') : '') + PROMPTS[i] + ' '; desc.focus(); desc.setSelectionRange(desc.value.length, desc.value.length); desc.dispatchEvent(new Event('input')); });
  $$('[data-q]', v).forEach(b => b.onclick = () => { d.qty = Math.max(1, Math.min(500, d.qty + +b.dataset.q)); $('#qty', v).textContent = d.qty; saveDraft(); });
  $$('[data-c]', v).forEach(b => b.onclick = () => { d.contact = b.dataset.c; $$('[data-c]', v).forEach(x => x.classList.toggle('on', x === b)); saveDraft(); });
  [['#budget', 'budget'], ['#needed', 'neededBy'], ['#addr', 'address']].forEach(([s, k]) => $(s, v).addEventListener('input', e => { d[k] = e.target.value; saveDraft(); }));
  photoPicker($('#ups', v), d.images, 4, () => saveDraft());
  form.onsubmit = e => {
    e.preventDefault(); err.textContent = '';
    if (desc.value.trim().length < 20) { err.textContent = 'Please describe your idea in a little more detail (at least 20 characters).'; desc.focus(); return; }
    if (d.budget && !(Number(d.budget) >= 0)) { err.textContent = 'Budget should be a number'; return; }
    requireAuth(async () => {
      try {
        await busy($('button[type=submit]', form), async () => {
          await api('POST', '/api/requests', { type: 'custom', kind: d.kind, description: desc.value, qty: d.qty, budget: d.budget, neededBy: d.neededBy, contact: d.contact, address: d.address, images: d.images });
        });
        store.del('cc.draft'); S.requests = null;
        success('Your custom idea is with us.');
        paint('custom');
      } catch {}
    });
  };
};

function photoPicker(box, list, max, changed, coverLabel) {
  const draw = () => {
    box.innerHTML = list.map((src, i) => `<div class="u"><img src="${esc(src)}" alt="">${coverLabel && i === 0 ? '<span class="cover">Cover</span>' : ''}<button type="button" data-rm="${i}" aria-label="Remove photo">×</button></div>`).join('') +
      (list.length < max ? `<label class="add">${ic('camera')}Add photo<input type="file" accept="image/*" multiple></label>` : '');
    $$('[data-rm]', box).forEach(b => b.onclick = () => { list.splice(+b.dataset.rm, 1); draw(); changed(); });
    const inp = $('input', box);
    if (inp) inp.onchange = async () => {
      const files = [...inp.files].slice(0, max - list.length);
      const lab = $('label.add', box); lab.innerHTML = '<span class="spin" style="width:22px;height:22px;border:2.5px solid var(--accent);border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite"></span>';
      for (const f of files) { try { list.push(await shrink(f, window.MockApi ? 900 : 1600, window.MockApi ? 0.78 : 0.84)); } catch (e) { toast(e.message, true); } }
      draw(); changed();
    };
  };
  draw();
}

// ---------- customer: orders ----------
const STATUS_LABEL = { new: 'Requested', accepted: 'In progress', done: 'Completed', cancelled: 'Cancelled' };
function track(st) {
  if (st === 'cancelled') return '';
  const idx = { new: 0, accepted: 1, done: 2 }[st];
  const step = (i, l) => `<span class="s ${i <= idx ? 'on' : ''}"><i class="d"></i>${l}</span>`;
  return `<div class="track">${step(0, 'Requested')}<i class="ln ${idx >= 1 ? 'on' : ''}"></i>${step(1, 'Making')}<i class="ln ${idx >= 2 ? 'on' : ''}"></i>${step(2, 'Done')}</div>`;
}
const reqTitle = r => r.type === 'custom' ? (r.custom.kind ? `Custom ${r.custom.kind.toLowerCase()}` : 'Custom request') : r.productName;
const reqThumb = r => { const src = r.productImage || (r.custom && r.custom.images[0]); return src ? `<img class="thumb" src="${esc(src)}" alt="">` : `<span class="thumb">${ic('spark', 'width="26" height="26" style="color:var(--accent)"')}</span>`; };
VIEWS.orders = async v => {
  if (!S.me) {
    v.innerHTML = `<div class="narrow"><h1 class="page-title">My orders</h1><p class="page-sub">Sign in to see your requests and their status.</p><div class="panel" id="slot"></div></div>`;
    authForm($('#slot', v), 'login', () => paint('orders')); return;
  }
  const list = S.requests = await api('GET', '/api/requests');
  v.innerHTML = `<div class="narrow"><h1 class="page-title">My orders</h1><p class="page-sub">Requests you've sent and where they are.</p>
    <div class="list">${list.length ? list.map((r, i) => `<article class="order" style="animation-delay:${Math.min(i, 8) * 50}ms">
      <div class="hd">${reqThumb(r)}<div class="t"><b>${esc(reqTitle(r))}</b><span>Qty ${r.qty} · ${fmtWhen(r.createdAt)}</span></div><span class="status ${r.status}">${STATUS_LABEL[r.status]}</span></div>
      ${track(r.status)}
      ${r.type === 'custom' ? `<div class="body">${esc(r.custom.description)}</div>` : r.note ? `<div class="body">${esc(r.note)}</div>` : ''}
      ${r.status === 'done' && r.amount != null ? `<div class="kv"><dt>Final price</dt><dd>${rs(r.amount)}</dd></div>` : r.unitPrice != null ? `<div class="kv"><dt>Price</dt><dd>${rs(r.unitPrice * r.qty)}</dd></div>` : ''}
      ${r.adminNote ? `<div class="kv"><dt>Note from us</dt><dd>${esc(r.adminNote)}</dd></div>` : ''}
      ${r.status === 'new' ? `<div class="actions"><button class="btn sm danger" data-cancel="${esc(r.id)}">Cancel request</button></div>` : ''}
    </article>`).join('') : `<div class="empty"><div class="art">🧸</div><h3>No orders yet</h3><p>When you request a piece, it shows up here.</p><a class="btn accent" href="#shop">Browse the collection</a></div>`}</div></div>`;
  $$('[data-cancel]', v).forEach(b => b.onclick = () => confirmSheet('Cancel this request?', "We'll let the maker know you've changed your mind.", 'Yes, cancel it', async () => {
    await api('PATCH', '/api/requests/' + b.dataset.cancel, { status: 'cancelled' }); toast('Request cancelled'); paint('orders');
  }));
};
function confirmSheet(title, text, yes, fn) {
  const el = sheet(`<h2>${esc(title)}</h2><p class="page-sub">${esc(text)}</p><div class="actions"><button class="btn danger" data-y>${esc(yes)}</button><button class="btn ghost" data-n>Keep it</button></div>`);
  $('[data-n]', el).onclick = () => el.close();
  $('[data-y]', el).onclick = e => busy(e.currentTarget, async () => { await fn(); el.close(); }).catch(() => {});
}

// ---------- account ----------
VIEWS.account = async v => {
  if (!S.me) {
    v.innerHTML = `<div class="narrow"><h1 class="page-title">Welcome</h1><p class="page-sub">Create an account with your mobile number to request pieces and track your orders.</p><div class="panel" id="slot"></div></div>`;
    authForm($('#slot', v), 'signup'); return;
  }
  v.innerHTML = `<div class="narrow"><h1 class="page-title">Hi, ${esc(S.me.name.split(' ')[0])}</h1><p class="page-sub">${isAdmin() ? 'You are signed in as the shop owner.' : 'Thanks for shopping handmade.'}</p>
    <div class="panel"><div class="cust" style="background:none;padding:0"><span class="av">${esc(S.me.name[0].toUpperCase())}</span><div class="who"><b>${esc(S.me.name)}</b><a>+91 ${esc(S.me.phone)}</a></div></div></div>
    <div class="actions" style="margin-top:16px">${isAdmin() ? '<a class="btn ghost" href="#requests">Open requests</a><a class="btn ghost" href="#shop">View shop</a>' : '<a class="btn ghost" href="#orders">My orders</a>'}<button class="btn ghost" id="chpin">Change PIN</button><button class="btn soft" id="out">${ic('out', 'width="18" height="18"')} Sign out</button></div>${isAdmin() ? '<div class="panel" id="alerts" style="margin-top:16px"></div>' : ''}</div>`;
  if (isAdmin()) renderAlerts($('#alerts', v));
  $('#chpin', v).onclick = () => changePin(false);
  $('#out', v).onclick = async () => { await api('POST', '/api/logout', {}); S.me = null; S.requests = S.sales = S.expenses = null; await loadProducts(); renderNav(); toast('Signed out'); location.hash = 'shop'; route(); };
};

// ---------- admin: requests ----------
let reqFilter = 'open';
VIEWS.requests = async v => {
  await loadAdminInbox(); const all = S.requests; renderNav();
  const groups = { open: r => r.status === 'new' || r.status === 'accepted', done: r => r.status === 'done', cancelled: r => r.status === 'cancelled', all: () => true };
  const counts = Object.fromEntries(Object.entries(groups).map(([k, f]) => [k, all.filter(f).length]));
  const list = all.filter(groups[reqFilter]);
  v.innerHTML = `<div class="admin-head"><h1>Requests</h1></div><div class="panel" id="alerts" style="max-width:760px;margin-bottom:16px;background:var(--butter);box-shadow:none" hidden></div>
    <div class="seg filter">${[['open', 'Open'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['all', 'All']].map(([k, l]) => `<button data-f="${k}" class="${k === reqFilter ? 'on' : ''}">${l} ${counts[k] ? `<small>${counts[k]}</small>` : ''}</button>`).join('')}</div>
    ${S.resets.length ? `<div class="list" style="max-width:760px;margin-bottom:18px">${S.resets.map(resetCard).join('')}</div>` : ''}
    <div class="list" style="max-width:760px">${list.length ? list.map(reqCard).join('') : `<div class="empty"><div class="art">📭</div><h3>${reqFilter === 'open' ? 'All caught up' : 'Nothing here yet'}</h3><p>${reqFilter === 'open' ? 'New requests from customers will appear here.' : ''}</p></div>`}</div>`;
  $$('[data-f]', v).forEach(b => b.onclick = () => { reqFilter = b.dataset.f; paint('requests'); });
  pushSub().catch(() => null).then(sub => { const box = $('#alerts', v); if (!sub && box) { box.hidden = false; renderAlerts(box, true); } });
  $$('[data-act]', v).forEach(b => b.onclick = () => reqAction(all.find(r => r.id === b.dataset.id), b.dataset.act, b));
  $$('[data-reset]', v).forEach(b => b.onclick = () => resetAction(S.resets.find(r => r.id === b.dataset.reset), b.dataset.do, b));
};
function resetCard(r) {
  return `<article class="order" style="box-shadow:inset 0 0 0 2px var(--butter),var(--shadow)">
    <div class="hd"><span class="thumb">${ic('user', 'width="26" height="26" style="color:var(--warn)"')}</span><div class="t"><b>Forgot PIN</b><span>Asked ${fmtWhen(r.createdAt)}</span></div><span class="status accepted">PIN reset</span></div>
    <div class="cust"><span class="av">${esc(r.name[0].toUpperCase())}</span><div class="who"><b>${esc(r.name)}</b><a href="tel:+91${esc(r.phone)}">+91 ${esc(r.phone.slice(0, 5))} ${esc(r.phone.slice(5))}</a></div>
      <a class="icon-btn" href="tel:+91${esc(r.phone)}" aria-label="Call ${esc(r.name)}">${ic('phone')}</a></div>
    <p class="hint" style="margin:0">Only send a temporary PIN to this number, never to a different one someone gives you.</p>
    <div class="actions"><button class="btn sm" data-reset="${r.id}" data-do="set">Set temporary PIN</button><button class="btn sm ghost" data-reset="${r.id}" data-do="dismiss">Dismiss</button></div></article>`;
}
async function resetAction(r, act, btn) {
  if (act === 'dismiss') return confirmSheet('Dismiss this request?', `${r.name}'s PIN stays as it is.`, 'Dismiss', async () => { await api('POST', '/api/resets/' + r.id, { dismiss: true }); paint('requests'); });
  const temp = String(Math.floor(1000 + Math.random() * 9000));
  try { await busy(btn, () => api('POST', '/api/resets/' + r.id, { pin: temp })); } catch { return; }
  const msg = `Hi ${r.name}, your temporary PIN for ${S.shop.name} is ${temp}. Sign in with it and you'll be asked to set a new PIN.`;
  const el = sheet(`<h2>Temporary PIN: ${temp}</h2><p class="page-sub">Send it to ${esc(r.name)} at +91 ${esc(r.phone)}. They'll set their own PIN when they sign in.</p>
    <div class="actions"><a class="btn ok" href="https://wa.me/91${esc(r.phone)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${ic('chat', 'width="18" height="18"')} Send on WhatsApp</a><a class="btn ghost" href="tel:+91${esc(r.phone)}">${ic('phone', 'width="18" height="18"')} Call</a></div>`, { onClose: () => paint('requests') });
}
function reqCard(r) {
  const wa = `https://wa.me/91${r.phone}?text=${encodeURIComponent(`Hi ${r.name}, this is about your request for ${reqTitle(r)}.`)}`;
  const c = r.custom;
  const rows = [
    ['Requested', fmtWhen(r.createdAt)], ['Quantity', r.qty],
    r.unitPrice != null && ['Listed price', `${rs(r.unitPrice)} × ${r.qty} = ${rs(r.unitPrice * r.qty)}`],
    c && c.budget != null && ['Budget', rs(c.budget)], c && c.neededBy && ['Needed by', fmtDay(c.neededBy)],
    ['Contact via', r.contact === 'call' ? 'Phone call' : 'WhatsApp'], r.address && ['Address', r.address],
    r.status === 'done' && ['Sold for', rs(r.amount)],
  ].filter(Boolean);
  return `<article class="order">
    <div class="hd">${reqThumb(r)}<div class="t"><b>${esc(reqTitle(r))}</b><span>${r.type === 'custom' ? 'Custom order' : 'From the shop'}</span></div><span class="status ${r.status}">${r.status === 'new' ? 'New' : STATUS_LABEL[r.status]}</span></div>
    <div class="cust"><span class="av">${esc(r.name[0].toUpperCase())}</span><div class="who"><b>${esc(r.name)}</b><a href="tel:+91${esc(r.phone)}">+91 ${esc(r.phone.slice(0, 5))} ${esc(r.phone.slice(5))}</a></div>
      <a class="icon-btn" href="tel:+91${esc(r.phone)}" aria-label="Call ${esc(r.name)}">${ic('phone')}</a><a class="icon-btn wa" href="${esc(wa)}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(r.name)}">${ic('chat')}</a></div>
    ${c ? `<div class="body">${esc(c.description)}</div>` : ''}${r.note ? `<div class="body"><b>Note:</b> ${esc(r.note)}</div>` : ''}
    ${c && c.images.length ? `<div class="imgs">${c.images.map(s => `<img src="${esc(s)}" data-zoom="${esc(s)}" alt="Reference photo">`).join('')}</div>` : ''}
    <dl class="kv">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`).join('')}</dl>
    ${r.status === 'done' ? `<div class="actions"><button class="btn sm ghost" data-act="undo" data-id="${r.id}">Undo done</button></div>` : `<div class="actions">
      ${r.status === 'new' ? `<button class="btn sm" data-act="accepted" data-id="${r.id}">Accept</button>` : ''}
      ${r.status !== 'cancelled' ? `<button class="btn sm ok" data-act="done" data-id="${r.id}">${ic('check', 'width="16" height="16"')} Mark done</button><button class="btn sm danger" data-act="cancelled" data-id="${r.id}">Cancel</button>` : `<button class="btn sm ghost" data-act="new" data-id="${r.id}">Reopen</button>`}
    </div>`}</article>`;
}
async function reqAction(r, act, btn) {
  if (act === 'undo') return undoDone(r.id, reqTitle(r), r.amount, () => paint('requests'));
  if (act === 'done') {
    const guess = r.unitPrice != null ? r.unitPrice * r.qty : (r.custom && r.custom.budget) || '';
    const el = sheet(`<h2>Mark as done</h2><p class="page-sub">This records the sale of <b>${esc(reqTitle(r))}</b> to ${esc(r.name)} in your earnings.</p>
      <form novalidate><label class="field"><span>Amount received</span><div class="prefix rs"><b>₹</b><input class="input" name="amount" inputmode="decimal" value="${esc(guess)}" autofocus></div></label>
      <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${today()}" max="${today()}"></label>
      <div class="err"></div><button class="btn ok block" type="submit">${ic('check', 'width="18" height="18"')} Record sale</button></form>`);
    $('form', el).onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      if (f.amount.value === '' || !(Number(f.amount.value) >= 0)) { $('.err', el).textContent = 'Enter the amount received'; return; }
      try { await busy($('button', f), () => api('PATCH', '/api/requests/' + r.id, { status: 'done', amount: f.amount.value, date: f.date.value })); el.close(); S.sales = null; toast('Sale recorded 🎉'); paint('requests'); } catch {}
    };
    return;
  }
  if (act === 'cancelled') return confirmSheet('Cancel this request?', `${r.name}'s request will move to Cancelled. You can reopen it later.`, 'Cancel request', async () => { await api('PATCH', '/api/requests/' + r.id, { status: 'cancelled' }); paint('requests'); });
  try { await busy(btn, () => api('PATCH', '/api/requests/' + r.id, { status: act })); toast(act === 'accepted' ? 'Accepted. Now let them know!' : 'Reopened'); paint('requests'); } catch {}
}

function undoDone(reqId, title, amount, after) {
  confirmSheet('Undo "done"?', `The sale of ${title} (${rs(amount)}) is removed from your earnings and the request goes back to In progress.`, 'Undo', async () => {
    await api('PATCH', '/api/requests/' + reqId, { status: 'accepted' }); S.sales = null; toast('Sale removed, request back in progress'); after();
  });
}

// ---------- admin: products ----------
VIEWS.products = async v => {
  const list = await loadProducts();
  v.innerHTML = `<div class="admin-head"><h1>Products</h1><button class="btn accent only-wide" data-new>${ic('plus', 'width="18" height="18"')} New product</button></div>
    <div class="list" style="max-width:760px">${list.length ? list.map(p => `<button class="rowitem" data-id="${esc(p.id)}"><img src="${esc(p.images[0])}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(p.category || '')}${p.status !== 'available' ? ` · <span class="${p.status === 'soldout' ? 'neg' : ''}">${p.status === 'soldout' ? 'Sold out' : 'Hidden'}</span>` : ''}</span></div><div class="amt">${rs(p.price)}</div></button>`).join('')
      : `<div class="empty"><div class="art">📸</div><h3>Add your first piece</h3><p>Snap a photo, set a price, and it's live in the shop.</p><button class="btn accent" data-new>New product</button></div>`}</div>
    <button class="fab" data-new aria-label="New product">${ic('plus')}</button>`;
  $$('[data-new]', v).forEach(b => b.onclick = () => productForm());
  $$('[data-id]', v).forEach(b => b.onclick = () => productForm(list.find(p => p.id === b.dataset.id)));
};
function productForm(p) {
  const d = p ? { ...p, images: [...p.images] } : { name: '', price: '', category: '', description: '', status: 'available', images: [] };
  const cats = [...new Set((S.products || []).map(x => x.category).filter(Boolean).concat(['Keychains', 'Charms', 'Magnets', 'Figurines']))];
  const el = sheet(`<h2>${p ? 'Edit product' : 'New product'}</h2>
    <form novalidate style="margin-top:14px">
      <div class="field"><span>Photos <small>first one is the cover</small></span><div class="uploads" id="ups"></div></div>
      <label class="field"><span>Name</span><input class="input" name="name" maxlength="80" value="${esc(d.name)}" placeholder="e.g. Panda with heart keychain"></label>
      <div class="row2">
        <label class="field"><span>Price</span><div class="prefix rs"><b>₹</b><input class="input" name="price" inputmode="decimal" value="${esc(d.price)}" placeholder="199"></div></label>
        <label class="field"><span>Category</span><input class="input" name="category" list="cats" maxlength="30" value="${esc(d.category)}" placeholder="Keychains"><datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      </div>
      <label class="field"><span>Description <small>optional</small></span><textarea class="input" name="description" maxlength="1500" placeholder="Size, colours, what it comes with...">${esc(d.description)}</textarea></label>
      <div class="field"><span>Visibility</span><div class="seg" style="margin:0">${[['available', 'Available'], ['soldout', 'Sold out'], ['hidden', 'Hidden']].map(([k, l]) => `<button type="button" data-s="${k}" class="${d.status === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="err"></div>
      <button class="btn accent block" type="submit">${p ? 'Save changes' : 'Add to shop'}</button>
      ${p ? '<button class="btn danger block" type="button" id="del" style="margin-top:10px">Delete product</button>' : ''}
    </form>`);
  photoPicker($('#ups', el), d.images, 8, () => {}, true);
  $$('[data-s]', el).forEach(b => b.onclick = () => { d.status = b.dataset.s; $$('[data-s]', el).forEach(x => x.classList.toggle('on', x === b)); });
  const f = $('form', el), err = $('.err', el);
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const body = { name: f.name.value, price: f.price.value, category: f.category.value, description: f.description.value, status: d.status, images: d.images };
    if (!d.images.length) return err.textContent = 'Add at least one photo';
    if (!body.name.trim()) return err.textContent = 'Give it a name';
    if (body.price === '' || !(Number(body.price) >= 0)) return err.textContent = 'Enter a valid price';
    try { await busy($('button[type=submit]', f), () => api(p ? 'PATCH' : 'POST', '/api/products' + (p ? '/' + p.id : ''), body)); el.close(); toast(p ? 'Saved' : 'Added to the shop'); paint('products'); } catch {}
  };
  if (p) $('#del', el).onclick = () => confirmSheet('Delete this product?', 'It disappears from the shop. Past requests and sales stay in your history. To just hide it, use "Hidden" instead.', 'Delete', async () => { await api('DELETE', '/api/products/' + p.id); el.close(true); toast('Deleted'); paint('products'); });
}

// ---------- admin: money ----------
const monthsOf = (...lists) => [...new Set(lists.flat().map(x => x.date.slice(0, 7)))].sort().reverse();
let soldMonth = 'all', expMonth = 'all', plMonth = 'all';
const monthSelect = (months, cur, id) => `<div class="month-sel"><select class="input" id="${id}"><option value="all">All time</option>${months.map(m => `<option value="${m}" ${m === cur ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select></div>`;

VIEWS.sold = async v => {
  const sales = S.sales = await api('GET', '/api/sales');
  const months = monthsOf(sales); if (soldMonth !== 'all' && !months.includes(soldMonth)) soldMonth = 'all';
  const list = sales.filter(s => soldMonth === 'all' || s.date.startsWith(soldMonth));
  const total = list.reduce((a, s) => a + s.amount, 0), pieces = list.reduce((a, s) => a + s.qty, 0);
  v.innerHTML = `<div class="admin-head"><h1>Sold</h1>${monthSelect(months, soldMonth, 'm')}</div>
    <div class="stats"><div class="stat"><span>Earnings</span><b>${rs(total)}</b></div><div class="stat"><span>Orders</span><b>${list.length}</b></div><div class="stat"><span>Pieces</span><b>${pieces}</b></div></div>
    <div class="list" style="max-width:760px">${list.length ? list.map(s => `<button class="rowitem" data-id="${esc(s.id)}">${s.image ? `<img src="${esc(s.image)}" alt="">` : `<span class="ph0">${ic('spark', 'width="22" height="22" style="color:var(--accent)"')}</span>`}<div class="t"><b>${esc(s.title)}${s.qty > 1 ? ` × ${s.qty}` : ''}</b><span>${esc(s.customerName)} · ${fmtDay(s.date)}</span></div><div class="amt pos">${rs(s.amount)}</div></button>`).join('')
      : `<div class="empty"><div class="art">🏷️</div><h3>No sales yet</h3><p>When you mark a request as done, the sale is recorded here.</p></div>`}</div>`;
  $('#m', v).onchange = e => { soldMonth = e.target.value; paint('sold'); };
  $$('[data-id]', v).forEach(b => b.onclick = () => {
    const s = sales.find(x => x.id === b.dataset.id);
    const el = sheet(`<h2>${esc(s.title)}</h2><p class="page-sub">Sold to ${esc(s.customerName)} (+91 ${esc(s.phone)}), qty ${s.qty}</p>
      <form novalidate><div class="row2"><label class="field"><span>Amount</span><div class="prefix rs"><b>₹</b><input class="input" name="amount" inputmode="decimal" value="${s.amount}"></div></label>
      <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${s.date}"></label></div><div class="err"></div><button class="btn accent block">Save</button></form>${s.requestId ? '<button class="btn danger block" id="undo" style="margin-top:10px">Undo sale</button>' : ''}`);
    if (s.requestId) $('#undo', el).onclick = () => undoDone(s.requestId, s.title, s.amount, () => { el.close(true); paint('sold'); });
    $('form', el).onsubmit = async e => { e.preventDefault(); const f = e.target; if (!(Number(f.amount.value) >= 0) || f.amount.value === '') return $('.err', el).textContent = 'Enter a valid amount';
      try { await busy($('button', f), () => api('PATCH', '/api/sales/' + s.id, { amount: f.amount.value, date: f.date.value })); el.close(); toast('Saved'); paint('sold'); } catch {} };
  });
};

function expenseFields(e = {}) {
  return `<label class="field"><span>Item</span><input class="input" name="name" maxlength="100" value="${esc(e.name || '')}" placeholder="e.g. Polymer clay, white"></label>
    <div class="row2"><label class="field"><span>Quantity</span><input class="input" name="qty" maxlength="30" value="${esc(e.qty || '')}" placeholder="2 packs"></label>
    <label class="field"><span>Price paid</span><div class="prefix rs"><b>₹</b><input class="input" name="price" inputmode="decimal" value="${esc(e.price ?? '')}" placeholder="350"></div></label></div>
    <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${esc(e.date || today())}" max="${today()}"></label><div class="err"></div>`;
}
const expenseBody = f => ({ name: f.name.value, qty: f.qty.value, price: f.price.value, date: f.date.value });
const expenseBad = b => !b.name.trim() ? 'Enter the item name' : (b.price === '' || !(Number(b.price) >= 0)) ? 'Enter the price paid' : '';
VIEWS.expenses = async v => {
  const exps = S.expenses = await api('GET', '/api/expenses');
  const months = monthsOf(exps); if (expMonth !== 'all' && !months.includes(expMonth)) expMonth = 'all';
  const list = exps.filter(x => expMonth === 'all' || x.date.startsWith(expMonth));
  const total = list.reduce((a, x) => a + x.price, 0);
  v.innerHTML = `<div class="admin-head"><h1>Expenses</h1>${monthSelect(months, expMonth, 'm')}</div>
    <div class="stats"><div class="stat"><span>Spent</span><b>${rs(total)}</b></div><div class="stat"><span>Entries</span><b>${list.length}</b></div></div>
    <div style="display:grid;gap:18px;max-width:760px">
      <form class="panel" novalidate><h3 style="font-size:20px;margin-bottom:14px">Add expense</h3>${expenseFields()}<button class="btn accent block">${ic('plus', 'width="18" height="18"')} Add expense</button></form>
      <div class="list">${list.map(x => `<button class="rowitem" data-id="${esc(x.id)}"><span class="ph0">${ic('receipt', 'width="22" height="22" style="color:var(--ink-2)"')}</span><div class="t"><b>${esc(x.name)}</b><span>${x.qty ? esc(x.qty) + ' · ' : ''}${fmtDay(x.date)}</span></div><div class="amt neg">−${rs(x.price)}</div></button>`).join('')}</div>
    </div>`;
  $('#m', v).onchange = e => { expMonth = e.target.value; paint('expenses'); };
  const f = $('form', v);
  f.onsubmit = async e => {
    e.preventDefault(); const b = expenseBody(f), bad = expenseBad(b);
    if (bad) return $('.err', f).textContent = bad;
    try { await busy($('button', f), () => api('POST', '/api/expenses', b)); toast('Expense added'); paint('expenses'); } catch {}
  };
  $$('[data-id]', v).forEach(btn => btn.onclick = () => {
    const x = exps.find(e => e.id === btn.dataset.id);
    const el = sheet(`<h2>Edit expense</h2><form novalidate style="margin-top:14px">${expenseFields(x)}<button class="btn accent block" type="submit">Save changes</button><button class="btn danger block" type="button" id="del" style="margin-top:10px">Delete</button></form>`);
    const ef = $('form', el);
    ef.onsubmit = async e => { e.preventDefault(); const b = expenseBody(ef), bad = expenseBad(b); if (bad) return $('.err', ef).textContent = bad;
      try { await busy($('button[type=submit]', ef), () => api('PATCH', '/api/expenses/' + x.id, b)); el.close(); toast('Saved'); paint('expenses'); } catch {} };
    $('#del', el).onclick = () => confirmSheet('Delete this expense?', `${x.name} · ${rs(x.price)}`, 'Delete', async () => { await api('DELETE', '/api/expenses/' + x.id); el.close(true); toast('Deleted'); paint('expenses'); });
  });
};

VIEWS.money = async v => {
  const [sales, exps, reqs] = await Promise.all([api('GET', '/api/sales'), api('GET', '/api/expenses'), api('GET', '/api/requests')]);
  const months = monthsOf(sales, exps); if (plMonth !== 'all' && !months.includes(plMonth)) plMonth = 'all';
  const inM = x => plMonth === 'all' || x.date.startsWith(plMonth);
  const earn = sales.filter(inM).reduce((a, s) => a + s.amount, 0), spend = exps.filter(inM).reduce((a, x) => a + x.price, 0), pl = earn - spend;
  const open = reqs.filter(r => r.status === 'new' || r.status === 'accepted').length;
  const rows = months.map(m => { const e = sales.filter(s => s.date.startsWith(m)).reduce((a, s) => a + s.amount, 0), x = exps.filter(s => s.date.startsWith(m)).reduce((a, s) => a + s.price, 0); return { m, e, x, p: e - x }; });
  v.innerHTML = `<div class="admin-head"><h1>Profit & loss</h1>${monthSelect(months, plMonth, 'm')}</div>
    <div class="stats" style="max-width:760px">
      <div class="stat big ${pl >= 0 ? 'pos' : 'neg'}"><span>${pl >= 0 ? 'Profit' : 'Loss'} · ${plMonth === 'all' ? 'all time' : monthLabel(plMonth)}</span><b>${pl < 0 ? '−' : ''}${rs(Math.abs(pl))}</b></div>
      <div class="stat"><span>Earnings</span><b class="pos">${rs(earn)}</b></div>
      <div class="stat"><span>Expenses</span><b class="neg">${rs(spend)}</b></div>
      <div class="stat"><span>Open requests</span><b>${open}</b></div>
    </div>
    <div class="panel" style="max-width:760px"><h3 style="font-size:20px;margin-bottom:8px">Month by month</h3>
      ${rows.length ? `<table class="ledger"><thead><tr><th>Month</th><th class="n">Earned</th><th class="n">Spent</th><th class="n">Profit</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${shortMonth(r.m)}</td><td class="n">${rs(r.e)}</td><td class="n">${rs(r.x)}</td><td class="n ${r.p >= 0 ? 'pos' : 'neg'}"><b>${r.p < 0 ? '−' : ''}${rs(Math.abs(r.p))}</b></td></tr>`).join('')}</tbody></table>`
      : '<p class="hint">Sales and expenses will show up here month by month.</p>'}</div>`;
  $('#m', v).onchange = e => { plMonth = e.target.value; paint('money'); };
};

// ---------- boot ----------
(async () => {
  try {
    const [me, shop] = await Promise.all([api('GET', '/api/me'), api('GET', '/api/shop')]);
    S.me = me.user; S.shop = shop;
    $('#brand-name').textContent = shop.name; document.title = shop.name;
    await loadProducts();
    if (isAdmin()) await loadAdminInbox();
    if (S.me && S.me.mustChange) setTimeout(() => changePin(true), 400);
  } catch (e) { toast(e.message, true); }
  renderNav();
  route();
})();
}
