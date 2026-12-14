// One-time move of the laptop store to Cloudflare: writes SQL for D1 (one row per record, as worker.js expects).
// Usage: node tools/export-d1.js <data dir> <out.sql>   then: wrangler d1 execute clay-charms --remote --file=<out.sql>
const fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2);
const db = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8').replace(/^\uFEFF/, ''));
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const rows = [];
for (const c of ['users', 'products', 'requests', 'sales', 'expenses', 'resets', 'pushsubs']) for (const v of db[c] || []) rows.push([c, v.id, v]);
for (const c of ['sessions', 'fails']) for (const [id, v] of Object.entries(db[c] || {})) rows.push([c, id, v]);
fs.writeFileSync(out, rows.map(([c, id, v]) => `INSERT OR REPLACE INTO docs (coll, id, data) VALUES (${q(c)}, ${q(id)}, ${q(JSON.stringify(v))});`).join('\n') + '\n');
console.log(`${rows.length} rows -> ${out}`, Object.fromEntries(['users', 'products', 'requests', 'sales', 'expenses', 'resets', 'pushsubs'].map(c => [c, (db[c] || []).length])));
