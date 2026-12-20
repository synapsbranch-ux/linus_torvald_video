// Preview stills.  node tools/shot.js <outdir> <t1> [t2 ...]   |   node tools/shot.js <outdir> --scenes
// --scenes renders two frames per scene (35 % and 85 % of the way through) and prints the scene list.
const fs = require('fs'); const { openFilm } = require('./page');
(async () => {
  const [out, ...rest] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (/^t_[\d.]+\.png$/.test(f)) fs.unlinkSync(`${out}/${f}`);
  const { p, close } = await openFilm();
  let ts = rest.filter(a => a !== '--scenes').map(Number);
  if (rest.includes('--scenes')) { const sc = await p.evaluate(() => window.SCENES); sc.forEach(s => { console.log(s.t0.toFixed(2).padStart(6), s.t1.toFixed(2).padStart(6), s.type.padEnd(34), s.name); ts.push(+(s.t0 + (s.t1 - s.t0) * 0.35).toFixed(3), +(s.t0 + (s.t1 - s.t0) * 0.85).toFixed(3)); }); }
  for (const t of ts) { await p.evaluate(t => window.renderAt(t), t); await p.screenshot({ path: `${out}/t_${t.toFixed(3).padStart(7, '0')}.png` }); }
  await close(); console.log(`${ts.length} frames -> ${out}`);
})();
