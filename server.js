'use strict';
// Laptop host for the Clay shop: JSON file + uploads folder, static files from public/. No dependencies.
// Cloudflare host is worker.js; both run core.js.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { handle, emptyDb, SHOP, MAX_BODY } = require('./core');

const PORT = +process.env.PORT || 5100;
const PUB = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const UP = path.join(DATA, 'uploads');
const DB_FILE = path.join(DATA, 'db.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

const fileStore = {
  async load() {
    try { return { db: JSON.parse(fs.readFileSync(DB_FILE, 'utf8').replace(/^﻿/, '')) }; }
    catch (e) { if (e.code === 'ENOENT') return { db: emptyDb() }; throw e; } // corrupt file: fail rather than overwrite it
  },
  async save(db, meta, files) {
    fs.mkdirSync(UP, { recursive: true });
    for (const f of files) fs.writeFileSync(path.join(UP, f.name), f.buf);
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  },
  async getUpload(name) {
    try { return { body: fs.readFileSync(path.join(UP, name)) }; } catch { return null; }
  },
};

function serveStatic(pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname);
  const file = path.join(PUB, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUB + path.sep)) return { status: 403, headers: {}, body: '' };
  let buf; try { buf = fs.readFileSync(file); } catch { return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: 'Not found' }; }
  return { status: 200, headers: { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }, body: buf };
}

let chain = Promise.resolve(); // one request at a time: the store is read-modify-write
http.createServer((req, res) => {
  const chunks = []; let size = 0;
  req.on('data', c => { size += c.length; if (size <= MAX_BODY + 1) chunks.push(c); });
  req.on('end', () => {
    chain = chain.then(async () => {
      const pathname = new URL(req.url, 'http://x').pathname;
      const ours = pathname.startsWith('/api/') || pathname.startsWith('/uploads/') || pathname === '/healthz';
      const out = ours
        ? await handle({
          method: req.method, pathname, headers: req.headers, body: Buffer.concat(chunks),
          ip: req.headers['cf-connecting-ip'] || req.socket.remoteAddress, https: req.headers['x-forwarded-proto'] === 'https',
        }, fileStore)
        : (req.method === 'GET' || req.method === 'HEAD') ? serveStatic(pathname) : { status: 405, headers: {}, body: '' };
      if (out.cookies && out.cookies.length) out.headers['Set-Cookie'] = out.cookies;
      res.writeHead(out.status, out.headers);
      res.end(req.method === 'HEAD' ? undefined : out.body);
    }).catch(e => { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); });
  });
}).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`${SHOP.name} on http://localhost:${PORT}  (data: ${DATA})`));
