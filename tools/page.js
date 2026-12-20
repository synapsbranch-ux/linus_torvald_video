// Serve this folder and open the film page in headless Chromium at 1080x1920.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { check } = require('./check');
const REPO = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf' };
async function openFilm() {
  if (check({ quiet: true }).pictures.length && !process.env.LINUS_ALLOW_MISSING) process.exit(1);   // media not in place: see MEDIA.md
  const srv = http.createServer((req, res) => {
    const file = path.join(REPO, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(REPO)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGE ERROR', e.message)); p.on('console', m => { if (m.type() === 'error' || /missing/.test(m.text())) console.log('console:', m.text()); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html${process.env.LINUS_FONT ? '?font=' + process.env.LINUS_FONT : ''}`);   // LINUS_FONT=abel|bebas|bitcount|press|tiny5
  await p.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
  return { p, close: async () => { await browser.close(); srv.close(); } };
}
module.exports = { openFilm, REPO };
