// Render the film.  node tools/render.js [out.mp4] [audio.wav] [--from s --to s]
// Every frame is drawn deterministically at 24 fps and piped to ffmpeg as PNG; audio is muxed as AAC 256k.
const fs = require('fs'), path = require('path'); const { spawn } = require('child_process'); const { openFilm, REPO } = require('./page');
(async () => {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf(n); if (i < 0) return null; const v = a[i + 1]; a.splice(i, 2); return v; };
  const from = Number(opt('--from') || 0), toArg = opt('--to');
  const out = a[0] || path.join(REPO, 'out/linus.mp4'), audio = a[1] || path.join(REPO, 'out/mix.wav');
  const { p, close } = await openFilm(); const dur = await p.evaluate(() => window.DURATION), FPS = 24, to = toArg ? Number(toArg) : dur;
  const f0 = Math.round(from * FPS), f1 = Math.round(to * FPS);
  const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
  if (fs.existsSync(audio)) args.push('-ss', String(from), '-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k');
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-t', ((f1 - f0) / FPS).toFixed(3), '-movflags', '+faststart', out);
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] }); const t0 = Date.now();
  for (let i = f0; i < f1; i++) {
    await p.evaluate(t => window.renderAt(t), i / FPS + 1e-4);
    const buf = await p.screenshot({ type: 'png' }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((i - f0) % 240 === 0) console.log(`frame ${i - f0}/${f1 - f0}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await close(); console.log('done ->', out);
})();
