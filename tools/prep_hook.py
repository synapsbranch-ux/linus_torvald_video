#!/usr/bin/env python3
"""Hook assets from the 2012 Aalto clip (media/clips/linustorvladclipfckyou.mp4, 640x360, 25 fps).

  footage  -> out/footage/nvidia/0001.jpg ...   24 fps, starts at IN (clip seconds), 3x Lanczos upscale
  freeze   -> assets/img/freeze_cut.png (b/w cut-out), freeze_ol.png (stroke outline), freeze_thr.png (threshold),
              assets/img/meta.json (size, face box, fingertip)
    pip install rembg onnxruntime opencv-python-headless pillow numpy
"""
import os, json, subprocess
import numpy as np, cv2
from PIL import Image
from rembg import remove, new_session
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); REPO = ROOT
RAW = os.path.join(REPO, 'media', 'clips', 'linustorvladclipfckyou.mp4')
FOOT = os.path.join(REPO, 'out', 'footage', 'nvidia'); IMG = os.path.join(ROOT, 'assets', 'img')
IN, N, FPS, FREEZE = 7.79, 44, 24, 32          # clip in-point (s), frames to extract, film fps, freeze frame (film frame)
os.makedirs(FOOT, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(IN), '-i', RAW, '-frames:v', str(N),
                '-vf', f'fps={FPS},scale=1920:1080:flags=lanczos,unsharp=5:5:0.6', '-q:v', '2', os.path.join(FOOT, '%04d.jpg')], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(IN), '-t', '4.2', '-i', RAW, '-ac', '2', '-ar', '48000',
                os.path.join(REPO, 'out', 'clip_nvidia.wav')], check=True)

im = Image.open(os.path.join(FOOT, f'{FREEZE + 1:04d}.jpg')).convert('RGB')
cut = remove(im, session=new_session('u2net_human_seg'), post_process_mask=True)
arr = np.asarray(cut).copy(); m = (arr[..., 3] > 110).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
keep = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])); m = (lab == keep).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
a = cv2.GaussianBlur(m.astype(np.float32) * 255, (0, 0), 1.2)
ys, xs = np.where(m > 0); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
pad = 40; x0, y0 = max(0, x0 - pad), max(0, y0 - pad); x1 = min(im.width, x1 + pad); y1 = im.height
rgb = np.asarray(im).astype(np.float32)
g = rgb.mean(2); lo, hi = np.percentile(g[m > 0], [1, 99]); g = np.clip((g - lo) / (hi - lo), 0, 1)
g = np.clip((g - 0.5) * 1.2 + 0.5, 0, 1) * 255
bw = np.dstack([g, g, g, a]).astype(np.uint8)[y0:y1, x0:x1]
Image.fromarray(bw).save(os.path.join(IMG, 'freeze_cut.png'))
# stroke outline: dilated matte, stepped (blocky) edge, off-white
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)); d = cv2.dilate(m * 255, k)
small = cv2.resize(d, (d.shape[1] // 8, d.shape[0] // 8), interpolation=cv2.INTER_AREA)
blocky = cv2.resize((small > 110).astype(np.uint8) * 255, (d.shape[1], d.shape[0]), interpolation=cv2.INTER_NEAREST)
ol = np.zeros((*d.shape, 4), np.uint8); ol[..., :3] = (243, 244, 239); ol[..., 3] = blocky
olim = Image.fromarray(ol[y0:y1, x0:x1]); olim.alpha_composite(Image.fromarray(bw)); olim.save(os.path.join(IMG, 'freeze_ol.png'))
# threshold: pure black and white inside the matte (soft pre-blur so the 360p source gives clean shapes)
gb = cv2.GaussianBlur(g, (0, 0), 2.0); thr = np.where(gb > 118, 243, 10).astype(np.uint8)
th = np.dstack([thr, thr, thr, a.astype(np.uint8)])[y0:y1, x0:x1]
Image.fromarray(th).save(os.path.join(IMG, 'freeze_thr.png'))
meta = dict(freeze=dict(w=int(x1 - x0), h=int(y1 - y0), x0=int(x0), y0=int(y0), frame=FREEZE, clip_in=IN))
json.dump(meta, open(os.path.join(IMG, 'meta.json'), 'w'), indent=1); print(meta)
