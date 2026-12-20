#!/usr/bin/env python3
"""Cut the 170 s track down to the Reel's length on bar lines.

Track grid (measured): beat = 0.65751 s (91.25 BPM), first beat at 0.02 s,
4 beats to the bar, 8-bar phrases. Segments are joined with a 30 ms equal-power crossfade that ends 8 ms
before the incoming downbeat, so every incoming kick keeps its transient.

usage: python3 tools/music_edit.py audio/music/sublime-ultra-slowed.mp3 out/music_edit.wav
"""
import sys, json, subprocess, tempfile, os
import numpy as np, soundfile as sf

BEAT, PHASE = 0.65751, 0.02
bar = lambda n: PHASE + (n - 1) * 4 * BEAT          # start time of bar n (1-based) in the source
# The voice sets the length (tools/timeline.py): timeline.json says how many bars play before the drop on "Zero.".
# Measured structure of the track: bars 1-7 pad (hats enter at 5), 8 a gap bar, 9-24 full, 25-32 quiet bed, 33-40 bed + hats,
# 41-47 build, 48 a gap bar, 49 pre-drop bar, 50-64 full.
NB = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'timeline.json')))['marks']['barsBeforeDrop']
assert 6 <= NB <= 20, NB
NBUILD = min(7, max(0, NB - 9)); NQUIET = NB - 5 - NBUILD                      # the quiet bed is 15 dB under the rest: 4 bars of it, then the build
# (first bar, last bar inclusive, label)
SEGMENTS = [
    (1, 4, 'intro: pumping pad, no hats'),            # opening, stakes, profile card (the music is ducked out under the card)
    (25, 24 + NQUIET, 'breakdown: quiet bed'),        # 1991, the post
] + ([(48 - NBUILD, 47, 'build: hats enter')] if NBUILD else []) + [   # 500 supercomputers, Android, Mars
    (49, 49, 'pre-drop bar: last beat is a gap'),     # "His price for all of it?"
    (50, 64, 'full section'),                         # the drop on "Zero.", GPL, Git, home, loop (trimmed to the film length by mix.py)
]
XF, LEAD = 0.030, 0.008

def main(src, out):
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 'm.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ac', '2', '-ar', '48000', wav], check=True)
        y, sr = sf.read(wav)
    total = len(y) / sr
    parts, table, t = [], [], 0.0
    for i, (b0, b1, label) in enumerate(SEGMENTS):
        a = bar(b0); b = min(bar(b1 + 1), total)
        pre = (LEAD + XF) if i else 0.0                # take a little before the bar line for the crossfade
        seg = y[int(round((a - pre) * sr)):int(round(b * sr))].copy()
        table.append(dict(video_start=round(t, 3), video_end=round(t + (b - a), 3), source_start=round(a, 3), source_end=round(b, 3),
                          bars=f'{b0}-{min(b1, 64)}', label=label))
        t += b - a
        parts.append(seg)
    out_y = parts[0]
    n = int(XF * sr)
    for seg in parts[1:]:
        lead = int(LEAD * sr)
        # the outgoing audio ends exactly on the bar line; the incoming one starts XF+LEAD before its bar line
        tail = out_y[-(n + lead):-lead] if lead else out_y[-n:]
        k = np.linspace(0, np.pi / 2, n)[:, None]
        mixed = tail * np.cos(k) + seg[:n] * np.sin(k)
        out_y = np.concatenate([out_y[:-(n + lead)], mixed, seg[n:]])
    # short fade-in, and make sure the natural tail reaches silence
    fi = int(0.01 * sr); out_y[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(0.25 * sr); out_y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sf.write(out, out_y, sr, subtype='PCM_24')
    json.dump(dict(beat=BEAT, bpm=60 / BEAT, duration=len(out_y) / sr, segments=table), open(out.replace('.wav', '.json'), 'w'), indent=1)
    for r in table: print(r)
    print('duration', round(len(out_y) / sr, 3))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
