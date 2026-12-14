// Cloudflare host for the Clay shop: D1 for data, R2 for photos, Workers Static Assets for public/.
// Laptop host is server.js; both run core.js.
import { Buffer } from 'node:buffer';
import core from './core.js';
import push from './push.js';

const { handle, emptyDb, setSeedAdmin } = core;
const ARRAYS = ['users', 'products', 'requests', 'sales', 'expenses', 'resets', 'pushsubs'];
const MAPS = ['sessions', 'fails'];

// D1 keeps one row per record (coll, id, data JSON). A request loads all rows, runs, then writes back only
// rows that changed, so two requests touching different records never clash.
// shortcut: loads every row per request; fine for a small shop, move to per-table queries past ~10k rows.
function d1Store(env) {
  return {
    async load() {
      const { results } = await env.DB.prepare('SELECT coll, id, data FROM docs').all();
      const db = emptyDb(), meta = new Map();
      for (const r of results) {
        const v = JSON.parse(r.data);
        if (ARRAYS.includes(r.coll)) db[r.coll].push(v); else if (MAPS.includes(r.coll)) db[r.coll][r.id] = v; else continue;
        meta.set(r.coll + '\u0000' + r.id, r.data);
      }
      return { db, meta };
    },
    async save(db, meta, files) {
      for (const f of files) await env.PHOTOS.put('uploads/' + f.name, f.buf, { httpMetadata: { contentType: f.type } });
      const seen = new Set(), stmts = [];
      const put = (coll, id, v) => {
        const k = coll + '\u0000' + id, data = JSON.stringify(v);
        seen.add(k);
        if (meta.get(k) !== data) stmts.push(env.DB.prepare('INSERT INTO docs (coll, id, data) VALUES (?1, ?2, ?3) ON CONFLICT (coll, id) DO UPDATE SET data = excluded.data').bind(coll, id, data));
      };
      for (const c of ARRAYS) for (const v of db[c]) put(c, v.id, v);
      for (const c of MAPS) for (const [id, v] of Object.entries(db[c])) put(c, id, v);
      for (const k of meta.keys()) if (!seen.has(k)) { const [coll, id] = k.split('\u0000'); stmts.push(env.DB.prepare('DELETE FROM docs WHERE coll = ?1 AND id = ?2').bind(coll, id)); }
      if (stmts.length) await env.DB.batch(stmts);
    },
    async getUpload(name) {
      const o = await env.PHOTOS.get('uploads/' + name);
      return o && { body: await o.arrayBuffer() };
    },
  };
}

// ---------- owner alerts ----------
async function notifyOwner(env) {
  if (!env.VAPID_PRIVATE) return;
  const jwk = JSON.parse(env.VAPID_PRIVATE);
  const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE coll = 'pushsubs'").all();
  await Promise.all(results.map(async r => {
    const status = await push.sendPush(JSON.parse(r.data).endpoint, env.VAPID_PUBLIC, jwk).catch(() => 0);
    if (status === 404 || status === 410) await env.DB.prepare("DELETE FROM docs WHERE coll = 'pushsubs' AND id = ?1").bind(r.id).run();
    else if (status >= 400 || status === 0) console.error('push failed', status);
  }));
}

// ---------- backups ----------
// Daily cron: all D1 rows -> R2 backups/db-YYYY-MM-DD.json, 30 kept. The laptop pulls these and the photos
// through /backup/* (bearer BACKUP_TOKEN secret) so a copy also lives outside Cloudflare.
const KEEP_DAYS = 30;
async function dumpD1(env) {
  const { results } = await env.DB.prepare('SELECT coll, id, data FROM docs').all();
  const key = 'backups/db-' + new Date().toISOString().slice(0, 10) + '.json';
  await env.PHOTOS.put(key, JSON.stringify(results), { httpMetadata: { contentType: 'application/json' } });
  const old = (await listAll(env, 'backups/')).filter(k => k < 'backups/db-' + new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10));
  if (old.length) await env.PHOTOS.delete(old);
  return { key, rows: results.length, pruned: old.length };
}
async function listAll(env, prefix) {
  const keys = []; let cursor;
  do { const r = await env.PHOTOS.list({ prefix, cursor }); keys.push(...r.objects.map(o => o.key)); cursor = r.truncated ? r.cursor : null; } while (cursor);
  return keys;
}
async function backupApi(request, env, p) {
  const auth = request.headers.get('authorization') || '', want = 'Bearer ' + (env.BACKUP_TOKEN || '');
  let diff = auth.length ^ want.length; for (let i = 0; i < Math.min(auth.length, want.length); i++) diff |= auth.charCodeAt(i) ^ want.charCodeAt(i);
  if (!env.BACKUP_TOKEN || diff) return new Response('Forbidden', { status: 403 });
  if (p === '/backup/manifest') {
    const backups = await listAll(env, 'backups/');
    return Response.json({ latest: backups.sort().pop() || null, photos: await listAll(env, 'uploads/') });
  }
  if (p === '/backup/now' && request.method === 'POST') return Response.json(await dumpD1(env));
  if (p === '/backup/file') {
    const key = new URL(request.url).searchParams.get('key') || '';
    if (!/^(uploads|backups)\/[\w.-]+$/.test(key)) return new Response('Bad key', { status: 400 });
    const o = await env.PHOTOS.get(key);
    return o ? new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'application/octet-stream' } }) : new Response('Not found', { status: 404 });
  }
  return new Response('Not found', { status: 404 });
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(dumpD1(env)); },
  async fetch(request, env, ctx) {
    setSeedAdmin(env);
    const url = new URL(request.url);
    const p = url.pathname;
    if (p.startsWith('/backup/')) return backupApi(request, env, p);
    if (!(p.startsWith('/api/') || p.startsWith('/uploads/') || p === '/healthz')) return env.ASSETS.fetch(request);
    const headers = {};
    for (const [k, v] of request.headers) headers[k.toLowerCase()] = v;
    const out = await handle({
      method: request.method, pathname: p, headers,
      body: Buffer.from(await request.arrayBuffer()),
      ip: headers['cf-connecting-ip'] || '', https: url.protocol === 'https:',
    }, d1Store(env));
    if (out.events && out.events.length) ctx.waitUntil(notifyOwner(env));
    const h = new Headers(out.headers);
    for (const c of out.cookies || []) h.append('Set-Cookie', c);
    return new Response(request.method === 'HEAD' ? null : out.body, { status: out.status, headers: h });
  },
};
