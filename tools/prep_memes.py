#!/usr/bin/env python3
"""Meme clips and sounds. Their sources are not in git (see MEDIA.md); put them in media/:
  media/meme-clips/   black-cat-claps.mp4, grinch-i-wore-a-tie.mp4, 70-green-screen-compilation.mp4
  media/sfx/          meme/*.mp3, Fantasy UI SFX/ (Atelier Magicae: use allowed, do not redistribute)
Writes (out/ is not in git):
  out/footage/meme_<name>/0001.png ...   24 fps, green keyed out (RGBA), cropped to the subject
  out/meme.json                          frame counts and sizes
  out/kit/<name>.wav                     48 kHz mono: each clip's own sound and the sound effects, trimmed to the onset
"""
import os, sys, json, glob, shutil, subprocess, tempfile
import numpy as np, cv2, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); REPO = ROOT
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'media')
OUT = os.path.join(REPO, 'out'); KIT = os.path.join(OUT, 'kit'); os.makedirs(KIT, exist_ok=True)
MC = os.path.join(SRC, 'meme-clips'); COMP = os.path.join(MC, '70-green-screen-compilation.mp4'); SR = 48000
# name: (file, in s, length s, crop x0 y0 x1 y1 as fractions of the frame or None, audio: keep the clip's sound)
CLIPS = {
    'cat':     (os.path.join(MC, 'black-cat-claps.mp4'), 0.55, 1.75, None, True),              # two claps
    'grinch':  (os.path.join(MC, 'grinch-i-wore-a-tie.mp4'), 3.9, 1.6, (0.55, 0, 1, 1), True, (125, 50)),   # the Grinch only (the girl's hair is left of 55 %); he is green himself, so only the pure screen green is keyed
    'free':    (COMP, 99.62, 1.1, (0, 0.05, 1, 1), True),                                       # "It's free real estate"
    'hack':    (COMP, 120.62, 1.3, (0, 0.44, 1, 1), True),                                     # HACKERMAN title (the crop leaves out another channel's button)
    'glasses': (COMP, 636.0, 0.05, (0, 0.05, 1, 1), False),                                     # deal-with-it glasses, at rest (one frame)
}
def key(bgr, lo=28, span=40):
    b, g, r = [bgr[..., i].astype(np.float32) for i in range(3)]
    d = g - np.maximum(r, b)                                   # how much greener than anything else
    a = np.clip(1 - (d - lo) / span, 0, 1)                     # soft edge from lo to lo + span
    g2 = np.minimum(g, np.maximum(r, b) + (12 if lo < 60 else 90))   # despill
    a = cv2.GaussianBlur(a, (0, 0), 0.8); a = np.clip((a - 0.25) / 0.6, 0, 1)
    return np.dstack([b, g2, r, a * 255]).astype(np.uint8)
meta = {}
for name, (f, t0, dur, crop, snd, *kk) in CLIPS.items():
    d = os.path.join(OUT, 'footage', 'meme_' + name); shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t0), '-t', str(dur), '-i', f, '-vf', 'fps=24', os.path.join(tmp, '%04d.png')], check=True)
        fr = [cv2.imread(p) for p in sorted(glob.glob(os.path.join(tmp, '*.png')))]
    H, W = fr[0].shape[:2]
    if crop: x0, y0, x1, y1 = int(crop[0] * W), int(crop[1] * H), int(crop[2] * W), int(crop[3] * H); fr = [x[y0:y1, x0:x1] for x in fr]
    ks = [key(x, *(kk[0] if kk else ())) for x in fr]; al = np.max([k[..., 3] for k in ks], 0) > 60
    lab_n, lab, st, _ = cv2.connectedComponentsWithStats(al.astype(np.uint8), connectivity=8)       # keep the big shapes (drops stray specks and the channel mark)
    keep = np.zeros_like(al)
    for i in range(1, lab_n):
        if st[i, cv2.CC_STAT_AREA] > 0.004 * al.size: keep |= lab == i
    ys, xs = np.where(keep); pad = 6; bx0, bx1, by0, by1 = max(0, xs.min() - pad), xs.max() + pad, max(0, ys.min() - pad), ys.max() + pad
    for i, k in enumerate(ks, 1):
        k = k.copy(); k[..., 3] = np.where(cv2.dilate(keep.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0, k[..., 3], 0)
        cv2.imwrite(os.path.join(d, f'{i:04d}.png'), k[by0:by1, bx0:bx1])
    meta[name] = dict(n=len(ks), w=int(bx1 - bx0), h=int(by1 - by0), src=os.path.basename(f), t0=t0)
    if snd: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t0), '-t', str(dur), '-i', f, '-ac', '1', '-ar', str(SR), '-af', f'afade=t=out:st={dur - 0.18}:d=0.18', os.path.join(KIT, f'clip_{name}.wav')], check=True)
json.dump(meta, open(os.path.join(OUT, 'meme.json'), 'w'), indent=1); print(meta)

# the sounds. lead: seconds of the file kept before its onset (the Among Us reveal has a quiet lead-in that is part of it)
SO = os.path.join(SRC, 'sfx'); P = os.path.join(SO, 'Fantasy UI SFX')
SOUNDS = {
    'alert':   (os.path.join(SO, 'meme', 'metal-gear-alert.mp3'), 0),
    'reveal':  (os.path.join(SO, 'meme', 'among-us-role-reveal.mp3'), 0.6),
    'explosion': (os.path.join(SO, 'meme', 'capcut-explosion.mp3'), 0),
    'shocked': (os.path.join(SO, 'meme', 'shocked.mp3'), 0),
    'faaah':   (os.path.join(SO, 'meme', 'faaah.mp3'), 0),
    'chime1':  (os.path.join(P, 'Fantasy', 'Fantasy_UI (1).wav'), 0),
    'chime2':  (os.path.join(P, 'Fantasy', 'Fantasy_UI (60).wav'), 0),
    'chime3':  (os.path.join(P, 'Fantasy', 'Fantasy_UI (61).wav'), 0),
    'low':     (os.path.join(P, 'Skyward Hero', 'SkywardHero_UI (20).wav'), 0),
    'jingle':  (os.path.join(P, 'Skyward Hero', 'SkywardHero_UI (34).wav'), 0),
    'piano':   (os.path.join(P, 'Piano', 'Piano_Ui (7).wav'), 0),
}
rep = {}
for name, (f, lead) in SOUNDS.items():
    with tempfile.TemporaryDirectory() as tmp:
        w = os.path.join(tmp, 'a.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-ac', '1', '-ar', str(SR), w], check=True); y, _ = sf.read(w)
    pk = np.abs(y).max(); on = int(np.argmax(np.abs(y) > pk * 0.05)); a = max(0, on - int(lead * SR) - 96); y = y[a:]
    end = np.nonzero(np.abs(y) > pk * 0.004)[0][-1] + int(0.05 * SR); y = y[:end]; n = int(0.03 * SR); y[-n:] *= np.linspace(1, 0, n)
    sf.write(os.path.join(KIT, name + '.wav'), y / pk, SR, subtype='PCM_24'); rep[name] = dict(s=round(len(y) / SR, 2), onset=round((on - a) / SR, 3))
print(rep)
