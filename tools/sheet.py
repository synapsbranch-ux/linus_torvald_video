#!/usr/bin/env python3
"""Contact sheet of preview stills: python3 tools/sheet.py <dir> <out.jpg> [cols]"""
import sys, glob, os
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 8
fs = sorted(glob.glob(os.path.join(d, 't_*.png'))); w, h = 270, 480; rows = -(-len(fs) // cols)
sh = Image.new('RGB', (cols * w, rows * h), (40, 0, 60)); dr = ImageDraw.Draw(sh)
for i, f in enumerate(fs):
    x, y = (i % cols) * w, (i // cols) * h; sh.paste(Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    dr.rectangle([x, y, x + 52, y + 12], fill=(0, 0, 0)); dr.text((x + 3, y), os.path.basename(f)[2:-4], fill=(255, 255, 0))
sh.save(out, quality=85); print(out, len(fs))
