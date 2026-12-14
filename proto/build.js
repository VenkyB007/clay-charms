// Bundles public/ + mock backend + seed photos into one HTML for the prototype artifact.
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const seed = Object.fromEntries(fs.readdirSync(path.join(__dirname, '../seed')).map(f => [f.replace('.jpg', ''), 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '../seed', f)).toString('base64')]));
let h = R('public/index.html')
  .replace(/<link rel="(icon|manifest)"[^>]*>\n/g, '')
  .replace('</title>', '</title>\n<meta name="claude:search" content="Mobile-first shop for handmade clay keychains and charms. Customers browse pieces with prices, request one or describe a custom piece with photos, and track their orders. The owner view manages requests, products, sales, expenses and profit and loss.">')
  .replace('<link rel="stylesheet" href="/styles.css">', () => '<style>\n' + R('public/styles.css') + '</style>');
const js = `window.SEED_IMG=${JSON.stringify(seed)};\n${R('proto/mock.js')}\n${R('public/app.js')}`;
if (js.includes('</script')) throw new Error('script close tag inside JS');
h = h.replace('<script src="/app.js"></script>', () => '<script>\n' + js + '\n</script>');
fs.writeFileSync(path.join(__dirname, 'index.html'), h);
// Phone preview: same bundle, status-bar/home-bar insets from the frame's query string.
const inset = '<script>{const q=new URLSearchParams(location.search);if(q.get("os"))document.documentElement.style.cssText="--sat:"+(+q.get("t")||0)+"px;--sab:"+(+q.get("b")||0)+"px"}</script>';
fs.mkdirSync(path.join(__dirname, 'devices'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'devices/app.html'), h.replace('</title>', () => '</title>\n' + inset));
fs.copyFileSync(path.join(__dirname, 'devices.src.html'), path.join(__dirname, 'devices/index.html'));
console.log('proto/index.html', (h.length / 1024).toFixed(0) + ' KB');
