#!/usr/bin/env python3
"""Place the recorded narrator on the film's time line and write the word times the film reads.

    python3 tools/timeline.py [dir with take<k><variant>.mp3 + .json]     (default: audio/vo/v2)

Rule: the voice is never sped up and no pause is ever shortened. The takes play exactly as recorded.
A take is only ever cut in the middle of a pause between two sentences, and only to make that pause LONGER, where a
meme or a sound gets its own beat ("holds"). The picture is cut to the words, and the music follows:
tools/music_edit.py reads the number of bars before the drop from timeline.json, so that the drop lands on "Zero.".
The time still missing to the next bar line is shared between the holds before the drop.

Writes
  out/vo_dry.wav   the 2012 clip's own sound (opening and closing) + the narrator, at film time
  timeline.json          every word with start/end in film time, the marks, the beat grid
"""
import os, sys, json, math, subprocess, tempfile
import numpy as np, soundfile as sf, pyloudnorm as pyln
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); REPO = ROOT
OUT = os.path.join(REPO, 'out'); os.makedirs(OUT, exist_ok=True)
VO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'audio', 'vo', 'v2')
S = json.load(open(os.path.join(ROOT, 'script.json'))); TXT = {l['id']: l['text'] for l in S['lines']}; PICK = S['pick']
BEAT, FPS, SR = 0.65751, 24, 48000; BAR = 4 * BEAT
CLIP_FREEZE = 32 / FPS                       # film.js: the freeze frame of the opening clip
up = lambda t, step: math.ceil(t / step - 1e-6) * step
fr = lambda n: n / FPS

# holds: (line, index of the word the hold follows) -> name, seconds added to the natural pause
HOLDS = {('L03', 11): ('alert', 0.8), ('L05', 7): ('hack', 1.15), ('L07', 6): ('always', 1.2), ('L08', 6): ('free', 1.05),
         ('L09', 6): ('boom', 0.75), ('L09', 14): ('cat', 1.5), ('L11', 13): ('grinch', 1.35)}
FLEX = ['hack', 'always']                    # holds that take up the time to the bar line of the drop (plus the gap before L08)
CARD, TUX = 2.2, 0.95                        # profile card (voice silent), then the emblem, at least this long
GAP = 0.33                                   # added between two takes where no hold sits: about 0.5 s from word to word, like the pauses inside the takes

def words_of(chars, st, en):
    out, cur, s, pe = [], '', None, None
    for c, b, e in zip(chars, st, en):
        if c == ' ':
            if cur: out.append([cur, s, pe]); cur, s = '', None
        else:
            if s is None: s = b
            cur += c; pe = e
    if cur: out.append([cur, s, pe])
    return out

# ---- 1. the takes, as recorded: pieces between the holds ----
PIECES = []                                  # dict(audio, words [(line, idx, w, s, e) relative to the piece], after: hold name or None)
for k, ids in enumerate(S['takes'], 1):
    base = os.path.join(VO, f'take{k}{PICK[k - 1]}'); al = json.load(open(base + '.json'))['alignment']
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 't.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', base + '.mp3', '-ac', '1', '-ar', str(SR), wav], check=True)
        y, _ = sf.read(wav)
    pos, W = 0, []
    for lid in ids:
        n = len(TXT[lid]); ch, st, en = (al[q][pos:pos + n] for q in ('characters', 'character_start_times_seconds', 'character_end_times_seconds'))
        assert ''.join(ch) == TXT[lid], (lid, ''.join(ch)); pos += n + 1
        W += [[lid, i, w, s, e] for i, (w, s, e) in enumerate(words_of(ch, st, en))]
    # the alignment starts the first word at 0 and ends the last one at the end of the file, but a take has 0.05-0.12 s of
    # silence before the speech and 0.3-1.0 s after it: take both from the sound itself, so that the cuts and the memes sit on the words
    hop = 240; env = np.array([np.sqrt((y[i:i + hop] ** 2).mean()) for i in range(0, len(y) - hop, hop)]); pk = env.max()
    aon = np.argmax(env > pk * 0.05) * hop / SR; aend = (len(env) - np.argmax(env[::-1] > pk * 0.03)) * hop / SR
    W[0][3] = max(W[0][3], aon - 0.01); W[-1][4] = min(W[-1][4], aend + 0.03)
    cuts = [i for i, w in enumerate(W[:-1]) if (w[0], w[1]) in HOLDS]          # cut after word i
    a = max(0.0, W[0][3] - 0.05); start = 0
    for i in cuts + [len(W) - 1]:
        last = i == len(W) - 1
        b = min(len(y) / SR, W[i][4] + 0.12) if last else (W[i][4] + W[i + 1][3]) / 2
        seg = y[int(a * SR):int(b * SR)].copy(); f = int(0.008 * SR); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
        PIECES.append(dict(audio=seg, words=[(l, j, w, s - a, e - a) for l, j, w, s, e in W[start:i + 1]], hold=HOLDS.get((W[i][0], W[i][1])), take=k, last=last))
        a, start = b, i + 1

# ---- 2. placement ----
def place(extra):
    """extra: seconds added to each flexible hold and to the gap before L08"""
    t = 3 * BEAT + 0.02; M = {}; P = []
    for p in PIECES:
        l0, j0 = p['words'][0][:2]
        if (l0, j0) == ('L04', 0): t = M['musicBack']
        if (l0, j0) == ('L08', 0): t += extra
        P.append(t); end = t + len(p['audio']) / SR; lastw = t + p['words'][-1][4]
        if p['hold']:
            name, h = p['hold']; h += extra if name in FLEX else 0
            M[name] = round(lastw + 0.12, 4); M[name + 'Len'] = round(end + h - lastw - 0.12, 4); t = end + h
            if name == 'alert':
                M['card'] = round(up(t, 1 / FPS), 4); M['musicBack'] = up(M['card'] + CARD + TUX, BEAT); M['emblem'] = round(M['card'] + CARD, 4)
        else: t = end + GAP
    return P, M, lastw + 0.35
def zero_at(P):
    for p, t in zip(PIECES, P):
        for l, j, w, s, e in p['words']:
            if l == 'L08' and j == 6: assert w.startswith('Zero'); return t + s
P, M, _ = place(0.0); tz = zero_at(P); drop = up(tz, BAR); slack = drop - tz
P, M, tEnd = place(slack / (len(FLEX) + 1)); tz = zero_at(P); assert abs(tz - drop) < 1e-3, (tz, drop)
endclip = up(tEnd, 1 / FPS); closer = endclip + CLIP_FREEZE; ENDING = 2.3; DUR = up(closer + ENDING, 1 / FPS)
M.update(drop=round(drop, 4), endClip=round(endclip, 4), closer=round(closer, 4), barsBeforeDrop=int(round(drop / BAR)))
M['musicBack'] = round(M['musicBack'], 4)

# ---- 3. the voice track and the timeline ----
N = int(DUR * SR); nar = np.zeros(N + SR)
words = [dict(line='L01', w=w, s=s) for w, s in [('So', 0.04), ('Nvidia,', 0.29), ('fuck', 0.58), ('you.', 0.67)]]   # the clip: from its loudness envelope
words += [dict(line='L13', w=w, s=round(endclip + s, 3)) for w, s in [('So', 0.04), ('Nvidia,', 0.29), ('fuck', 0.58), ('you.', 0.67)]]   # the same clip closes the Reel
span = {}
for p, t in zip(PIECES, P):
    i0 = int(round(t * SR)); nar[i0:i0 + len(p['audio'])] += p['audio']
    for l, j, w, s, e in p['words']:
        words.append(dict(line=l, w=w, s=round(t + s, 3), e=round(t + e, 3))); a, b = span.get(l, (9e9, 0)); span[l] = (min(a, t + s), max(b, t + e))
lines = [dict(id='L01', speaker='torvalds-2012-clip', text='So Nvidia, fuck you.', start=0.04, end=0.79)]
lines += [dict(id=l, speaker='narrator', text=TXT[l], start=round(span[l][0], 3), end=round(span[l][1], 3)) for l in sorted(span)]
lines.append(dict(id='L13', speaker='torvalds-2012-clip', text='So Nvidia, fuck you.', start=round(endclip + 0.04, 3), end=round(endclip + 0.79, 3)))
c, sr = sf.read(os.path.join(OUT, 'clip_nvidia.wav')); assert sr == SR; c = c.mean(1); t = np.arange(len(c)) / SR
lc = pyln.Meter(SR, block_size=0.2).integrated_loudness(c[: int(CLIP_FREEZE * SR)]); ln = pyln.Meter(SR).integrated_loudness(nar[:N])
c *= 10 ** ((ln - lc) / 20)                                    # his words as loud as the narrator
env = np.where(t < CLIP_FREEZE, 1.0, 10 ** (-9 / 20) * np.clip(1 - (t - CLIP_FREEZE) / 1.5, 0, 1) ** 1.5)   # then the room under the freeze (L-cut)
track = nar[:N].copy(); c1 = c * env; m = min(N, len(c1)); track[:m] += c1[:m]
i0 = int(round(endclip * SR)); m = min(N - i0, len(c1)); track[i0:i0 + m] += c1[:m]                         # closing: the same clip
sf.write(os.path.join(OUT, 'vo_dry.wav'), track, SR, subtype='PCM_24')
json.dump(dict(fps=FPS, beat=BEAT, phase=0.0, duration=round(DUR, 4), marks=M, lines=lines, words=words), open(os.path.join(ROOT, 'timeline.json'), 'w'), indent=1)
for l in lines: print(l['id'], f"{l['start']:6.2f} - {l['end']:6.2f}", l['text'][:60])
print({k: v for k, v in M.items()})
nw = sum(1 for w in words if w['line'] not in ('L01', 'L13')); sp = sum(len(p['audio']) for p in PIECES) / SR
print(f"{nw} narrator words in {sp:.1f} s of recording = {nw / sp:.2f} words/s, untouched; time added before the drop: {slack:.2f} s over {len(FLEX) + 1} pauses; duration {DUR:.2f} s")
