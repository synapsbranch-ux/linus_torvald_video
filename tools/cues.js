// Dump the film's cue sheet (scenes, sound cues, words) to out/cues.json for the mixer and the docs.
const fs = require('fs'), path = require('path'); const { openFilm, REPO } = require('./page');
(async () => {
  const { p, close } = await openFilm();
  const d = await p.evaluate(() => ({ duration: window.DURATION, fps: window.FPS, scenes: window.SCENES, sfx: window.SFX, words: window.WORDS, marks: window.MARKS }));
  const out = path.join(REPO, 'out', 'cues.json'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(d, null, 1));
  await close(); const n = {}; d.sfx.forEach(s => n[s.type] = (n[s.type] || 0) + 1); console.log(d.scenes.length, 'scenes,', d.sfx.length, 'sound cues', n);
})();
