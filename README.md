# Linus Torvalds, a 64-second video drawn in code

A vertical video (1080×1920, 24 fps, 64 s) about Linus Torvalds: the 2012 "Nvidia" moment, the 1991 post, Linux on
supercomputers, phones and Mars, the GPL, Git in ten days. Every frame is drawn by JavaScript on a canvas, and the
cuts follow the narrator's words.

There is no video framework here. `film.js` draws frame *t* on a 2D canvas, headless Chromium (Playwright) takes a
screenshot of each frame, and ffmpeg joins the frames with the sound.

## Render it

You need Node 20 or newer and ffmpeg.

```bash
npm install
npx playwright install chromium
npm run check        # lists any media that is missing
npm run render       # writes out/linus.mp4 (about 5 minutes)
```

The video uses clips, pictures, music and sounds that belong to other people. They are **not in this repository**.
[MEDIA.md](MEDIA.md) lists every file, where it comes from and where to put it. `npm run check` tells you what is
still missing.

Useful while editing:

```bash
node tools/shot.js out/preview 3.8 9.6 32.4      # stills at these times (seconds)
npm run stills                                   # two stills per scene, the scene list, and a contact sheet
LINUS_FONT=press npm run render                  # display font: abel, bebas (default), bitcount, press, tiny5
node tools/render.js out/part.mp4 --from 8 --to 12
```

To sign the ending screen, put your handle and a square picture in `brand.json`:

```json
{ "handle": "@you", "avatar": "assets/img/you.jpg" }
```

## Rebuild the footage frames and the sound

`npm run render` needs the prepared files in `out/`. They are built from the raw media in `media/` and `audio/`:

```bash
pip install -r requirements.txt
npm run prep         # footage frames, cut-outs, keyed meme clips, sound kit  -> out/footage, out/kit, assets/img
npm run audio        # word timings, music edit, cue sheet, final mix        -> timeline.json, out/mix.wav
```

The narrator is already recorded (`audio/vo/v2`). To record a new one, edit `script.json`, delete the takes you want
again and run `ELEVEN_LABS_API=<your key> python3 tools/vo.py`, then `npm run audio`.

## How it works

| File | What it does |
| --- | --- |
| `film.js` | The film: 26 scenes. Each scene is a function of time, so any frame can be drawn on its own. |
| `lib.js` | The drawing helpers: type, boxed labels, highlighter sweep, text scramble, glitch, halftone, grain and more. |
| `index.html` | The page with the canvas and the fonts. `window.renderAt(t)` draws the frame at *t* seconds. |
| `script.json` | The narrator's lines, the voice settings and which recorded variant of each take is used. |
| `timeline.json` | When every word is spoken and when each meme starts. Written by `tools/timeline.py`. |
| `tools/vo.py` | Records the narrator with ElevenLabs, two variants per take. |
| `tools/timeline.py` | Places the takes on the film as recorded. The voice is never sped up and no pause is shortened; a pause is only made longer where a meme needs room. |
| `tools/music_edit.py` | Cuts the music on bar lines so that the drop lands on the word "Zero.". |
| `tools/prep_hook.py`, `prep_assets.py`, `prep_memes.py` | Turn the raw clips into frames, cut-outs and keyed stickers, and trim the sounds. |
| `tools/cues.js`, `tools/mix.py` | Read the sound cues out of the film and mix voice, music and effects to −14 LUFS. |
| `tools/shot.js`, `sheet.py`, `render.js` | Stills, contact sheet, final video. |
| `docs/script.md` | The script and the source of every claim in it. |

## Licence

The code is under the [MIT licence](LICENSE).

The licence covers the code only. Fonts, icons, sounds and pictures in this repository keep their own licences, and
the media that is not in the repository belongs to its owners. Both are listed in [MEDIA.md](MEDIA.md). Linux, Git,
Android and NVIDIA are trademarks of their owners and appear here only to name them.
