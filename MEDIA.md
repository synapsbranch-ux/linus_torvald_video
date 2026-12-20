# Media

The MIT licence of this repository covers the code. This page lists everything else the video uses.

## In this repository

| Path | What | Source and licence |
| --- | --- | --- |
| `assets/fonts/display/` | Abel, Bebas Neue, Bitcount Grid Double, Press Start 2P, Tiny5 Duo | Google Fonts, SIL Open Font License 1.1 (licence files alongside) |
| `assets/fonts/texgyreheros-*.otf` | TeX Gyre Heros | GUST e-foundry, GUST Font License |
| npm `@fontsource/*` | Instrument Serif, JetBrains Mono, Pixelify Sans, Playfair Display, Poppins, UnifrakturCook, VT323 | SIL Open Font License 1.1 |
| `assets/img/icons/` | Linux, Git and Android glyphs | Simple Icons, CC0. The marks are trademarks of their owners. |
| `assets/img/src/nvidia_logo*.svg` | NVIDIA logo (the white one only changes the wordmark's colour) | Wikimedia Commons, `File:NVIDIA_logo.svg`. Trademark of NVIDIA Corporation. |
| `assets/img/src/nasa_PIA24547.jpg`, `assets/img/heli_ol.png` | Ingenuity on Mars, and its cut-out | NASA/JPL-Caltech/ASU/MSSS, image PIA24547, public domain |
| `audio/sfx/` | Small interface and impact sounds | Kenney, CC0 (licence files alongside) |
| `audio/vo/v2/` | The narrator, two variants per take, with word timings | Generated with ElevenLabs (voice "Jessica") from `script.json` |

Texts quoted on screen: the comp.os.minix post of 25 August 1991 (Linus Torvalds), the opening of the GNU GPL
version 2 (Free Software Foundation), a line of NVIDIA's DGX OS documentation, and a sentence from his TED talk
of 2016. `docs/script.md` has the links.

## Not in this repository

These files belong to other people, so they are not published here. Get them from their sources and put them at
the paths below. `npm run check` tells you what is missing.

| Path | What | Source |
| --- | --- | --- |
| `media/clips/linustorvladclipfckyou.mp4` | 13.8 s of "Aalto Talk with Linus Torvalds", Aalto Center for Entrepreneurship, 14 June 2012, 640×360 at 25 fps. The excerpt starts about 8 s before he says "So Nvidia…". | Internet Archive item `AaltoTalkWithLinusTorvalds` |
| `media/clips/The-Finnish-father-SnapYT.App.mp4` | 1990s outdoor interview with a young Torvalds (4 s used, from 9.3 s) | broadcaster not identified |
| `media/clips/Linus-Torvalds-is-SnapYT.App.mp4` | vertical phone clip of him at his treadmill desk (3.5 s used, from 3.7 s) | uploader not identified |
| `assets/img/src/linus21.jpg` | photo of him as a student, 356×280 | photographer not identified |
| `assets/headlines/engadget_2012.png` | capture of the headline | Engadget, Mat Smith, 18 June 2012, https://www.engadget.com/2012-06-18-linus-torvalds-nvidia-linux.html |
| `assets/headlines/linuxfoundation_2017_headline.png`, `_masthead.png` | captures of the headline and the masthead | The Linux Foundation, 20 November 2017, https://www.linuxfoundation.org/blog/blog/linux-runs-all-of-the-worlds-fastest-supercomputers |
| `audio/music/sublime-ultra-slowed.mp3` | the music, 170 s | "Sublime (Ultra Slowed)" by Beneath My Shade |
| `media/meme-clips/black-cat-claps.mp4` | green-screen clip of a black cat clapping (0.55 to 2.3 s used) | origin not identified |
| `media/meme-clips/grinch-i-wore-a-tie.mp4` | green-screen clip from The Grinch (3.9 to 5.5 s used) | Illumination / Universal |
| `media/meme-clips/70-green-screen-compilation.mp4` | compilation of green-screen memes: "It's free real estate" at 99.6 s, the Hackerman title at 120.6 s, the pixel glasses at 636 s | third-party clips |
| `media/sfx/meme/metal-gear-alert.mp3` | alert sound | Metal Gear Solid, Konami |
| `media/sfx/meme/among-us-role-reveal.mp3` | role-reveal sound | Among Us, Innersloth |
| `media/sfx/meme/capcut-explosion.mp3`, `shocked.mp3`, `faaah.mp3` | meme sounds (`faaah` is prepared but not used) | origin not identified |
| `media/sfx/Fantasy UI SFX/` | `Fantasy/Fantasy_UI (1).wav`, `(60).wav`, `(61).wav`, `Skyward Hero/SkywardHero_UI (20).wav`, `(34).wav`, `Piano/Piano_Ui (7).wav` | "Fantasy UI SFX" by Atelier Magicae. Its terms allow any use but not sharing the files. |

Built from the files above by `npm run prep` and `npm run audio`, and also not in the repository:
`assets/img/freeze_*.png`, `assets/img/profile_ol.png` and everything in `out/`.

To use other clips or sounds, change the file names and in-points at the top of the three `tools/prep_*.py` scripts.
