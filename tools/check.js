// Check that the media the film reads is in place.  node tools/check.js   (also run by shot.js, cues.js and render.js)
// The files below are third-party media. They are not in the repository; MEDIA.md says where each one comes from.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PICTURES = ['assets/img/freeze_ol.png', 'assets/img/profile_ol.png', 'assets/img/src/linus21.jpg',
  'assets/headlines/engadget_2012.png', 'assets/headlines/linuxfoundation_2017_headline.png', 'assets/headlines/linuxfoundation_2017_masthead.png',
  'out/meme.json', ...['nvidia', 'young', 'home'].map(n => `out/footage/${n}/0001.jpg`), ...['cat', 'free', 'glasses', 'grinch', 'hack'].map(n => `out/footage/meme_${n}/0001.png`)];
const SOUND = ['out/mix.wav'];
function check({ quiet } = {}) {
  const miss = l => l.filter(f => !fs.existsSync(path.join(ROOT, f)));
  const p = miss(PICTURES), s = miss(SOUND);
  if (p.length) console.log('Missing pictures (the frames that use them would be wrong):\n  ' + p.join('\n  '));
  if (s.length) console.log('Missing sound (the video would be silent):\n  ' + s.join('\n  '));
  if (p.length || s.length) console.log('These are third-party media and are not in the repository. See MEDIA.md.');
  else if (!quiet) console.log('All media in place.');
  return { pictures: p, sound: s };
}
module.exports = { check };
if (require.main === module) { const r = check(); process.exit(r.pictures.length ? 1 : 0); }
