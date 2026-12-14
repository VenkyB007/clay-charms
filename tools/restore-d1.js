// Turns a backup dump (backups/db-YYYY-MM-DD.json: [{coll,id,data}]) into SQL for D1.
// Usage: node tools/restore-d1.js <dump.json> <out.sql>   then: npx wrangler@4 d1 execute clay-charms --remote --file=<out.sql>
const fs = require('fs');
const [dump, out] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(dump, 'utf8'));
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
fs.writeFileSync(out, fs.readFileSync(require('path').join(__dirname, '../schema.sql'), 'utf8') + 'DELETE FROM docs;\n' + rows.map(r => `INSERT INTO docs (coll, id, data) VALUES (${q(r.coll)}, ${q(r.id)}, ${q(r.data)});`).join('\n') + '\n');
console.log(`${rows.length} rows -> ${out}`);
