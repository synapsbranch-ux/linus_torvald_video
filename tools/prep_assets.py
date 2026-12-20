#!/usr/bin/env python3
"""Footage and cut-outs for the shots after the opening, from the clips in media/clips/.

  young   -> out/footage/young/   1990s outdoor interview (red polo), 24 fps, pillarbox cropped, 1080 px high
  home    -> out/footage/home/    treadmill desk at home (vertical phone clip), 24 fps, 1080 px wide
  profile -> assets/img/profile_ol.png  Aalto 2012 frame, cut out, b/w, stroke outline (the profile card)
    pip install rembg onnxruntime opencv-python-headless pillow numpy
"""
import os, json, subprocess
import numpy as np, cv2
from PIL import Image
from rembg import remove, new_session
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); REPO = ROOT
RAW = os.path.join(REPO, 'media', 'clips'); FOOT = os.path.join(REPO, 'out', 'footage'); IMG = os.path.join(ROOT, 'assets', 'img')
FPS = 24
CLIPS = {   # name: (file, in-point s, frames, filter)
    'young': ('The-Finnish-father-SnapYT.App.mp4', 9.3, 96, 'crop=470:356:82:2,scale=-2:1080:flags=lanczos,unsharp=5:5:0.5'),
    'home': ('Linus-Torvalds-is-SnapYT.App.mp4', 3.7, 84, 'scale=1080:-2:flags=lanczos,unsharp=5:5:0.5'),
}
for name, (f, t0, n, vf) in CLIPS.items():
    d = os.path.join(FOOT, name); os.makedirs(d, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t0), '-i', os.path.join(RAW, f), '-frames:v', str(n), '-vf', f'fps={FPS},{vf}', '-q:v', '2', os.path.join(d, '%04d.jpg')], check=True)
    print(name, Image.open(os.path.join(d, '0001.jpg')).size)

def cutout(im, out, pad=40):
    cut = remove(im, session=new_session('u2net_human_seg'), post_process_mask=True)
    m = (np.asarray(cut)[..., 3] > 110).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8); m = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    a = cv2.GaussianBlur(m.astype(np.float32) * 255, (0, 0), 1.2)
    ys, xs = np.where(m > 0); x0, x1, y0, y1 = max(0, xs.min() - pad), min(im.width, xs.max() + 1 + pad), max(0, ys.min() - pad), im.height
    g = np.asarray(im).astype(np.float32).mean(2); lo, hi = np.percentile(g[m > 0], [1, 99]); g = np.clip((g - lo) / (hi - lo), 0, 1)
    g = np.clip((g - 0.5) * 1.2 + 0.5, 0, 1) * 255
    bw = np.dstack([g, g, g, a]).astype(np.uint8)[y0:y1, x0:x1]
    d = cv2.dilate(m * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
    small = cv2.resize(d, (d.shape[1] // 8, d.shape[0] // 8), interpolation=cv2.INTER_AREA)
    blocky = cv2.resize((small > 110).astype(np.uint8) * 255, (d.shape[1], d.shape[0]), interpolation=cv2.INTER_NEAREST)
    ol = np.zeros((*d.shape, 4), np.uint8); ol[..., :3] = (243, 244, 239); ol[..., 3] = blocky
    olim = Image.fromarray(ol[y0:y1, x0:x1]); olim.alpha_composite(Image.fromarray(bw)); olim.save(out)
    return dict(w=int(x1 - x0), h=int(y1 - y0), x0=int(x0), y0=int(y0))

tmp = '/tmp/profile_src.png'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '8.0', '-i', os.path.join(RAW, 'linustorvladclipfckyou.mp4'), '-frames:v', '1', '-vf', 'scale=1920:1080:flags=lanczos,unsharp=5:5:0.6', tmp], check=True)
mp = os.path.join(IMG, 'meta.json'); meta = json.load(open(mp))
meta['profile'] = cutout(Image.open(tmp).convert('RGB'), os.path.join(IMG, 'profile_ol.png'))
json.dump(meta, open(mp, 'w'), indent=1); print(meta['profile'])

# Ingenuity on Mars (NASA/JPL-Caltech/ASU/MSSS, PIA24547, public domain): cut-out, b/w, stroke outline -> assets/img/heli_ol.png
him = Image.open(os.path.join(IMG, 'src', 'nasa_PIA24547.jpg')).convert('RGB')
hc = remove(him, session=new_session('isnet-general-use'), post_process_mask=True); hm = (np.asarray(hc)[..., 3] > 110).astype(np.uint8)
ys, xs = np.where(hm > 0); pad = 44; x0, x1, y0, y1 = max(0, xs.min() - pad), min(him.width, xs.max() + 1 + pad), max(0, ys.min() - pad), min(him.height, ys.max() + 1 + pad)
a = cv2.GaussianBlur(hm.astype(np.float32) * 255, (0, 0), 1.0)
g = np.asarray(him).astype(np.float32).mean(2); lo, hi = np.percentile(g[hm > 0], [1, 99]); g = np.clip((g - lo) / (hi - lo), 0, 1); g = np.clip((g - 0.5) * 1.25 + 0.5, 0, 1) * 255
bw = np.dstack([g, g, g, a]).astype(np.uint8)[y0:y1, x0:x1]
d = cv2.dilate(hm * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
small = cv2.resize(d, (d.shape[1] // 8, d.shape[0] // 8), interpolation=cv2.INTER_AREA)
blocky = cv2.resize((small > 110).astype(np.uint8) * 255, (d.shape[1], d.shape[0]), interpolation=cv2.INTER_NEAREST)
ol = np.zeros((*d.shape, 4), np.uint8); ol[..., :3] = (243, 244, 239); ol[..., 3] = blocky
olim = Image.fromarray(ol[y0:y1, x0:x1]); olim.alpha_composite(Image.fromarray(bw)); olim.save(os.path.join(IMG, 'heli_ol.png'))
meta = json.load(open(mp)); meta['heli'] = dict(w=int(x1 - x0), h=int(y1 - y0)); json.dump(meta, open(mp, 'w'), indent=1); print(meta['heli'])
