// Owner forgot her PIN (no one above her to reset it in the app): sets a new PIN straight in D1.
// Usage: node tools/reset-pin.js <10-digit phone> <new 4-digit pin>   (needs `wrangler login` on this PC)
const { execFileSync } = require('child_process');
const { hashPin } = require('../core');
const [phone, pin] = process.argv.slice(2);
if (!/^\d{10}$/.test(phone || '') || !/^\d{4}$/.test(pin || '')) { console.error('usage: node tools/reset-pin.js <phone> <pin>'); process.exit(1); }
(async () => {
  const h = await hashPin(pin);
  const sql = `UPDATE docs SET data = json_remove(json_set(data, '$.pin', '${h}'), '$.mustChange') WHERE coll = 'users' AND json_extract(data, '$.phone') = '${phone}'`;
  const out = execFileSync('npx', ['-y', 'wrangler@4', 'd1', 'execute', 'clay-charms', '--remote', '--json', '--command', sql], { cwd: __dirname + '/..', shell: true, encoding: 'utf8' });
  const changes = JSON.parse(out)[0].meta.changes;
  console.log(changes ? `PIN updated for ${phone}` : `No account with phone ${phone}`);
})();
