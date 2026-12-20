#!/usr/bin/env python3
"""Mix voice + music + sound effects for the Reel.

  node tools/cues.js                                  # writes out/cues.json (sound cues from film.js)
  python3 tools/music_edit.py audio/music/sublime-ultra-slowed.mp3 out/music_edit.wav
  python3 tools/timeline.py                           # writes out/vo_dry.wav
  python3 tools/mix.py                                # writes mix.wav, mix_novoice.wav, stems, mix_report.json

Chain:
  voice : high-pass 95 Hz, -2 dB at 320 Hz, +2.5 dB shelf from 5 kHz, compressor 4:1, 35 ms room at -22 dB
  music : ducked by up to 7 dB under the voice (attack 40 ms, release 350 ms), full level in the gaps
  sfx   : every cue from film.js. Kenney CC0 files for the small sounds; the meme sounds, the meme clips' own
          sound and the chimes of the UI sound pack come from out/kit (tools/prep_memes.py), each set to a loudness
  master: -14 LUFS integrated, true peak under -1 dBTP
"""
import os, json, subprocess, tempfile
import numpy as np, soundfile as sf, pyloudnorm as pyln
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'out')
SR = 48000
cues = json.load(open(os.path.join(OUT, 'cues.json'))); DUR = cues['duration']; N = int(DUR * SR)
rng = np.random.default_rng(5)

def load(name):
    y, sr = sf.read(os.path.join(ROOT, 'audio', 'sfx', name + '.ogg'))
    if y.ndim > 1: y = y.mean(1)
    if sr != SR:
        n = int(len(y) * SR / sr); y = np.interp(np.linspace(0, len(y) - 1, n), np.arange(len(y)), y)
    return y / (np.abs(y).max() + 1e-9)
def env(n, a=0.005, r=0.05):
    e = np.ones(n); na, nr = int(a * SR), int(r * SR); e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i, v in enumerate(x): s = (1 - a) * v + a * s; y[i] = s
    return y
def sweep_noise(dur, f0, f1, q=3.0):                 # band-passed noise whose centre sweeps: whoosh / riser
    n = int(dur * SR); x = rng.standard_normal(n); t = np.arange(n) / SR; fc = f0 * (f1 / f0) ** (t / dur)
    y = np.zeros(n); lp = bp = 0.0
    for i in range(n):
        f = 2 * np.sin(np.pi * fc[i] / SR); hp = x[i] - lp - bp / q; bp += f * hp; lp += f * bp; y[i] = bp
    return y / (np.abs(y).max() + 1e-9)
def synth(kind):
    if kind == 'whoosh': y = sweep_noise(0.42, 300, 5200) * np.sin(np.linspace(0, np.pi, int(0.42 * SR))) ** 2
    elif kind == 'zoom': y = sweep_noise(0.7, 180, 3800) * np.sin(np.linspace(0, np.pi, int(0.7 * SR))) ** 1.5
    elif kind == 'riser':
        n = int(0.55 * SR); t = np.arange(n) / SR; y = sweep_noise(0.55, 400, 7000) * (t / 0.55) ** 2 + 0.3 * np.sin(2 * np.pi * (200 * t + 900 * t * t)) * (t / 0.55) ** 2
    elif kind == 'sub':
        n = int(1.9 * SR); t = np.arange(n) / SR; f = 34 + 70 * np.exp(-t * 5); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.1) * env(n, 0.003, 0.3)
    elif kind == 'pour':
        n = int(1.5 * SR); y = np.zeros(n)
        for k in range(150):
            i = int((rng.random() ** 0.7) * (n - 600)); c = TICK[: 500] * (0.3 + 0.7 * rng.random()); y[i:i + len(c)] += c
        y *= np.sin(np.linspace(0, np.pi, n)) ** 0.7
    return y / (np.abs(y).max() + 1e-9)

TICK = load('tick_001')
def burst(src, n, span, jitter=0.4):                  # n copies spread over span seconds: typing / scramble flurries
    y = np.zeros(int(span * SR) + len(src[0]) + 10)
    for k in range(n):
        s = src[k % len(src)]; i = int((k + jitter * rng.random()) / n * span * SR); y[i:i + len(s)] += s * (0.5 + 0.5 * rng.random())
    return y / (np.abs(y).max() + 1e-9)

F = {k: load(k) for k in ['tick_001', 'tick_002', 'click_003', 'glitch_001', 'glitch_003', 'scratch_001', 'scratch_004', 'select_003', 'pluck_001', 'drop_002', 'error_004', 'scroll_003', 'bong_001',
                          'minimize_004', 'impactPunch_heavy_001', 'impactSoft_heavy_002', 'impactGlass_heavy_002', 'impactPlate_heavy_002', 'lowFrequency_explosion_000', 'explosionCrunch_000',
                          'explosionCrunch_002', 'click1', 'switch3', 'mouseclick1']}
SY = {k: synth(k) for k in ['whoosh', 'zoom', 'riser', 'sub', 'pour']}
def mixof(*parts):
    n = max(len(p) for p, _ in parts); y = np.zeros(n)
    for p, g in parts: y[:len(p)] += p * g
    return y / (np.abs(y).max() + 1e-9)
# cue type -> (sound, level in dB relative to the SFX bus, source text for the ledger)
T = {
    'tick':    (F['tick_001'], -22, 'Kenney Interface Sounds tick_001'),
    'key':     (F['click1'], -20, 'Kenney UI Audio click1'),
    'scramble': (burst([F['glitch_003'], F['tick_002'], F['click_003']], 9, 0.36), -14, 'Kenney Interface Sounds glitch_003 + tick_002 + click_003 (layered)'),
    'ticks':   (burst([F['tick_001'], F['tick_002']], 14, 0.55), -15, 'Kenney Interface Sounds tick_001/002 (burst)'),
    'typing':  (burst([F['click1'], F['mouseclick1']], 26, 1.2), -19, 'Kenney UI Audio click1 + mouseclick1 (burst)'),
    'lock':    (F['select_003'], -13, 'Kenney Interface Sounds select_003'),
    'shutter': (mixof((F['switch3'], 1), (F['click_003'], 0.6)), -11, 'Kenney UI Audio switch3 + Interface Sounds click_003'),
    'glitch':  (burst([F['glitch_001'], F['glitch_003']], 5, 0.11), -12, 'Kenney Interface Sounds glitch_001/003 (burst)'),
    'pop':     (mixof((F['pluck_001'], 1), (F['drop_002'], 0.5)), -11, 'Kenney Interface Sounds pluck_001 + drop_002'),
    'thud':    (F['impactSoft_heavy_002'], -9, 'Kenney Impact Sounds impactSoft_heavy_002'),
    'impact':  (mixof((F['impactPunch_heavy_001'], 1), (SY['sub'][: int(0.9 * SR)], 0.8)), -6, 'Kenney Impact Sounds impactPunch_heavy_001 + synthesised sub drop'),
    'boom':    (mixof((F['lowFrequency_explosion_000'], 1), (SY['sub'], 1), (F['impactPunch_heavy_001'], 0.5)), -2, 'Kenney Sci-fi Sounds lowFrequency_explosion_000 + synthesised sub drop'),
    'quake':   (mixof((F['explosionCrunch_002'], 0.8), (F['lowFrequency_explosion_000'], 1), (SY['sub'], 0.7)), -3, 'Kenney Sci-fi Sounds explosionCrunch_002 + lowFrequency_explosion_000'),
    'debris':  (mixof((F['impactGlass_heavy_002'], 1), (burst([F['tick_002'], F['click_003']], 10, 0.5), 0.5)), -12, 'Kenney Impact Sounds impactGlass_heavy_002'),
    'shot':    (mixof((F['explosionCrunch_000'][: int(0.5 * SR)] * env(int(0.5 * SR), 0.001, 0.3), 1), (F['impactPlate_heavy_002'], 0.6)), -5, 'Kenney Sci-fi Sounds explosionCrunch_000 + Impact Sounds impactPlate_heavy_002'),
    'whoosh':  (SY['whoosh'], -12, 'synthesised (band-passed noise sweep)'),
    'zoom':    (SY['zoom'], -12, 'synthesised (band-passed noise sweep)'),
    'riser':   (SY['riser'], -10, 'synthesised (noise sweep + rising tone)'),
    'draw':    (F['scroll_003'][: int(0.45 * SR)] * env(int(0.45 * SR), 0.01, 0.15), -17, 'Kenney Interface Sounds scroll_003'),
    'marker':  (F['scratch_004'], -14, 'Kenney Interface Sounds scratch_004'),
    'swipe':   (F['minimize_004'], -15, 'Kenney Interface Sounds minimize_004'),
    'error':   (F['error_004'], -13, 'Kenney Interface Sounds error_004'),
    'ping':    (F['bong_001'], -11, 'Kenney Interface Sounds bong_001'),
    'sub':     (SY['sub'], -7, 'synthesised sub drop (sine falling 104 -> 34 Hz)'),
    'pour':    (SY['pour'], -15, 'synthesised from Kenney Interface Sounds tick_001'),
}
# ---- second pass: a small clean kit. Every sample is trimmed to its onset so that the
# sound starts on the frame of the cue, gets a short fade-out, and is played in the centre. The profile
# card's hit is the meme reveal sound (see below).
def clean(y, tail=0.02):
    y = np.asarray(y, float); pk = np.abs(y).max() + 1e-9; on = int(np.argmax(np.abs(y) > pk * 0.03)); y = y[max(0, on - 48):].copy()
    n = min(int(tail * SR), len(y)); y[-n:] *= np.linspace(1, 0, n); return y / pk
T = {
    'glitch':  (clean(np.concatenate([F['glitch_001'][: int(0.07 * SR)], F['glitch_003'][: int(0.09 * SR)]])), -14, 'Kenney Interface Sounds glitch_001 + glitch_003'),
    'shutter': (clean(mixof((F['switch3'], 1), (F['click_003'], 0.6))), -13, 'Kenney UI Audio switch3 + Interface Sounds click_003'),
    'soft':    (clean(F['impactSoft_heavy_002']), -11, 'Kenney Impact Sounds impactSoft_heavy_002'),
    'marker':  (clean(F['scratch_004']), -17, 'Kenney Interface Sounds scratch_004'),
    'swipe':   (clean(F['minimize_004']), -17, 'Kenney Interface Sounds minimize_004'),
    'click':   (clean(F['click_003']), -19, 'Kenney Interface Sounds click_003'),
}
# ---- third pass: the heavy punch + sub drop and the pluck pop are gone. In their place: the meme and pack
# sounds (out/kit). Each is set to a loudness (LUFS of the sound itself, in the finished SFX bus) instead of a peak.
KIT = os.path.join(OUT, 'kit')
KLUFS = {'reveal': -12.5, 'explosion': -15.0, 'shocked': -16.0, 'alert': -16.0, 'clip_free': -15.5, 'clip_hack': -18.0, 'clip_grinch': -15.0, 'clip_cat': -15.0,
         'low': -18.0, 'chime1': -25.0, 'chime2': -25.0, 'chime3': -25.0, 'jingle': -21.0, 'piano': -21.0, 'faaah': -17.0}
KSRC = {'reveal': 'media/sfx/meme/among-us-role-reveal.mp3', 'explosion': 'media/sfx/meme/capcut-explosion.mp3', 'shocked': 'media/sfx/meme/shocked.mp3', 'alert': 'media/sfx/meme/metal-gear-alert.mp3',
        'clip_free': "media/meme-clips: 70-green-screen compilation, \"It's free real estate\" (its own sound)", 'clip_hack': 'media/meme-clips: 70-green-screen compilation, "Hackerman" (its own sound)',
        'clip_grinch': 'media/meme-clips: Grinch "I wore a tie" clip (its own sound)', 'clip_cat': 'media/meme-clips: black cat claps clip (its own sound)', 'low': 'Fantasy UI SFX (Atelier Magicae): Skyward Hero 20',
        'chime1': 'Fantasy UI SFX (Atelier Magicae): Fantasy UI 1', 'chime2': 'Fantasy UI SFX (Atelier Magicae): Fantasy UI 60', 'chime3': 'Fantasy UI SFX (Atelier Magicae): Fantasy UI 61', 'jingle': 'Fantasy UI SFX (Atelier Magicae): Skyward Hero 34', 'piano': 'Fantasy UI SFX (Atelier Magicae): Piano UI 7'}
KPEAK = {'low': -9, 'shocked': -6, 'explosion': -4, 'alert': -5, 'chime1': -13, 'chime2': -13, 'chime3': -13, 'jingle': -9, 'piano': -9}   # dBFS; default -3
KFADE = {'explosion': (0.55, 1.25, 0.12), 'shocked': (0.45, 0.8, 0.0)}   # start of the fade, end of the fade (s), level kept after it
def kit(name):
    y, sr = sf.read(os.path.join(KIT, name + '.wav')); assert sr == SR
    pad = np.concatenate([y, np.zeros(max(0, int(0.45 * SR) - len(y)))]); big = np.tile(pad, 4) if len(pad) < SR else pad
    l = pyln.Meter(SR, block_size=0.1).integrated_loudness(big); y = y * 10 ** ((KLUFS[name] - l) / 20)
    if name in KFADE:                                                         # long tails must not sit on the next words: full level, then down
        a, b, floor = KFADE[name]; t = np.arange(len(y)) / SR; y = y * (floor + (1 - floor) * np.clip((b - t) / (b - a), 0, 1) ** 2)
    pk = np.abs(y).max(); y = y * min(1.0, 10 ** (KPEAK.get(name, -3) / 20) / pk)   # and never above its peak cap (bass-heavy sounds measure quiet in LUFS)
    return y
K = {k: kit(k) for k in KLUFS if os.path.exists(os.path.join(KIT, k + '.wav'))}
CH = ['chime1', 'chime2', 'chime3']
MARK = cues.get('marks') or {}
BUS = 0.62                                            # SFX bus gain in the mix
sfx = np.zeros((N + SR * 6, 2)); big = np.zeros(N + SR * 6); nch = 0; used = {}
for c in cues['sfx']:
    ty = c['type']; i = int(round(c['t'] * SR))
    if ty.startswith('kit:') or ty in ('low', 'chime'):
        name = ty[4:] if ty.startswith('kit:') else 'low' if ty == 'low' else CH[nch % 3]; nch += ty == 'chime'
        y = K[name] / BUS * (0.5 + 0.5 * c['gain']); used[name] = KSRC[name]
        if not name.startswith(('chime', 'low')): big[i:i + len(y)] += y
    else:
        y, db, src = T[ty]; y = y * 10 ** (db / 20) * (0.35 + 0.65 * c['gain']); used[ty] = src
    sfx[i:i + len(y), 0] += y * np.sqrt(0.5); sfx[i:i + len(y), 1] += y * np.sqrt(0.5)     # centred
# the card's sound: the "role reveal" meme sound. Its hit (HIT_AT s into the file, after the quiet swell) sits on the first frame of the card.
hit = np.zeros((N, 2)); HIT_AT = 1.10
if 'card' in MARK:
    if MARK.get('cardSound') == 'reveal':
        y = K['reveal']; i = int(round((MARK['card'] - HIT_AT) * SR)); y = y[: N - i]; hit[i:i + len(y), 0] += y * np.sqrt(0.5); hit[i:i + len(y), 1] += y * np.sqrt(0.5); big[i:i + len(y)] += y; used['reveal'] = KSRC['reveal']
sfx = sfx[:N]; big = big[:N]

# ---- voice ----
vo_dry = os.path.join(OUT, 'vo_dry.wav'); vo_wet = os.path.join(OUT, 'vo_proc.wav')
if not os.path.exists(vo_dry) or MARK.get('clipOnly'):
    # no narrator take yet: the voice bus is the 2012 clip's own sound. His words play at full level up to the freeze
    # frame; the room's reaction then runs on under the freeze (L-cut), 9 dB down, and is gone 1.5 s later.
    c, sr = sf.read(os.path.join(OUT, 'clip_nvidia.wav')); assert sr == SR; c = c.mean(1)
    t = np.arange(len(c)) / SR; fz = MARK['clipFreeze']
    c *= np.where(t < fz, 1.0, 10 ** (-9 / 20) * np.clip(1 - (t - fz) / 1.5, 0, 1) ** 1.5)
    sf.write(vo_dry, np.pad(c, (0, max(0, N - len(c))))[:N], SR, subtype='PCM_24')
chain = 'highpass=f=95,highshelf=f=5000:g=2,alimiter=limit=0.9'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vo_dry, '-af', chain, '-ar', str(SR), '-ac', '1', vo_wet], check=True)
vo, _ = sf.read(vo_wet); vo = np.pad(vo, (0, max(0, N - len(vo))))[:N]
meter = pyln.Meter(SR)
sp = vo[: int(MARK.get('clipFreeze', DUR) * SR)] if MARK.get('clipOnly') else vo   # level the bus on the spoken part (draft: the clip's words only)
vo *= 10 ** ((-15.0 - pyln.Meter(SR, block_size=0.2).integrated_loudness(sp)) / 20)

# ---- music with ducking ----
mu, sr = sf.read(os.path.join(OUT, 'music_edit.wav')); assert sr == SR
mu = np.pad(mu, ((0, max(0, N - len(mu))), (0, 0)))[:N]
hop = 480; e = np.sqrt(np.convolve(vo ** 2, np.ones(2400) / 2400, 'same'))[::hop]; eb = np.sqrt(np.convolve(big ** 2, np.ones(2400) / 2400, 'same'))[::hop]
act = np.maximum((e > 10 ** (-38 / 20)).astype(float), 0.7 * (eb > 10 ** (-34 / 20)))           # the music also steps back under a meme sound
g = np.zeros_like(act); s = 0.0
for i, a in enumerate(act):                           # attack 40 ms, release 350 ms on the control signal
    k = 1 - np.exp(-hop / SR / (0.04 if a > s else 0.35)); s += (a - s) * k; g[i] = s
duck = np.interp(np.arange(N), np.arange(len(g)) * hop, g)
MUSIC_DB, DUCK_DB = -15.0, -7.0
mgain = 10 ** ((MUSIC_DB + DUCK_DB * duck) / 20)
if 'card' in MARK:   # the music leaves 0.25 s before the hit (near-silence) and returns on the next downbeat after its tail
    lead = 0.75 if MARK.get('cardSound') == 'reveal' else 0.25                       # the reveal's swell plays in the gap
    t = np.arange(N) / SR; out0, out1 = MARK['card'] - lead - 0.22, MARK['card'] - lead; in0, in1 = MARK['musicBack'] - 0.20, MARK['musicBack']
    gate = np.ones(N); gate = np.where(t >= out0, np.clip((out1 - t) / (out1 - out0), 0, 1) ** 2, gate); gate = np.where(t >= in0, np.clip((t - in0) / (in1 - in0), 0, 1) ** 2, gate)
    mgain = mgain * gate
music = mu * mgain[:, None]

def tp(x):
    with tempfile.TemporaryDirectory() as d:
        a = os.path.join(d, 'a.wav'); sf.write(a, x, SR, subtype='FLOAT')
        r = subprocess.run(['ffmpeg', '-hide_banner', '-i', a, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(r.split('True peak:')[-1].split('Peak:')[1].split('dBFS')[0])
def master(x, target=-14.0):
    x = x * 10 ** ((target - meter.integrated_loudness(x)) / 20)
    for lim in (0.84, 0.76, 0.68, 0.6, 0.52, 0.45):   # true-peak safe limiter at 4x oversampling; tighten until the peak is under -1 dBTP at the target loudness
        with tempfile.TemporaryDirectory() as d:
            a, b = os.path.join(d, 'a.wav'), os.path.join(d, 'b.wav'); sf.write(a, x, SR, subtype='FLOAT')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a, '-af', f'aresample=192000,alimiter=limit={lim}:attack=2:release=60:level=disabled,aresample=48000', b], check=True)
            y, _ = sf.read(b)
        y = y * 10 ** ((target - meter.integrated_loudness(y)) / 20)
        if tp(y) <= -1.05: break
    return y

full = master(np.stack([vo, vo], 1) * 1.0 + music + sfx * BUS + hit)
nov = master(mu * (10 ** (-13 / 20) * (mgain / 10 ** ((MUSIC_DB + DUCK_DB * duck) / 20)))[:, None] + sfx * BUS + hit, target=-16.0)
sf.write(os.path.join(OUT, 'mix.wav'), full, SR, subtype='PCM_24'); sf.write(os.path.join(OUT, 'mix_novoice.wav'), nov, SR, subtype='PCM_24')
sf.write(os.path.join(OUT, 'stem_sfx.wav'), sfx, SR, subtype='PCM_24'); sf.write(os.path.join(OUT, 'stem_music.wav'), music, SR, subtype='PCM_24')
if 'card' in MARK:
    a, b = int((MARK['card'] - 1.5) * SR), int((MARK['card'] + 4.2) * SR); ex = full[a:b]; sf.write(os.path.join(OUT, 'excerpt_freeze_strobe.wav'), ex, SR, subtype='PCM_24')
    h0, h1 = int(MARK['card'] * SR), int((MARK['card'] + 2.25) * SR); pre = full[int((MARK['card'] - 0.25) * SR):h0]
    EX = dict(excerpt=[round(MARK['card'] - 1.5, 3), round(MARK['card'] + 4.2, 3)], excerpt_lufs=round(meter.integrated_loudness(ex), 2), excerpt_true_peak_dbtp=tp(ex),
              effect_window_lufs=round(meter.integrated_loudness(full[h0:h1]), 2), effect_window_true_peak_dbtp=tp(full[h0:h1]), pre_roll_rms_db=round(float(20 * np.log10(np.sqrt((pre ** 2).mean()) + 1e-9)), 1),
              onset_s=round(MARK['card'], 4), music_out_s=round(MARK['card'] - 0.25, 3), music_back_s=round(MARK['musicBack'], 3))
else: EX = {}
rep = dict(signature=EX, mix_lufs=round(meter.integrated_loudness(full), 2), mix_true_peak_dbtp=tp(full), novoice_lufs=round(meter.integrated_loudness(nov), 2), novoice_true_peak_dbtp=tp(nov),
           voice_lufs=round(meter.integrated_loudness(vo), 2), music_bed_lufs=round(meter.integrated_loudness(music), 2), sfx_lufs=round(meter.integrated_loudness(sfx), 2),
           cues=len(cues['sfx']), sources=used)
json.dump(rep, open(os.path.join(OUT, 'mix_report.json'), 'w'), indent=1); print({k: v for k, v in rep.items() if k != 'sources'})
