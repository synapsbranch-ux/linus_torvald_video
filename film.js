// Linus Torvalds Reel, 1080x1920 @ 24 fps, kinetic-documentary style (kit: lib.js).
// Scene times come from timeline.json (word timings) and the music's beat grid. Each scene is a pure function of time.
// The effects are the helpers of lib.js. The narrator plays as recorded; the picture is cut to her words.
import {
  W, H, FPS, C, F, EM, clamp, lerp, prog, eo, eo5, back, fr, rng, txt, tw, decodeText, subs, label, handles, brackets, plus, dotGrid,
  flash, grain, bg, drawLine, drawDecode, faceBox, grade, invertBand, pixelate, glitch, blockReveal, lightGrid, highlight,
} from './lib.js';

const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const j = async u => (await fetch(u)).json();
const [TL, META, MEME] = await Promise.all([j('timeline.json'), j('assets/img/meta.json'), j('/out/meme.json')]);   // meme.json: tools/prep_memes.py
const BRAND = await j('brand.json').catch(() => ({}));                            // optional: { "handle": "@you", "avatar": "path/to/picture.jpg" } for the ending screen
const BEAT = TL.beat, DUR = TL.duration, beat = n => TL.phase + n * BEAT;
const SAFE = { top: 250, bottom: H - 420 };                                    // titles, faces, captions stay inside

const byLine = {}; TL.words.forEach(w => (byLine[w.line] ||= []).push(w));
const T = (l, i) => byLine[l][i].s, WD = (l, a = 0, b = 99) => byLine[l].slice(a, b).map(w => ({ w: w.w, s: w.s }));

const IMG = {};
const load = (k, src) => new Promise(res => { const im = new Image(); im.onload = () => { IMG[k] = im; res(); }; im.onerror = () => { console.log('missing', src); res(); }; im.src = src; });
await Promise.all([load('freeze_ol', 'assets/img/freeze_ol.png'), BRAND.avatar ? load('logo', BRAND.avatar) : null, load('p21', 'assets/img/src/linus21.jpg'), load('heli', 'assets/img/heli_ol.png'), load('profile', 'assets/img/profile_ol.png'),
  load('nv', 'assets/img/src/nvidia_logo.svg'), load('nv_w', 'assets/img/src/nvidia_logo_white.svg'), load('glasses', '/out/footage/meme_glasses/0001.png'),
  load('hl_eng', 'assets/headlines/engadget_2012.png'), load('hl_lf', 'assets/headlines/linuxfoundation_2017_headline.png'), load('hl_lf_m', 'assets/headlines/linuxfoundation_2017_masthead.png')]);
await Promise.all(["400 40px 'Heros'", "700 40px 'Heros'", "italic 400 40px 'Instrument Serif'", "700 40px 'Pixelify Sans'", "400 40px 'VT323'", "700 40px 'JetBrains Mono'", "400 40px 'JetBrains Mono'", "700 40px 'UnifrakturCook'"].map(f => document.fonts.load(f)));
// one-colour glyphs (simple-icons, CC0): the path of each 24 x 24 SVG
// ---- the display font of this version (?font=...). It is used everywhere an emphasis face is needed: emphasis words, the kinetic
// card, the quote card, the ending screen. The profile card and the Linux emblem after it keep their own type.
const FONTS = { abel: { font: "'Abel'", name: 'Abel' }, bebas: { font: "'Bebas Neue'", name: 'Bebas Neue', ls: 0.01 }, bitcount: { font: "'Bitcount Grid Double'", name: 'Bitcount Grid Double' },
  press: { font: "'Press Start 2P'", name: 'Press Start 2P', ls: -0.04 }, tiny5: { font: "'Tiny5 Duo'", name: 'Tiny5 Duo' } };
const FKEY = new URLSearchParams(location.search).get('font') || 'bebas', FV = FONTS[FKEY] || FONTS.bebas;
await document.fonts.load(`400 40px ${FV.font}`);
{ const c0 = document.createElement('canvas').getContext('2d'), m = f => { c0.font = `400 100px ${f}`; return c0.measureText('Emphasis word').width; };
  FV.k = m(F.sans) / m(FV.font);                                               // size factor that gives the face the width of the caption grotesque
  Object.assign(EM, { font: FV.font, style: 'normal', weight: 400, scale: clamp(FV.k * 1.06, 0.64, 1.3), ls: FV.ls ?? 0 }); }
const fitSize = (str, fo, maxW, size) => Math.min(size, size * maxW / tw(ctx, str, { ...fo, size }));
const ICON = {}; await Promise.all(['linux', 'git', 'android'].map(async k => { const s = await (await fetch(`assets/img/icons/${k}.svg`)).text(); ICON[k] = new Path2D(s.match(/ d="([^"]+)"/)[1]); }));
const icon = (k, cx, cy, size, color) => { ctx.save(); ctx.translate(cx - size / 2, cy - size / 2); ctx.scale(size / 24, size / 24); ctx.fillStyle = color; ctx.fill(ICON[k]); ctx.restore(); };

// footage frames (out/footage/<clip>/0001.jpg ..., 24 fps) are loaded on demand
const fcache = new Map(); let pending = [];
function clip(name, lt, n = 9999, ext = 'jpg') {
  const i = clamp(Math.floor(Math.max(0, lt) * FPS + 1e-3), 0, n - 1), key = name + ':' + i; let e = fcache.get(key);
  if (!e) {
    const im = new Image(); im.src = `/out/footage/${name}/${String(i + 1).padStart(4, '0')}.${ext}`;
    e = { im, ok: false }; e.p = im.decode().then(() => { e.ok = true; }, () => { e.ok = true; e.bad = true; });
    fcache.set(key, e); if (fcache.size > 140) fcache.delete(fcache.keys().next().value);
  }
  if (!e.ok) { pending.push(e.p); return null; }
  return e.bad ? null : e.im;
}

const SFX = []; const sfx = (t, type, gain = 1) => SFX.push({ t: +t.toFixed(3), type, gain });
const scenes = []; const S = (t0, name, type, draw, o = {}) => { const sc = { t0, name, type, draw, ...o }; scenes.push(sc); return sc; };
const shake = (lt, t0, frames, amp) => { if (lt < t0 || lt >= t0 + fr(frames)) return [0, 0]; const r = rng(Math.round(lt * FPS) + 17), a = amp * (1 - (lt - t0) / fr(frames)); return [(r() - 0.5) * 2 * a, (r() - 0.5) * 2 * a]; };

// ---- memes, one per section. A meme clip is keyed (tools/prep_memes.py) and shown as a sticker card:
// scale pop with overshoot in 4 frames, a slight tilt, its own sound from the clip. dt: seconds since its cue.
function meme(name, dt, o) {
  if (dt < 0) return; const m = MEME[name], im = clip('meme_' + name, dt, m.n, 'png'), h = o.h, w = h * m.w / m.h, pad = o.pad ?? 18, k = back(dt / fr(4)) * (1 + 0.03 * dt);
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate((o.rot || 0) * Math.PI / 180); ctx.scale(k, k);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20; ctx.fillStyle = o.border || '#F3F4EF'; ctx.beginPath(); ctx.roundRect(-w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad, 14); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = o.inner || '#0d0f11'; ctx.fillRect(-w / 2, -h / 2, w, h);
  if (im) { ctx.save(); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.clip(); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); }
  if (dt < fr(2)) { ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad); }
  ctx.restore();
}
// the real logo (assets/img/src/nvidia_logo.svg: eye mark + wordmark), width w, centred on x, top at y
const nvLogo = (im, x, y, w) => ctx.drawImage(im, x - w / 2, y, w, w * 30 / 164);

// =====================================================================================
// 1 · HOOK — his own voice, uncensored: "So Nvidia, fuck you."  (2012 Aalto University clip, live)
// =====================================================================================
const L1 = WD('L01'), tF = T('L01', 2), tY = T('L01', 3), tZ = fr(32);        // tZ: freeze frame, on beat 3 (1.335 s) within 1 frame
const PAN = { x: 0, y: 330, w: 1080, h: 1080 }, SRC = { x: 480, y: 0, w: 1080, h: 1080 }, ZC = { x: 528, y: 330 };   // zoom centre: his chin
const liveZoom = lt => lt < tF ? 1 + 0.03 * lt : lerp(1 + 0.03 * tF, 1.22, eo5(prog(lt, tF, tF + fr(3)))) + 0.03 * (lt - tF);
const HOOK = S(0, 'So Nvidia, fuck you. (live clip)', 'footage panel + boxed labels', (t, lt) => {
  const im = clip('nvidia', lt, 44); bg(ctx, '#050607');
  if (im) {                                                                    // parallax layer 1: blurred copy fills the 9:16 frame, moves slower
    const z = 2.0 + 0.012 * lt, dw = 1920 * z, dh = 1080 * z; ctx.save(); ctx.filter = 'blur(28px) brightness(0.4) saturate(0.6)';
    ctx.drawImage(im, W / 2 - dw * 0.525, H / 2 - dh * 0.5, dw, dh); ctx.restore();
  }
  const z = liveZoom(lt), [sx, sy] = shake(lt, tF, 5, 18);
  ctx.save(); ctx.beginPath(); ctx.rect(PAN.x, PAN.y, PAN.w, PAN.h); ctx.clip();                      // parallax layer 2: the footage panel
  ctx.save(); ctx.translate(PAN.x + ZC.x + sx, PAN.y + ZC.y + sy); ctx.scale(z, z); ctx.translate(-ZC.x, -ZC.y);
  ctx.filter = 'contrast(1.2) saturate(0.8) brightness(1.03)'; if (im) ctx.drawImage(im, SRC.x, SRC.y, SRC.w, SRC.h, 0, 0, PAN.w, PAN.h); ctx.restore();
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(160,178,184,.45)'; ctx.fillRect(PAN.x, PAN.y, PAN.w, PAN.h); ctx.globalCompositeOperation = 'source-over';   // colour grade: cold tint
  const g = ctx.createRadialGradient(W / 2, PAN.y + 420, 300, W / 2, PAN.y + 540, 900); g.addColorStop(0, 'rgba(4,6,8,0)'); g.addColorStop(1, 'rgba(4,6,8,.8)'); ctx.fillStyle = g; ctx.fillRect(PAN.x, PAN.y, PAN.w, PAN.h);   // vignette
  ctx.restore();
  const cap = 'AALTO UNIVERSITY, FINLAND · 2012', nch = Math.min(cap.length, Math.floor(lt * FPS) * 3);   // type-on, 3 characters per frame
  if (nch > 0) { const s = cap.slice(0, nch), w = tw(ctx, s, { font: F.mono, weight: 700, size: 27, ls: 0.04 }); ctx.fillStyle = '#050506'; ctx.fillRect(W - 50 - w - 14, PAN.y + 44, w + 28, 44); txt(ctx, s, W - 50, PAN.y + 76, { font: F.mono, weight: 700, size: 27, ls: 0.04, align: 'right' }); }
  label(ctx, 'FUCK', 300, 1196, lt - tF, { size: 150 });                                             // boxed labels, on his words
  label(ctx, 'YOU.', 770, 1318, lt - tY, { size: 150 });
  subs(ctx, t, L1, { y: 1480, size: 74, gap: 34, emph: new Set([2, 3]) });                            // word-by-word caption
});
// no sound effects under his own words

// =====================================================================================
// 2 · FREEZE FRAME — the pose of film frame 32, cut out; the target's name behind him
// =====================================================================================
const GL = { x: 437, y: 250, w: 250, rot: 0 }, tGl = fr(14);                       // glasses: eye line of the cut-out (its own pixels), width, tilt; they start to fall 14 frames in
const L2 = WD('L02'), FZ = META.freeze, KS = 1.29, FX0 = 540 - 437 * KS, FY0 = H - FZ.h * KS;      // face centre of the cut-out -> x 540
S(tZ, 'Freeze frame + the Nvidia logo behind him + glasses', 'freeze frame: cut-out, stroke outline, logo behind subject, meme', (t, lt) => {
  const f = Math.floor(lt * FPS + 1e-3), [sx, sy] = shake(lt, 0, 6, 22);
  bg(ctx, '#0a0607');
  let g = ctx.createRadialGradient(W / 2, 520, 60, W / 2, 520, 1250); g.addColorStop(0, 'rgba(187,9,23,.95)'); g.addColorStop(0.55, 'rgba(120,10,18,.7)'); g.addColorStop(1, 'rgba(20,4,6,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  dotGrid(ctx, 40, SAFE.top + 130, W - 80, 1250, 46, { alpha: 0.22, size: 4, seed: 9 });
  ctx.save(); ctx.translate(sx, sy);
  // title behind the subject, pushing in slower than him (parallax); vertical stretch-in from its top edge, 5 frames
  const ky = lerp(0.15, 1, eo(prog(lt, fr(1), fr(6)))), zt = 1 + 0.012 * lt;
  ctx.save(); ctx.translate(W / 2, 300); ctx.scale(zt, zt * ky); ctx.translate(-W / 2, -300);
  nvLogo(IMG.nv, W / 2, 300, 1010);
  ctx.restore();
  // subject: scale snap 1.1 -> 1 in 4 frames, then push-in 2.5 % per second; echo copies collapse into him over 9 frames
  const zs = lerp(1.1, 1, eo5(prog(lt, 0, fr(4)))) * (1 + 0.025 * lt), e = 1 - eo(prog(lt, 0, fr(9)));
  ctx.save(); ctx.translate(540, 1100); ctx.scale(zs, zs); ctx.translate(-540, -1100);
  for (let k = 3; k >= 1; k--) if (e > 0.01) { ctx.globalAlpha = 0.5 / k; ctx.drawImage(IMG.freeze_ol, FX0 + k * 86 * e, FY0, FZ.w * KS, FZ.h * KS); }
  ctx.globalAlpha = 1; ctx.filter = 'contrast(1.22)'; ctx.drawImage(IMG.freeze_ol, FX0, FY0, FZ.w * KS, FZ.h * KS); ctx.filter = 'none';
  { const dg = lt - tGl, gw = GL.w * KS, gh = gw * MEME.glasses.h / MEME.glasses.w, land = eo(prog(dg, 0, fr(9))), yy = lerp(-560, 0, land) + (dg >= fr(9) && dg < fr(12) ? -10 * Math.sin((dg - fr(9)) / fr(3) * Math.PI) : 0);   // meme: the pixel glasses come down onto his face
    if (dg >= 0) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(FX0 + GL.x * KS, FY0 + GL.y * KS + yy); ctx.rotate(GL.rot * Math.PI / 180); ctx.drawImage(IMG.glasses, -gw / 2, -gh / 2, gw, gh); ctx.restore(); } }
  // HUD on the gesture: bounding box with handles, a line to a boxed label
  const hb = { x: FX0 + 300 * KS, y: FY0 + 405 * KS, w: 190 * KS, h: 215 * KS };
  handles(ctx, hb.x, hb.y, hb.w, hb.h, prog(lt, fr(5), fr(10)), { hs: 16, lw: 3, fill: C.red });
  drawLine(ctx, [[hb.x + hb.w, hb.y + 40], [820, hb.y + 40]], prog(lt, fr(8), fr(13)), { color: C.white, lw: 3 });
  ctx.restore();
  label(ctx, 'ON CAMERA', 858, FY0 + 405 * KS + 40 + 62, lt - fr(12), { size: 58 });
  g = ctx.createLinearGradient(0, 1240, 0, H); g.addColorStop(0, 'rgba(6,4,5,0)'); g.addColorStop(0.35, 'rgba(6,4,5,.82)'); g.addColorStop(1, 'rgba(6,4,5,.96)'); ctx.fillStyle = g; ctx.fillRect(-40, 1240, W + 80, H - 1240);
  plus(ctx, 60, SAFE.bottom - 20, 10); plus(ctx, W - 60, SAFE.bottom - 20, 10); plus(ctx, W - 60, SAFE.top + 40, 10);
  ctx.restore();
  subs(ctx, t, L2, { y: 1446, size: 68, gap: 26, emph: new Set([6]) });                               // narrator
  if (f === 0 || f === 2) { ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }   // strobe: negative / positive / negative
});
sfx(tZ, 'kit:shocked', 1); sfx(tZ + tGl + fr(9), 'kit:chime1', 1);

// ---- shared by the shots after the opening ----
const M = TL.marks, sn = t => Math.round(t * FPS) / FPS, fN = lt => Math.floor(lt * FPS + 1e-3);
const push = (lt, rate, cx = W / 2, cy = 900) => { const z = 1 + rate * lt; ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-cx, -cy); };
let NOCAP = false;                                                              // true while a shot is replayed inside the recap grid
// word-by-word caption of words a..b of a line, wrapped to the safe width, sitting just above the bottom of the safe zone
function cap(t, l, a, b, o = {}) {
  if (NOCAP) return; const ws = WD(l, a, b), size = o.size || 62, gap = o.gap ?? 20, max = o.max || 940;
  const wd = i => tw(ctx, ws[i].w, o.emph?.has(i) ? { font: EM.font, style: EM.style, weight: EM.weight, size: size * EM.scale, ls: EM.ls } : { size, ls: -0.045 });
  const lines = []; let n = 0, x = 0; ws.forEach((w, i) => { const ww = wd(i); if (n && x + gap + ww > max) { lines.push(n); n = 0; x = 0; } x += (n ? gap : 0) + ww; n++; }); lines.push(n);
  subs(ctx, t, ws, { y: o.y ?? (lines.length > 1 ? 1414 : 1452), size, gap, lines, lineH: size * 1.3, emph: o.emph, color: o.color, glow: o.glow });
}
const mono = (s, x, y, o = {}) => txt(ctx, s, x, y, { font: F.mono, weight: 700, size: 28, ls: 0.04, ...o });
// mono caption on a black bar, type-on n characters per frame
function typeBar(s, x, y, lt, o = {}) {
  const n = Math.min(s.length, Math.floor(lt * FPS) * (o.cps || 3)); if (n <= 0) return; const size = o.size || 27, str = s.slice(0, n), w = tw(ctx, str, { font: F.mono, weight: 700, size, ls: 0.04 });
  const x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x; ctx.fillStyle = o.bar || '#050506'; ctx.fillRect(x0 - 14, y - size * 1.2, w + 28, size * 1.65);
  txt(ctx, str, x0, y, { font: F.mono, weight: 700, size, ls: 0.04, color: o.color });
}
const diffFlash = () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); };
// a word that stretches in vertically from its top edge (3 frames)
function kword(s, x, y, dt, o = {}) {
  if (dt < 0) return; const size = o.size || 160, k = lerp(0.18, 1, eo(dt / fr(o.frames || 3))), top = y - size * 0.74;
  ctx.save(); ctx.translate(0, top); ctx.scale(1, k); txt(ctx, s, x, size * 0.74, { weight: 700, ls: -0.05, ...o, size }); ctx.restore();
}
const tL3 = sn(T('L03', 0)), t3b = sn(T('L03', 6)), tCard = sn(M.card), tEmb = sn(M.emblem), tL4 = sn(M.musicBack),
  t5a = sn(T('L04', 6)), t5b = sn(T('L05', 0)), tL6 = sn(T('L06', 0)), t6b = sn(T('L06', 8)), tL7 = sn(T('L07', 0)), t7b = sn(T('L07', 3)),
  tL8 = sn(T('L08', 0)), t8b = sn(T('L08', 7)), tL9 = sn(T('L09', 0)), t9b = sn(T('L09', 7)), tL10 = sn(T('L10', 0)), t10b = sn(T('L10', 4)),
  tL11 = sn(T('L11', 0)), t11b = sn(T('L11', 8)), t11c = sn(T('L11', 10)), tL12 = sn(T('L12', 0)), t12b = sn(T('L12', 5)), tEC = sn(M.endClip), tClose = sn(M.closer);

// =====================================================================================
// 3 · THE STAKES — "The man who created the system / its own AI servers run on."
// =====================================================================================
S(tL3, 'The man who created the system', 'kinetic typography card', (t, lt) => {
  bg(ctx, C.bg2); dotGrid(ctx, 60, 300, W - 120, 1180, 60, { alpha: 0.12, size: 3, seed: 4 });
  ctx.save(); push(lt, 0.04, W / 2, 860);
  const d = i => t - T('L03', i);
  kword('THE', 70, 700, d(0), { size: 190 }); kword('MAN', 70 + tw(ctx, 'THE ', { size: 190, weight: 700, ls: -0.05 }), 700, d(1), { size: 190 });
  kword('WHO', 76, 830, d(2), { size: 96, color: '#9a9c97' });
  { const fo = { font: FV.font, weight: 400, ls: FV.ls ?? 0 }, word = FKEY === 'bebas' ? 'CREATED' : 'created'; kword(word, 66, 1090, d(3), { ...fo, size: fitSize(word, fo, 900, 300), color: C.red, glow: 30, glowColor: 'rgba(200,10,25,.6)', frames: 4 }); }
  kword('THE', 70, 1290, d(4), { size: 150 }); kword('SYSTEM', 70 + tw(ctx, 'THE ', { size: 150, weight: 700, ls: -0.05 }), 1290, d(5), { size: 150 });
  if (d(3) >= 0) drawLine(ctx, [[70, 1340], [960, 1340]], prog(d(3), 0, fr(8)), { color: C.white, lw: 4 });
  ctx.restore(); plus(ctx, 60, SAFE.top + 40, 10); plus(ctx, W - 60, SAFE.bottom - 20, 10);
});
sfx(T('L03', 3), 'thud', 0.9);

S(t3b, 'its own AI servers run on.', 'diagram: server racks, block reveal', (t, lt) => {
  bg(ctx, '#07090a'); const f = fN(lt), RX = [96, 396, 696], RW = 288, UH = 70, RY = 440, NU = 9; let lit = 0;
  ctx.save(); push(lt, 0.04, W / 2, 800);
  for (let r = 0; r < 3; r++) {
    ctx.strokeStyle = 'rgba(243,244,239,.5)'; ctx.lineWidth = 2; ctx.strokeRect(RX[r] - 12, RY - 12, RW + 24, NU * (UH + 10) + 14);
    for (let u = 0; u < NU; u++) {
      const i = u * 3 + r, on = f >= 3 + i * 0.75, x = RX[r], y = RY + u * (UH + 10); if (on) lit++;
      ctx.fillStyle = on ? '#101714' : '#0b0d0d'; ctx.fillRect(x, y, RW, UH); ctx.strokeStyle = on ? '#76B900' : 'rgba(243,244,239,.22)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, RW, UH);
      if (on) { icon('linux', x + 40, y + UH / 2, 40, C.white); mono('LINUX', x + 76, y + UH / 2 + 10, { size: 26 }); ctx.fillStyle = '#76B900'; for (let k = 0; k < 3; k++) ctx.fillRect(x + RW - 28 - k * 20, y + UH / 2 - 5, 10, 10); }
    }
  }
  blockReveal(ctx, 60, RY - 30, W - 120, NU * (UH + 10) + 50, prog(lt, 0, fr(7)), { color: '#07090a', block: 40, seed: 5 });
  ctx.restore();
  if (lt >= fr(1)) { nvLogo(IMG.nv_w, 400, 292, 520); } label(ctx, 'DGX', 846, 344, lt - fr(3), { size: 84 });
  { const dA = t - M.alert; if (dA >= 0) {                                       // meme: the alert mark, as if Nvidia had just noticed
      const k = back(dA / fr(4)), [ax, ay] = shake(t, M.alert, 6, 16); ctx.save(); ctx.translate(W / 2 + ax, 830 + ay); ctx.scale(k, k);
      ctx.lineJoin = 'round'; ctx.font = `700 760px ${F.sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 34; ctx.strokeText('!', 0, 0); ctx.fillStyle = '#E8121D'; ctx.fillText('!', 0, 0); ctx.restore();
      if (fN(dA) === 0) diffFlash(); } }
  typeBar('DGX OS: "a customized installation', 96, 1232, lt - fr(6), { size: 30, cps: 4 }); typeBar('of Ubuntu Linux"', 96, 1282, lt - fr(15), { size: 30, cps: 4 });
  cap(t, 'L03', 6, 12, { emph: new Set([1]) });
});
sfx(t3b, 'glitch', 0.7); sfx(t3b + fr(6), 'typing', 0.5); sfx(M.alert, 'kit:alert', 1);

// =====================================================================================
// PROFILE CARD (once). Voice silent; the music drops out before it and returns after the emblem.
// Its sound is the "role reveal" meme sound (tools/mix.py puts the hit of that sound on the first frame of the card).
//  1, 3  subject inverted (strobe)   1-15 title stretch-in on twos   5-24 paragraph type-on in word chunks   28-29 shake
// =====================================================================================
const BORN = new Date(Date.UTC(1969, 11, 28)), POST = new Date(Date.UTC(1991, 7, 25));
const AGE = POST.getUTCFullYear() - BORN.getUTCFullYear() - (POST.getUTCMonth() < BORN.getUTCMonth() || (POST.getUTCMonth() === BORN.getUTCMonth() && POST.getUTCDate() < BORN.getUTCDate()) ? 1 : 0);   // 21
const PROFILE = ['Linus Benedict Torvalds (born 28 December', '1969 in Helsinki) is a Finnish-American', 'software engineer. In 1991, as a student', 'at the University of Helsinki, he began', 'the Linux kernel. He still leads its', 'development today.'];
const PWORDS = PROFILE.map(l => l.split(' ')), PTOTAL = PWORDS.reduce((a, l) => a + l.length, 0);
const STRETCH = [0.20, 0.49, 0.49, 0.78, 0.78, 0.88, 0.88, 0.92, 0.92, 0.95, 0.95, 0.97, 0.97, 0.99, 1];
const TYPEON = { 5: .04, 6: .05, 7: .15, 8: .21, 9: .25, 10: .30, 11: .34, 12: .38, 13: .44, 14: .57, 15: .62, 16: .66, 17: .70, 18: .74, 19: .78, 20: .84, 21: .93, 22: .95, 23: .98 };
const PF = META.profile, TFO = { font: F.black, weight: 700, ls: -0.012 };
// The card is a role-reveal screen in the look of the game whose reveal sound plays here: black ground, a red
// glow band that opens from the centre, pixel type that comes up out of the dark, the subject in the middle (his cut-out,
// not the game's character), and his name under him. The role first reads "Impostor", then a glitch corrects it to "Creator",
// the word the narrator has just used. Drawn here with our own type (VT323); nothing is taken from the game's art.
const REV = { swap: fr(17), name: fr(24) }, PXF = { font: F.pixmono, weight: 400, ls: 0 }, RRED = '#FF1F1F';
const revC = new OffscreenCanvas(W, 900);
S(tCard, 'Role reveal card: Linus Torvalds', 'profile card (role-reveal look)', (t, lt) => {
  const f = fN(lt); bg(ctx, '#000');
  ctx.save(); push(lt, 0.02, W / 2, 900);
  const kb = eo(prog(lt, 0, fr(7))), by = 965, bw = lerp(60, 1500, kb), bh = lerp(260, 300, kb);            // glow band: opens from the centre in 7 frames
  ctx.save(); ctx.translate(W / 2, by); ctx.scale(bw / 300, bh / 300); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 150); g.addColorStop(0, `rgba(200,8,12,${0.85 * kb + 0.1})`); g.addColorStop(0.55, 'rgba(150,4,8,.38)'); g.addColorStop(1, 'rgba(120,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(-150, -150, 300, 300); ctx.restore();
  const ka = lerp(0.12, 1, prog(lt, 0, fr(9)));                                                               // the type comes up out of the dark
  txt(ctx, 'Your role is', W / 2, 425, { ...PXF, size: 96, align: 'center', color: RRED, alpha: ka });
  const d = lt - REV.swap;
  if (d < 0) txt(ctx, 'Impostor', W / 2, 645, { ...PXF, size: 300, align: 'center', color: RRED, alpha: ka, glow: 26, glowColor: 'rgba(255,20,20,.55)' });
  else drawDecode(ctx, 'Creator', W / 2, 645, prog(d, 0, fr(8)), { ...PXF, size: 300, align: 'center', color: RRED, glow: 26, glowColor: 'rgba(255,20,20,.55)', seed: 6 });
  { const k = 0.62, w = PF.w * k, h = PF.h * k, c = revC.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, 900);   // subject: his cut-out, its lower edge fading into the dark
    c.filter = `brightness(${lerp(0, 1, prog(lt, fr(2), fr(11)))})`; c.drawImage(IMG.profile, W / 2 - 540 * k, 0, w, h); c.filter = 'none';
    c.globalCompositeOperation = 'destination-out'; const m = c.createLinearGradient(0, h * 0.62, 0, h); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = m; c.fillRect(0, h * 0.62, W, h);
    ctx.drawImage(revC, 0, 715); }
  const nm = 'Linus Torvalds', n = Math.min(nm.length, Math.max(0, Math.floor((lt - REV.name) * FPS) * 2));    // his name under him: type-on, 2 characters per frame
  if (n > 0) txt(ctx, nm.slice(0, n), W / 2 - tw(ctx, nm, { ...PXF, size: 160 }) / 2, 1452, { ...PXF, size: 160, color: C.white, glow: 14, glowColor: 'rgba(255,255,255,.35)' });
  ctx.restore();
  if (d >= 0 && d < fr(5)) glitch(ctx, f + 11, 1.4);
});
sfx(tCard + REV.swap, 'glitch', 1); sfx(tCard + REV.name, 'typing', 0.7);
// the card's sound is placed by tools/mix.py from MARKS.card

S(tEmb, 'Tux', 'emblem + glow', (t, lt) => {
  bg(ctx); const f = fN(lt);
  if (f < 3) { icon('linux', 880 - f * 150, 1250 - f * 70, 2900 - f * 160, C.white); return; }                 // 3 frames in extreme close-up, drifting left
  const s = 430 * (1 - 0.05 * prog(lt, fr(3), 1.4));
  ctx.save(); ctx.shadowColor = 'rgba(240,200,60,.95)'; ctx.shadowBlur = f === 3 ? 160 : 80; icon('linux', W / 2, 800, s, C.white); ctx.restore(); icon('linux', W / 2, 800, s, C.white);
  drawDecode(ctx, 'LINUX', W / 2, 1220, prog(lt, fr(6), fr(16)), { size: 170, weight: 700, ls: -0.04, align: 'center', seed: 3 });
  if (f >= 16) mono('KERNEL · SINCE 1991', W / 2, 1300, { align: 'center', color: '#9a9c97' });
});
sfx(tEmb + fr(3), 'pop', 0.9);

// =====================================================================================
// 4 · 1991 — "August 1991. A twenty-one-year-old in Helsinki / posts a note:"
// =====================================================================================
const duoC = new OffscreenCanvas(W, H);
// duotone: the image's grey values mapped between a dark and a light ink
function duotone(im, x, y, w, h, dark, light, filter = 'grayscale(1) contrast(1.35) brightness(1.08)') {
  const c = duoC.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (im) { c.filter = filter; c.drawImage(im, x, y, w, h); c.filter = 'none'; }
  c.globalCompositeOperation = 'multiply'; c.fillStyle = light; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'lighten'; c.fillStyle = dark; c.fillRect(0, 0, W, H);
  ctx.drawImage(duoC, 0, 0);
}
// halftone: ink dots on paper, dot size from the picture's grey value (45-degree screen). Rendered once per crop and kept.
const htCache = new Map();
function halftone(key, im, sx, sy, sw, sh, dw, dh, o = {}) {
  let c = htCache.get(key); if (c) return c;
  const cell = o.cell || 10, nx = Math.ceil(dw / cell) + 1, ny = Math.ceil(dh / cell) + 1, sm = new OffscreenCanvas(nx, ny), sc = sm.getContext('2d', { willReadFrequently: true });
  sc.filter = o.filter || 'grayscale(1)'; sc.imageSmoothingQuality = 'high'; sc.drawImage(im, sx, sy, sw, sh, 0, 0, nx, ny);
  const d = sc.getImageData(0, 0, nx, ny).data; c = new OffscreenCanvas(dw, dh); const g = c.getContext('2d');
  const sorted = []; for (let i = 0; i < nx * ny; i++) sorted.push(d[i * 4]); sorted.sort((a, b) => a - b);   // levels: the 3rd..97th percentile fill the whole range
  const lo = sorted[Math.floor(sorted.length * 0.03)], hi = Math.max(lo + 1, sorted[Math.floor(sorted.length * 0.97)]), gam = o.gamma || 0.8;
  g.fillStyle = o.paper || '#F1E6C8'; g.fillRect(0, 0, dw, dh); g.fillStyle = o.ink || '#2a0508';
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = Math.pow(clamp((d[(j * nx + i) * 4] - lo) / (hi - lo)), gam), r = cell * 0.74 * Math.sqrt(o.light ? v : 1 - v); if (r < 0.6) continue;   // light: bright dots on a dark ground
    g.beginPath(); g.arc(i * cell + (j % 2 ? cell / 2 : 0), j * cell, r, 0, Math.PI * 2); g.fill();
  }
  htCache.set(key, c); return c;
}
// a photo of him as a student (assets/img/src/linus21.jpg, 356 x 280): wide, then a jump cut to the face
const P21 = { wide: { sx: 47, sy: 4, sw: 309, sh: 237, y: 470, h: 830 }, close: { sx: 131.6, sy: 0, sw: 193, sh: 154, y: 470, h: 860 } };
S(tL4, 'August 1991. A twenty-one-year-old in Helsinki', 'halftone photo + face box', (t, lt) => {
  const jc = t >= T('L04', 2), q = jc ? P21.close : P21.wide, dt = jc ? t - T('L04', 2) : lt, z = 1 + 0.03 * dt;   // jump cut on "A"
  bg(ctx, '#0d0908'); const im = halftone(jc ? 'p21c' : 'p21w', IMG.p21, q.sx, q.sy, q.sw, q.sh, W, q.h, { cell: jc ? 11 : 9, light: true, paper: '#1a0607', ink: '#F1E6C8', gamma: 0.75 });
  ctx.save(); ctx.beginPath(); ctx.rect(0, q.y, W, q.h); ctx.clip(); ctx.translate(W / 2, q.y + q.h * 0.45); ctx.scale(z, z); ctx.translate(-W / 2, -(q.y + q.h * 0.45)); ctx.drawImage(im, 0, q.y); ctx.restore();
  ctx.fillStyle = C.cream; ctx.fillRect(0, q.y - 6, W, 6); ctx.fillRect(0, q.y + q.h, W, 6);
  kword('1991', W / 2 + 110, 440, t - T('L04', 1), { size: 250, align: 'center', color: C.cream, frames: 4 });
  label(ctx, 'AUGUST', 196, 292, t - T('L04', 0), { size: 66 });
  if (jc) { const bx = { x: 270, y: 590, w: 540, h: 672 }; faceBox(ctx, bx.x, bx.y, bx.w, bx.h, prog(dt, 0, fr(5)), { lw: 6 }); label(ctx, 'AGE ' + AGE, bx.x + bx.w - 120, bx.y + bx.h - 10, t - T('L04', 3), { size: 92, bg: C.redBox, color: C.white }); }
  typeBar('HELSINKI, FINLAND', 60, q.y + q.h - 30, t - T('L04', 5), { size: 30, cps: 3 });
  cap(t, 'L04', 0, 6, { y: 1440 });
  if (fN(lt) < 2) diffFlash();
});
sfx(tL4, 'low', 0.9); sfx(T('L04', 2), 'shutter', 0.9); sfx(T('L04', 3), 'lock', 0.8); sfx(T('L04', 5), 'key', 0.6);

// the post of 25 Aug 1991, comp.os.minix (text verbatim; line breaks are ours)
const POSTTXT = ['From: torvalds@klaava.Helsinki.FI', '      (Linus Benedict Torvalds)', 'Newsgroups: comp.os.minix', 'Subject: What would you like to see', '         most in minix?', 'Date: 25 Aug 91 20:57:08 GMT', '',
  'Hello everybody out there using', 'minix -', '', "I'm doing a (free) operating system", "(just a hobby, won't be big and", 'professional like gnu) for 386(486)', 'AT clones.'];
const PHOS = '#BFF5CB';
function termFrame(title) {
  bg(ctx, '#030604'); ctx.fillStyle = '#07110b'; ctx.fillRect(40, 290, W - 80, 1190); ctx.strokeStyle = 'rgba(191,245,203,.55)'; ctx.lineWidth = 3; ctx.strokeRect(40, 290, W - 80, 1190);
  ctx.fillStyle = 'rgba(191,245,203,.14)'; ctx.fillRect(40, 290, W - 80, 62); [0, 1, 2].forEach(i => { ctx.fillStyle = PHOS; ctx.fillRect(64 + i * 30, 312, 16, 16); });
  mono(title, W - 64, 332, { align: 'right', size: 24, color: PHOS });
}
const scan = () => { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 290; y < 1480; y += 6) ctx.fillRect(40, y, W - 80, 2); ctx.restore(); };
S(t5a, 'posts a note: (terminal, wide)', 'terminal: type-on (wide)', (t, lt) => {
  termFrame('comp.os.minix'); const f = fN(lt), shown = Math.min(POSTTXT.length, 1 + Math.floor(f / 1.5));
  ctx.save(); push(lt, 0.05, W / 2, 800);
  for (let i = 0; i < shown; i++) txt(ctx, POSTTXT[i], 80, 450 + i * 68, { font: F.mono, weight: i < 6 ? 400 : 700, size: 42, ls: 0, color: i < 6 ? 'rgba(191,245,203,.72)' : PHOS, glow: 8, glowColor: 'rgba(120,255,160,.5)' });
  if (shown < POSTTXT.length && f % 2 === 0) { ctx.fillStyle = PHOS; ctx.fillRect(80, 450 + shown * 68 - 38, 24, 44); }
  ctx.restore(); scan(); cap(t, 'L04', 6, 9, { color: PHOS });
});
sfx(t5a, 'swipe', 0.7); sfx(t5a + fr(1), 'typing', 0.8);

// close-up of the sentence (jump cut in): it finishes typing on his words, the highlighter follows them
const CLOSE = ["I'm doing a (free)", 'operating system', '(just a hobby,', "won't be big and", 'professional like gnu)', 'for 386(486) AT clones.'];
const L5 = WD('L05');
S(t5b, "just a hobby, won't be big and professional.", 'terminal: type-on + highlighter sweep', (t, lt) => {
  termFrame('25 Aug 1991 · 20:57 GMT'); const size = 66, cw = tw(ctx, 'M', { font: F.mono, weight: 700, size, ls: 0 }), x0 = 84, y0 = 600, lh = 112;
  ctx.save(); push(lt, 0.035, W / 2, 900);
  const ty = (i, a, b) => i < 2 ? 99 : Math.floor(prog(t, a, b) * CLOSE[i].length + 1e-6);                     // characters typed
  const typed = [99, 99, ty(2, L5[0].s - fr(1), L5[2].s + fr(4)), ty(3, L5[3].s - fr(1), L5[6].s), ty(4, L5[7].s - fr(1), L5[7].s + fr(9)), ty(5, L5[7].s + fr(10), L5[7].s + fr(16))];
  const HL = [[2, 1, 13, L5[0].s, L5[2].s + fr(5)], [3, 0, 16, L5[3].s, L5[6].s + fr(2)], [4, 0, 12, L5[7].s, L5[7].s + fr(9)]];   // line, from char, chars, sweep in..out
  HL.forEach(([i, a, n, s, e]) => highlight(ctx, x0 + a * cw - 8, y0 + i * lh - size * 0.86, n * cw + 16, size * 1.16, prog(t, s, e), C.orange));
  CLOSE.forEach((ln, i) => {
    const n = Math.min(ln.length, typed[i]); if (n <= 0) return; const h = HL.find(q => q[0] === i);
    for (let c = 0; c < n; c++) { const hot = h && c >= h[1] && c < h[1] + h[2] && (c - h[1] + 0.5) / h[2] <= prog(t, h[3], h[4]);
      txt(ctx, ln[c], x0 + c * cw, y0 + i * lh, { font: F.mono, weight: 700, size, ls: 0, color: hot ? '#07110b' : i < 2 ? 'rgba(191,245,203,.6)' : PHOS, glow: hot ? 0 : 8, glowColor: 'rgba(120,255,160,.5)' }); }
    if (n < ln.length && typed[i] > 0) { ctx.fillStyle = PHOS; ctx.fillRect(x0 + n * cw + 4, y0 + i * lh - size * 0.8, 26, size); }
  });
  ctx.restore(); scan();
  meme('hack', t - M.hack, { x: W / 2, y: 1290, h: 116, rot: -4, pad: 26, inner: '#06080a' });           // meme: HACKERMAN
  if (fN(lt) === 0) diffFlash();
});
sfx(M.hack, 'kit:clip_hack', 1); sfx(t5b, 'zoom', 0.6); sfx(L5[0].s, 'marker', 0.9); sfx(L5[3].s, 'marker', 0.9); sfx(L5[7].s, 'marker', 0.9); sfx(L5[0].s, 'typing', 0.6); sfx(L5[3].s, 'typing', 0.6);

// =====================================================================================
// 6 · 500 / 500 — "That hobby now runs all five hundred of / the world's fastest supercomputers."
// =====================================================================================
const SQ = { cols: 25, rows: 20, pitch: 36, x0: (W - 25 * 36) / 2 + 3, y0: 545 }, NSQ = SQ.cols * SQ.rows;    // 500 squares: one per machine on the list
const SQORD = (() => { const r = rng(21), a = [...Array(NSQ).keys()].map(i => [i + (r() - 0.5) * 60, i]); a.sort((p, q) => p[0] - q[0]); const o = new Array(NSQ); a.forEach((p, k) => { o[p[1]] = k; }); return o; })();
const SQUARES = S(tL6, 'That hobby now runs all five hundred', 'data grid: 500 squares filling', (t, lt) => {
  bg(ctx, '#08090B'); const tFull = T('L06', 6) + fr(4) - tL6, n = Math.round(NSQ * prog(lt, fr(3), tFull)), full = n === NSQ, dtF = lt - tFull;
  const [sx, sy] = full ? shake(lt, tFull, 5, 16) : [0, 0], z = 1 + 0.03 * lt + (full ? 0.07 * eo5(dtF / fr(3)) : 0);   // snap zoom when the last square lands
  ctx.save(); ctx.translate(W / 2 + sx, 900 + sy); ctx.scale(z, z); ctx.translate(-W / 2, -900);
  for (let i = 0; i < NSQ; i++) {
    const x = SQ.x0 + (i % SQ.cols) * SQ.pitch, y = SQ.y0 + Math.floor(i / SQ.cols) * SQ.pitch, k = SQORD[i];
    if (k < n) { ctx.fillStyle = n - k <= 14 && !full ? C.white : C.gold; ctx.fillRect(x, y, SQ.pitch - 6, SQ.pitch - 6); } else { ctx.strokeStyle = 'rgba(243,244,239,.28)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 1, y + 1, SQ.pitch - 8, SQ.pitch - 8); }
  }
  txt(ctx, String(n), 62, 500, { size: 230, weight: 700, ls: -0.05, color: full ? C.gold : C.white }); const wN = tw(ctx, String(n), { size: 230, weight: 700, ls: -0.05 });
  txt(ctx, '/ ' + NSQ, 62 + wN + 26, 500, { size: 96, weight: 700, ls: -0.04, color: '#8d8f8a' });
  mono('TOP500 LIST · RUNNING LINUX', W - 62, 320, { align: 'right', size: 24, color: '#b9bbb5' });
  ctx.restore();
  if (full) label(ctx, 'ALL OF THEM', W / 2, 940, dtF - fr(1), { size: 130 });
  cap(t, 'L06', 0, 8, { emph: new Set([5, 6]) });
  if (full && fN(dtF) < 2 && !NOCAP) invertBand(ctx, 0, H);
});
sfx(tL6, 'whoosh', 0.5); sfx(tL6 + fr(3), 'pour', 1); sfx(T('L06', 6) + fr(4), 'low', 1);

// screen capture card: a real capture (assets/headlines), never retyped
function captureCard(im, mast, lt, o) {
  const w = o.w || 1000, s = w / im.width, h = im.height * s, mh = mast ? mast.height * s : 0, x = (W - w) / 2, y = o.y - (h + mh) / 2;
  const k = lerp(1.14, 1, eo5(prog(lt, 0, fr(4)))) * (1 + 0.03 * lt);
  ctx.save(); ctx.translate(W / 2, o.y); ctx.rotate((o.rot || 0) * Math.PI / 180 * (1 - 0.3 * prog(lt, 0, 1.5))); ctx.scale(k, k); ctx.translate(-W / 2, -o.y);
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24; ctx.fillStyle = '#fff'; ctx.fillRect(x - 18, y - 18, w + 36, h + mh + 36); ctx.shadowColor = 'transparent';
  if (mast) ctx.drawImage(mast, x, y, w, mh); ctx.drawImage(im, x, y + mh, w, h);
  ctx.globalCompositeOperation = 'multiply';                                    // highlighter sweep over the title lines
  (o.hl || []).forEach(([hx, hy, hw, hh, a, b]) => highlight(ctx, x + hx * s, y + mh + hy * s, hw * s, hh * s, prog(lt, a, b), o.hlColor || '#FFC83D'));
  ctx.globalCompositeOperation = 'source-over'; brackets(ctx, x - 40, y - 40, w + 80, h + mh + 80, { len: 34, lw: 3, color: o.ink || C.white });
  ctx.restore(); return { x, y, w, h: h + mh };
}
S(t6b, "the world's fastest supercomputers. (headline)", 'screen capture card + highlighter sweep', (t, lt) => {
  lightGrid(ctx, { step: 135, oy: -lt * 30 });
  ctx.save(); ctx.globalAlpha = 0.1; const z = 2.5 + 0.05 * lt; ctx.drawImage(IMG.hl_lf, -160 - lt * 40, 1010, IMG.hl_lf.width * z * 0.64, IMG.hl_lf.height * z * 0.64); ctx.drawImage(IMG.hl_lf, -1500 + lt * 40, 150, IMG.hl_lf.width * z * 0.64, IMG.hl_lf.height * z * 0.64); ctx.restore();   // parallax: the same capture, enlarged, drifting behind
  const dW = T('L06', 9) - t6b;
  captureCard(IMG.hl_lf, IMG.hl_lf_m, lt, { y: 800, rot: -2.5, ink: C.ink, hl: [[24, 98, 1466, 92, dW, dW + fr(8)], [24, 196, 670, 92, dW + fr(7), dW + fr(13)]] });
  label(ctx, '20 NOV 2017', 800, 1120, lt - fr(6), { size: 64, bg: C.ink, color: C.white });
  cap(t, 'L06', 8, 12, { color: C.ink, glow: 0, emph: new Set([2]) });
  if (fN(lt) === 0) flash(ctx, 0.8);
}, { light: true });
sfx(t6b, 'shutter', 1); sfx(T('L06', 9), 'marker', 1); sfx(t6b + fr(6), 'pop', 0.6);

// =====================================================================================
// 7 · "Your Android phone. / A helicopter on Mars."
// =====================================================================================
S(tL7, 'Your Android phone.', 'object: phone + glyph', (t, lt) => {
  bg(ctx, '#050d0a'); dotGrid(ctx, 50, 300, W - 100, 1150, 50, { alpha: 0.14, size: 3, seed: 8, color: '#3DDC84' });
  const e = eo(prog(lt, 0, fr(5))), pw = 520, ph = 980, cx = W / 2, cy = 830 + (1 - e) * 500;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate((1 - e) * 0.2 - 0.045 + 0.01 * lt); ctx.scale(1 + 0.04 * lt, 1 + 0.04 * lt);
  ctx.fillStyle = '#0b1512'; ctx.strokeStyle = C.white; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 56); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(0, -ph / 2 + 44, 9, 0, Math.PI * 2); ctx.fill();
  const dA = t - T('L07', 1), ka = dA < 0 ? 0 : back(dA / fr(5));
  if (ka > 0) { ctx.save(); ctx.shadowColor = 'rgba(61,220,132,.8)'; ctx.shadowBlur = 50; icon('android', 0, -150, 300 * ka, '#3DDC84'); ctx.restore(); }
  const cmd = '$ uname -s', n = Math.min(cmd.length, Math.max(0, fN(lt) - 6) * 2);
  txt(ctx, cmd.slice(0, n), -200, 150, { font: F.mono, weight: 700, size: 46, ls: 0, color: '#9fb3a8' });
  if (fN(lt) >= 13) txt(ctx, 'Linux', -200, 262, { font: F.mono, weight: 700, size: 104, ls: -0.02, color: C.white, glow: 18 });
  ctx.restore();
  label(ctx, 'ANDROID', 250, 372, t - T('L07', 1), { size: 80 });
  cap(t, 'L07', 0, 3, { emph: new Set([1]) });
});
sfx(tL7, 'whoosh', 0.6); sfx(T('L07', 1), 'pop', 1); sfx(tL7 + fr(6), 'key', 0.6);

const FLIGHT = new Date(Date.UTC(2021, 3, 19));                                  // Ingenuity's first flight
// Ingenuity: cut-out of NASA's Mastcam-Z photo PIA24547 (NASA/JPL-Caltech/ASU/MSSS, public domain), b/w with stroke outline
const MARS = S(t7b, 'A helicopter on Mars.', 'cut-out over the planet, title behind subject', (t, lt) => {
  bg(ctx, '#050304'); const r0 = rng(31); ctx.fillStyle = C.white; for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.25 + 0.6 * r0(); ctx.fillRect(r0() * W, r0() * 1300, 3, 3); } ctx.globalAlpha = 1;
  const py = 2440 - 60 * eo(prog(lt, 0, 0.5)) - 14 * lt, R = 1330;               // the planet rises, slower than the subject (parallax)
  ctx.save(); ctx.shadowColor = 'rgba(225,80,40,.7)'; ctx.shadowBlur = 90; let g = ctx.createRadialGradient(W / 2 - 300, py - R + 120, 80, W / 2, py, R); g.addColorStop(0, '#E2643A'); g.addColorStop(0.5, '#B23A1E'); g.addColorStop(1, '#4a120a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W / 2, py, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, py, R, 0, Math.PI * 2); ctx.clip(); const r1 = rng(77); for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(60,14,8,${0.1 + 0.2 * r1()})`; ctx.beginPath(); ctx.ellipse(r1() * W, py - R + r1() * 700, 30 + r1() * 150, 10 + r1() * 44, r1() * 0.6, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
  ctx.save(); const ky = lerp(0.15, 1, eo(prog(lt, fr(1), fr(5)))), zt = 1 + 0.015 * lt; ctx.translate(W / 2, 330); ctx.scale(zt, zt * ky); ctx.translate(-W / 2, -330);
  txt(ctx, 'MARS', W / 2, 330, { size: 350, weight: 700, ls: -0.05, align: 'center', base: 'top', color: '#E2643A' }); ctx.restore();
  const zs = lerp(1.15, 1, eo5(prog(lt, 0, fr(4)))) * (1 + 0.04 * lt); { const hh = 640 * zs, hw = hh * META.heli.w / META.heli.h; ctx.save(); ctx.filter = 'contrast(1.15)'; ctx.drawImage(IMG.heli, W / 2 - hw / 2, 870 - hh / 2 + Math.sin(lt * 5) * 8, hw, hh); ctx.restore(); }
  const hb = { x: 200, y: 540, w: 680, h: 670 }; handles(ctx, hb.x, hb.y, hb.w, hb.h, prog(lt, fr(3), fr(8)), { hs: 16, lw: 3, fill: C.red });
  label(ctx, 'RUNS LINUX', 760, 1210, t - T('L07', 4), { size: 84 });
  typeBar('INGENUITY · FIRST FLIGHT ' + FLIGHT.getUTCDate() + ' APR ' + FLIGHT.getUTCFullYear(), 60, 1300, lt - fr(6), { size: 27, cps: 4 });
  if (!NOCAP) { const dA = t - M.always;                                         // meme: "Wait, it's all Linux?" / "Always has been", in our own type
    label(ctx, 'WAIT, IT\u2019S ALL LINUX?', W / 2, 560, dA, { size: 78 }); label(ctx, 'ALWAYS HAS BEEN', W / 2, 700, dA - 0.55, { size: 104, bg: C.redBox, color: C.white }); }
  cap(t, 'L07', 3, 7, { emph: new Set([3]) });
  if (fN(lt) === 0 && !NOCAP) diffFlash();
});
sfx(t7b, 'glitch', 0.6); sfx(T('L07', 4), 'pop', 0.8); sfx(M.always, 'kit:chime2', 1); sfx(M.always + 0.55, 'kit:jingle', 1);

// =====================================================================================
// 8 · THE PRICE — "His price for all of it? Zero. / He gave it away under the GPL license."
// =====================================================================================
S(tL8, 'His price for all of it? Zero.', 'key figure: $0', (t, lt) => {
  bg(ctx, '#090806'); const dZ = t - T('L08', 6), z = 1 + 0.035 * lt;
  const g = ctx.createRadialGradient(W / 2, 860, 60, W / 2, 860, 900); g.addColorStop(0, `rgba(226,185,59,${dZ >= 0 ? 0.3 : 0.08})`); g.addColorStop(1, 'rgba(226,185,59,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const [sx, sy] = shake(t, T('L08', 6), 6, 24);
  ctx.save(); ctx.translate(W / 2 + sx, 860 + sy); ctx.scale(z, z); ctx.translate(-W / 2, -860);
  mono('LICENCE FEE · PER COPY', W / 2, 470, { align: 'center', size: 30, color: '#b9b29a' });
  if (dZ < 0) {                                                                 // text scramble on twos: a price that never settles
    const r = rng(Math.floor(fN(lt) / 2) + 5), d = () => Math.floor(r() * 10), s = `$${1 + d() % 9},${d()}${d()}${d()},${d()}${d()}${d()}`;
    txt(ctx, s, W / 2, 900, { font: F.pixel, weight: 700, size: 150, ls: 0.02, align: 'center', color: '#8f8b7c' });
  } else {
    const k = lerp(1.5, 1, eo5(dZ / fr(4))); ctx.save(); ctx.translate(W / 2, 860); ctx.scale(k, k); ctx.translate(-W / 2, -860);
    txt(ctx, '$0', W / 2, 1060, { size: 640, weight: 700, ls: -0.06, align: 'center', color: C.gold, glow: 60, glowColor: 'rgba(226,185,59,.6)' }); ctx.restore();
    drawLine(ctx, [[150, 1130], [930, 1130]], prog(dZ, fr(3), fr(9)), { color: C.white, lw: 5 });
  }
  ctx.restore(); plus(ctx, 60, SAFE.top + 40, 10); plus(ctx, W - 60, SAFE.top + 40, 10);
  cap(t, 'L08', 0, 7, { emph: new Set([6]) });
  meme('free', t - M.free, { x: 742, y: 1105, h: 400, rot: 5, inner: '#15171a' });                       // meme: "It's free real estate"
  if (dZ >= 0 && fN(dZ) < 2) diffFlash();
});
sfx(tL8, 'scramble', 0.8); sfx(T('L08', 6), 'low', 1); sfx(M.free, 'kit:clip_free', 1);

// the licence text is quoted verbatim from the GNU GPL version 2 (line breaks are ours)
const GPL = ['The licenses for most software are', 'designed to take away your freedom to', 'share and change it.  By contrast, the', 'GNU General Public License is intended', 'to guarantee your freedom to share and', 'change free software--to make sure the', 'software is free for all its users.'];
S(t8b, 'He gave it away under the GPL license.', 'document card + highlighter sweep', (t, lt) => {
  bg(ctx, '#0a0b0d'); dotGrid(ctx, 40, 280, W - 80, 1200, 46, { alpha: 0.12, size: 3, seed: 12 });
  const k = lerp(1.12, 1, eo5(prog(lt, 0, fr(4)))) * (1 + 0.03 * lt), cx = W / 2, cy = 800, pw = 940, ph = 980;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.035 + 0.006 * lt); ctx.scale(k, k); ctx.translate(-pw / 2, -ph / 2);
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 26; ctx.fillStyle = C.paper; ctx.fillRect(0, 0, pw, ph); ctx.shadowColor = 'transparent';
  txt(ctx, 'GNU GENERAL PUBLIC LICENSE', pw / 2, 120, { font: F.mono, weight: 700, size: 44, ls: 0, align: 'center', color: C.ink });
  txt(ctx, 'Version 2, June 1991', pw / 2, 180, { font: F.mono, size: 34, ls: 0, align: 'center', color: C.ink });
  txt(ctx, 'Preamble', pw / 2, 290, { font: F.mono, size: 34, ls: 0, align: 'center', color: C.ink });
  const size = 35, cw = tw(ctx, 'M', { font: F.mono, size, ls: 0 }), x0 = 62, y0 = 400, lh = 72, a = T('L08', 9) - t8b, dur = fr(9);
  [[4, 3, 35], [5, 0, 20]].forEach(([i, c, n], q) => highlight(ctx, x0 + c * cw - 6, y0 + i * lh - size * 0.9, n * cw + 12, size * 1.25, prog(lt, a + q * dur * 0.8, a + q * dur * 0.8 + dur), '#FFC83D'));
  GPL.forEach((ln, i) => txt(ctx, ln, x0, y0 + i * lh, { font: F.mono, size, ls: 0, color: C.ink }));
  ctx.restore();
  label(ctx, 'GPL', 800, 1260, t - T('L08', 13), { size: 150, bg: C.redBox, color: C.white });
  cap(t, 'L08', 7, 15, { size: 52, max: 1010, y: 1466, emph: new Set([6]) });
});
sfx(t8b, 'swipe', 0.9); sfx(T('L08', 9), 'marker', 1); sfx(T('L08', 13), 'pop', 1);

// =====================================================================================
// 9 · GIT — "2005. The kernel loses its version-control tool. / He builds a new one in ten days."
// =====================================================================================
S(tL9, '2005. The kernel loses its version-control tool.', 'key figure + glitch', (t, lt) => {
  bg(ctx, '#07090c'); const dL = t - T('L09', 3), gone = dL >= fr(7), dB = t - M.boom, [bx, by] = shake(t, M.boom, 12, 34);
  ctx.save(); ctx.translate(bx, by); push(lt, 0.04, W / 2, 800);
  kword('2005', W / 2, 720, lt, { size: 400, align: 'center', color: C.white, frames: 4 });
  mono('LINUX KERNEL · SOURCE CONTROL', W / 2, 860, { align: 'center', size: 28, color: '#9aa0a8' });
  if (!gone) { const dy = dL >= 0 ? dL * dL * 900 : 0; ctx.save(); ctx.globalAlpha = dL >= 0 ? 1 - prog(dL, 0, fr(7)) * 0.7 : 1; ctx.translate(W / 2, 1040 + dy); ctx.rotate(dL >= 0 ? dL * 0.5 : 0);
    label(ctx, 'BITKEEPER', 0, 0, lt - fr(4), { size: 120 }); ctx.restore(); }
  else { label(ctx, 'TOOL LOST', W / 2, 1040, dL - fr(7), { size: 120, bg: C.redBox, color: C.white }); }
  ctx.restore();
  typeBar('APRIL 2005 · FREE LICENCE WITHDRAWN', W / 2, 1230, dL - fr(4), { size: 27, cps: 4, align: 'center' });
  cap(t, 'L09', 0, 7, { emph: new Set([3]) });
  if (dL >= 0 && dL < fr(6)) glitch(ctx, fN(lt) + 3, 1.2);
  if (dL >= fr(1) && dL < fr(4)) pixelate(ctx, 22, 0, 900, W, 300);
  if (dB >= 0 && dB < fr(14)) { const k = dB / fr(14), R = 160 + 1100 * eo(k); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k;   // meme sound: the explosion. A burst from the label, 14 frames
    const g = ctx.createRadialGradient(W / 2, 1040, R * 0.15, W / 2, 1040, R); g.addColorStop(0, '#FFF3C4'); g.addColorStop(0.35, '#FF9D2E'); g.addColorStop(0.75, 'rgba(226,60,20,.7)'); g.addColorStop(1, 'rgba(226,60,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    if (fN(dB) === 0 || fN(dB) === 2) diffFlash(); }
});
sfx(tL9, 'thud', 0.9); sfx(T('L09', 3), 'glitch', 1); sfx(M.boom, 'kit:explosion', 1);

const GIT0 = new Date(Date.UTC(2005, 3, 3)), GITSELF = new Date(Date.UTC(2005, 3, 7)), DAYS = 10;   // development starts; Git hosts itself; "about ten days" (his own words)
const SELFDAY = Math.round((GITSELF - GIT0) / 864e5) + 1;                        // day 5
const GY = d => 1290 - (d - 1) * (850 / (DAYS - 1)), GX = 430;
const GRAPH = S(t9b, 'He builds a new one in ten days.', 'commit graph: line draw-on + node pop', (t, lt) => {
  bg(ctx, '#06090b'); const tEnd = T('L09', 14) + fr(3) - t9b, k = prog(lt, fr(2), tEnd), day = clamp(1 + Math.floor(k * (DAYS - 1) + 1e-6), 1, DAYS), done = k >= 1;
  ctx.save(); push(lt, 0.03, W / 2, 860);
  ctx.strokeStyle = 'rgba(243,244,239,.08)'; ctx.lineWidth = 1; for (let d = 1; d <= DAYS; d++) { ctx.beginPath(); ctx.moveTo(250, GY(d)); ctx.lineTo(1020, GY(d)); ctx.stroke(); mono(String(d).padStart(2, '0'), 270, GY(d) + 9, { size: 24, color: d <= day ? C.white : '#5c6266' }); }
  const yk = lerp(GY(1), GY(DAYS), k);
  const seg = (pts, a, b, col) => drawLine(ctx, pts, prog(k, a, b), { color: col, lw: 7 });
  seg([[GX, GY(1)], [GX, GY(DAYS)]], 0, 1, '#4492A8');
  seg([[GX, GY(2)], [GX + 230, GY(3)], [GX + 230, GY(4)], [GX, GY(5)]], 1 / 9, 4 / 9, C.gold);
  seg([[GX, GY(5)], [GX + 230, GY(6)], [GX + 230, GY(8)], [GX, GY(9)]], 4 / 9, 8 / 9, C.redMap);
  seg([[GX + 230, GY(6)], [GX + 460, GY(7)], [GX + 230, GY(8)]], 5 / 9, 7 / 9, C.orange);
  const node = (x, d, col) => { const dk = k * (DAYS - 1) - (d - 1); if (dk < 0) return; const s = 20 * back(clamp(dk * 3)); ctx.fillStyle = '#06090b'; ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(x, GY(d), s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  for (let d = 1; d <= DAYS; d++) node(GX, d, '#4492A8'); [3, 4].forEach(d => node(GX + 230, d, C.gold)); [6, 8].forEach(d => node(GX + 230, d, C.redMap)); node(GX + 460, 7, C.orange);
  ctx.restore();
  txt(ctx, 'DAY', 64, 400, { size: 80, weight: 700, ls: -0.04, color: '#9aa0a8' }); txt(ctx, String(day), 64, 590, { size: 230, weight: 700, ls: -0.05, color: done ? C.gold : C.white });
  typeBar(`${GIT0.getUTCDate()} APR 2005 · FIRST CODE`, 520, GY(1) + 70, lt - fr(3), { size: 24, cps: 4 });
  if (day >= SELFDAY) label(ctx, 'GIT HOSTS ITSELF', 770, GY(SELFDAY) - 62, lt - (fr(2) + (tEnd - fr(2)) * (SELFDAY - 1) / (DAYS - 1)), { size: 50 });
  if (done) label(ctx, DAYS + ' DAYS', 800, 372, lt - tEnd, { size: 110, bg: C.gold });
  if (!NOCAP) { typeBar('SPEEDRUN \u00B7 ANY%', 64, 668, lt - fr(5), { size: 26, cps: 3 }); meme('cat', t - M.cat, { x: 800, y: 1010, h: 600, rot: 4, inner: '#E9EAE4' }); }   // meme: the black cat claps
  cap(t, 'L09', 7, 15, { emph: new Set([6, 7]) });
  if (fN(lt) === 0 && !NOCAP) diffFlash();
});
sfx(t9b, 'whoosh', 0.6); sfx(t9b + fr(2), 'draw', 1); sfx(T('L09', 14) + fr(3), 'lock', 1); sfx(M.cat, 'kit:clip_cat', 1);

S(tL10, 'He called it Git.', 'emblem + glow', (t, lt) => {
  bg(ctx, '#0b0806'); const dG = t - T('L10', 3), GC = '#F05032';
  if (dG < 0) { icon('git', 260 + lt * 260, 1010 - lt * 120, 2700 + lt * 500, GC); cap(t, 'L10', 0, 4, { y: 1452 }); return; }   // extreme close-up, drifting, until he says the name
  const s = 470 * (1 - 0.05 * prog(dG, 0, 1.2)) * lerp(1.5, 1, eo5(dG / fr(3)));
  ctx.save(); ctx.shadowColor = 'rgba(240,80,50,.95)'; ctx.shadowBlur = fN(dG) === 0 ? 170 : 80; icon('git', W / 2, 800, s, GC); ctx.restore(); icon('git', W / 2, 800, s, GC);
  txt(ctx, 'git', W / 2, 1250, { size: 230, weight: 700, ls: -0.05, align: 'center' });
  cap(t, 'L10', 0, 4, { emph: new Set([3]) });
});
sfx(tL10, 'zoom', 0.7); sfx(T('L10', 3), 'low', 1);

const GITSHARE = 93.9, DOTS = Math.round(GITSHARE);                             // Stack Overflow Developer Survey 2022: 93.9 % use Git -> 94 dots of 100
const DOTGRID = S(t10b, 'Nearly ninety-four in a hundred developers use it.', 'data grid: 100 dots', (t, lt) => {
  bg(ctx, '#0b0806'); const tEnd = T('L10', 8) + fr(2) - t10b, n = Math.round(DOTS * prog(lt, fr(2), tEnd)), pitch = 74, x0 = (W - 9 * pitch) / 2, y0 = 570;
  ctx.save(); push(lt, 0.03, W / 2, 900);
  for (let i = 0; i < 100; i++) { const x = x0 + (i % 10) * pitch, y = y0 + Math.floor(i / 10) * pitch, on = i < n, hot = on && n - i <= 4 && n < DOTS;
    ctx.beginPath(); ctx.arc(x, y, on ? 27 : 23, 0, Math.PI * 2); if (on) { ctx.fillStyle = hot ? C.white : '#F05032'; ctx.fill(); } else { ctx.strokeStyle = 'rgba(243,244,239,.35)'; ctx.lineWidth = 3; ctx.stroke(); } }
  const val = (n * GITSHARE / DOTS).toFixed(1), wv = tw(ctx, val, { size: 220, weight: 700, ls: -0.05 });
  txt(ctx, val, 62, 500, { size: 220, weight: 700, ls: -0.05, color: n === DOTS ? '#F05032' : C.white }); txt(ctx, '%', 62 + wv + 14, 500, { size: 110, weight: 700, color: '#9a9c97' });
  mono('STACK OVERFLOW SURVEY 2022', W - 62, 320, { align: 'right', size: 24, color: '#b9bbb5' });
  ctx.restore();
  if (n === DOTS) label(ctx, 'USE GIT', 790, 470, lt - tEnd, { size: 84 });
  cap(t, 'L10', 4, 12, { emph: new Set([1]) });
});
sfx(t10b, 'swipe', 0.7); sfx(t10b + fr(2), 'pour', 0.9); sfx(T('L10', 8) + fr(2), 'lock', 1);

// =====================================================================================
// 11 · THE MAN — "Where does the man behind all this work? / At home. / Often in his bathrobe."
// =====================================================================================
const RECAP = [[SQUARES, tL6 + 9], [MARS, t7b + 0.9], [GRAPH, t9b + 9], [DOTGRID, t10b + 9]];   // each shot replayed at its end state, small
S(tL11, 'Where does the man behind all this work?', 'split-screen grid of the earlier shots', (t, lt) => {
  bg(ctx, '#050506'); const s = 0.4, pw = W * s, ph = 1250 * s, gx = 20, x0 = (W - 2 * pw - gx) / 2, y0 = 290, step = (t11b - tL11 - 0.25) / 4;
  RECAP.forEach(([sc, ts], i) => {
    const dt = lt - i * step; if (dt < 0) return; const k = back(dt / fr(5)), cx = x0 + (i % 2) * (pw + gx) + pw / 2, cy = y0 + Math.floor(i / 2) * (ph + gx) + ph / 2, z = k * (1 + 0.04 * dt);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(z, z); ctx.beginPath(); ctx.rect(-pw / 2, -ph / 2, pw, ph); ctx.clip();
    ctx.translate(-pw / 2, -ph / 2 - 250 * s); ctx.scale(s, s); NOCAP = true; ctx.save(); sc.draw(Math.min(ts, sc.t1 - 0.01), Math.min(ts, sc.t1 - 0.01) - sc.t0, sc); ctx.restore(); NOCAP = false; ctx.restore();
    ctx.save(); ctx.translate(cx, cy); ctx.scale(z, z); ctx.strokeStyle = C.white; ctx.lineWidth = 4; ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
    if (dt < fr(2)) { ctx.fillStyle = C.white; ctx.fillRect(-pw / 2, -ph / 2, pw, ph); } ctx.restore();
  });
  cap(t, 'L11', 0, 8, { emph: new Set([3]) });
});
[0, 1, 2, 3].forEach(i => sfx(tL11 + i * (t11b - tL11 - 0.25) / 4, 'shutter', 0.9));

S(t11b, 'At home.', 'live footage, full frame + boxed label', (t, lt) => {
  const im = clip('home', 0.9 + lt, 84); bg(ctx, '#060708'); const z = 1.25 * (1 + 0.05 * lt), fx = 670, fy = 115, cx = 600, cy = 720;   // his face (670, 115) of the phone clip -> (600, 560)
  if (im) { const seam = cy - fy * z; ctx.save(); ctx.translate(0, 2 * seam); ctx.scale(1, -1); ctx.filter = 'blur(14px) brightness(0.6) contrast(1.15) saturate(0.75)'; ctx.drawImage(im, cx - fx * z, cy - fy * z, 1080 * z, 1920 * z); ctx.restore();   // above the clip's top edge: its own mirror image, blurred
    ctx.save(); ctx.filter = 'contrast(1.12) saturate(0.8) brightness(1.15)'; ctx.drawImage(im, cx - fx * z, cy - fy * z, 1080 * z, 1920 * z); ctx.restore(); }
  grade(ctx, { tintA: 0.22, vig: 0.5 });
  { const g0 = ctx.createLinearGradient(0, 0, 0, 560); g0.addColorStop(0, 'rgba(6,7,8,.96)'); g0.addColorStop(1, 'rgba(6,7,8,0)'); ctx.fillStyle = g0; ctx.fillRect(0, 0, W, 560); }
  brackets(ctx, 40, 380, W - 80, 1010, { len: 40, lw: 3 });
  typeBar('HOME OFFICE · TREADMILL DESK', 56, 300, lt - fr(1), { size: 26, cps: 4 });
  const g = ctx.createLinearGradient(0, 1260, 0, H); g.addColorStop(0, 'rgba(6,4,5,0)'); g.addColorStop(0.4, 'rgba(6,4,5,.8)'); g.addColorStop(1, 'rgba(6,4,5,.96)'); ctx.fillStyle = g; ctx.fillRect(0, 1260, W, H - 1260);
  label(ctx, 'AT HOME', 330, 1150, t - T('L11', 8), { size: 140 });
  cap(t, 'L11', 8, 10);
  if (fN(lt) === 0) flash(ctx, 0.7);
});
sfx(t11b, 'low', 0.9);

// his own words (TED, February 2016), quoted exactly
const QUOTE = ['\u201CI work alone', 'in my house,', 'often in my', 'bathrobe.\u201D'];
S(t11c, 'Often in his bathrobe. (his own words)', 'quote card (light) + line draw-on', (t, lt) => {
  lightGrid(ctx, { step: 135, ox: lt * 24 }); const x0 = 76, y0 = 640, lh = 172, a = T('L11', 10) - t11c;
  ctx.save(); push(lt, 0.04, W / 2, 860);
  const f0 = { font: FV.font, weight: 400, ls: FV.ls ?? 0 }, fo = { ...f0, size: fitSize(QUOTE[0], f0, 930, 150 * Math.min(1.15, FV.k * 1.3)), color: C.ink };
  [[2, a + fr(1)], [3, T('L11', 13) - t11c]].forEach(([i, s]) => drawLine(ctx, [[x0, y0 + i * lh + 30], [x0 + tw(ctx, QUOTE[i], fo), y0 + i * lh + 30]], prog(lt, s, s + fr(6)), { color: C.redBox, lw: 9 }));   // red underline draws on under his words
  QUOTE.forEach((ln, i) => { if (lt >= fr(i)) txt(ctx, ln, x0, y0 + i * lh, { ...fo, alpha: i < 2 ? 0.55 : 1 }); });
  mono('LINUS TORVALDS · TED · 2016', x0 + 6, y0 + 4 * lh - 40, { size: 28, color: C.ink });
  ctx.restore(); plus(ctx, 60, SAFE.top + 40, 10, C.ink); plus(ctx, W - 60, SAFE.top + 40, 10, C.ink);
  { const dG = t - M.grinch; if (dG >= 0) { ctx.fillStyle = 'rgba(221,222,217,.86)'; ctx.fillRect(0, 0, W, H); } meme('grinch', dG, { x: W / 2, y: 860, h: 760, rot: 3, border: C.ink, inner: '#EDEEE8' }); }      // meme: the Grinch, "I wore a tie", over the dimmed quote
  cap(t, 'L11', 10, 14, { color: C.ink, glow: 0, emph: new Set([3]) });
      // meme: the Grinch, "I wore a tie"
}, { light: true });
sfx(t11c, 'swipe', 0.8); sfx(T('L11', 10) + fr(1), 'draw', 1); sfx(T('L11', 13), 'draw', 1); sfx(M.grinch, 'kit:clip_grinch', 1);

// =====================================================================================
// 12 · THE LOOP — "So when one chip maker / kept its drivers closed to Linux...", his answer again (the opening clip, live), then the ending screen
// =====================================================================================
S(tL12, 'So when one chip maker (headline, 2012)', 'screen capture card + highlighter sweep', (t, lt) => {
  bg(ctx, '#0a0607'); const g = ctx.createRadialGradient(W / 2, 800, 60, W / 2, 800, 1100); g.addColorStop(0, 'rgba(187,9,23,.5)'); g.addColorStop(1, 'rgba(20,4,6,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  dotGrid(ctx, 40, 280, W - 80, 1200, 46, { alpha: 0.16, size: 4, seed: 9 });
  const a = T('L12', 2) - tL12;
  nvLogo(IMG.nv, W / 2 - lt * 14, 330, 1010);
  captureCard(IMG.hl_eng, null, lt, { y: 900, rot: 3, hl: [[40, 236, 1460, 98, a, a + fr(7)], [40, 340, 1210, 98, a + fr(6), a + fr(12)]] });
  label(ctx, '18 JUN 2012', 280, 1180, lt - fr(5), { size: 64 });
  cap(t, 'L12', 0, 5, { emph: new Set([2]) });
  const f = fN(lt); if (f === 0 || f === 2) diffFlash();
});
sfx(tL12, 'shutter', 1); sfx(T('L12', 2), 'marker', 1);

S(t12b, 'kept its drivers closed to Linux...', 'first frame of the opening, pixelate resolving', (t, lt) => {
  ctx.save(); HOOK.draw(0, 0, HOOK); ctx.restore();                              // the exact first frame of the Reel
  const k = prog(lt, 0, tEC - t12b - fr(2)), block = Math.round(lerp(64, 1, eo(k)));
  pixelate(ctx, block, PAN.x, PAN.y, PAN.w, PAN.h);
  label(ctx, 'CLOSED', W / 2, 1210, t - T('L12', 8), { size: 150, bg: C.redBox, color: C.white });
  cap(t, 'L12', 5, 11, { emph: new Set([3]) });
});
sfx(t12b, 'glitch', 0.8); sfx(T('L12', 8), 'thud', 0.9);

// his answer, once more: the opening clip plays again with its own sound, so the Reel can loop
S(tEC, 'So Nvidia, fuck you. (the clip again)', 'footage panel + boxed labels', (t, lt) => { ctx.save(); HOOK.draw(lt, lt, HOOK); ctx.restore(); if (fN(lt) === 0) flash(ctx, 0.7); });

// ENDING SCREEN, a cover-style card: light ground, corner brackets, big title with a hand-drawn underline, subtitle,
// key figure, framed picture, grid floor. An avatar and a handle appear top left when brand.json names them.
// Then the Reel loops to the clip.
const INK = '#2E3230', PAPER = '#DDDED9';
const wavy = (x0, x1, y, k) => { ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); const xe = lerp(x0, x1, eo(k));
  for (let x = x0; x <= xe; x += 4) { const yy = y + Math.sin((x - x0) / (x1 - x0) * Math.PI * 3.2) * 9; x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke(); ctx.restore(); };
S(tClose, 'Ending screen (series cover layout)', 'ending screen', (t, lt) => {
  bg(ctx, PAPER); const f = fN(lt), HZ = 1500, sdur = DUR - tClose;
  ctx.save(); ctx.strokeStyle = 'rgba(46,50,48,.26)'; ctx.lineWidth = 2; ctx.beginPath();                       // grid floor: lines run to a vanishing point, rows drift toward the viewer
  for (let i = -26; i <= 26; i++) { ctx.moveTo(W / 2, HZ); ctx.lineTo(W / 2 + i * 150, H + 200); }
  for (let j = 0; j < 14; j++) { const u = ((j + lt * 0.9) % 14) / 14, y = HZ + 6 + (H - HZ + 40) * u * u; ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); ctx.restore();
  brackets(ctx, 40, 60, W - 80, H - 120, { len: 34, lw: 3, color: 'rgba(46,50,48,.45)' });
  ctx.save(); push(lt, 0.012, W / 2, 800);
  const kL = back(lt / fr(4));                                                   // logo: scale pop, 4 frames
  if (IMG.logo) { ctx.save(); ctx.translate(112, 140); ctx.scale(kL, kL); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 31, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(IMG.logo, -31, -31, 62, 62); ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  const h = BRAND.handle || '', nh = Math.min(h.length, Math.max(0, f - 1) * 3); if (nh > 0) txt(ctx, h.slice(0, nh), IMG.logo ? 162 : 82, 151, { font: F.mono, weight: 400, size: 31, ls: 0.06, color: INK });
  const tf = { font: FV.font, weight: 400, ls: FV.ls ?? 0 }, ts = fitSize('LINUS TORVALDS', tf, 920, 150);
  kword('LINUS TORVALDS', 80, 345, lt - fr(2), { ...tf, size: ts, color: INK, frames: 4 });
  wavy(80, 80 + tw(ctx, 'LINUS', { ...tf, size: ts }), 382, prog(lt, fr(6), fr(13)));
  if (f >= 6) txt(ctx, 'A student\u2019s hobby,', 80, 525, { size: 64, weight: 700, ls: -0.03, color: INK });
  if (f >= 8) txt(ctx, 'running the world.', 80, 597, { size: 64, weight: 700, ls: -0.03, color: INK });
  const d21 = lt - fr(10); if (d21 >= 0) { const k = lerp(1.25, 1, eo5(d21 / fr(4))), s21 = fitSize(String(AGE), tf, 470, 370); ctx.save(); ctx.translate(80, 975); ctx.scale(k, k); txt(ctx, String(AGE), 0, 0, { ...tf, size: s21, color: INK }); ctx.restore(); }
  if (f >= 12) txt(ctx, 'YEARS OLD', 82, 1054, { font: F.mono, weight: 400, size: 27, ls: 0.14, color: INK });
  if (f >= 13) txt(ctx, 'Linux \u00B7 Helsinki', 80, 1136, { size: 56, weight: 700, ls: -0.035, color: INK });
  if (f >= 14) txt(ctx, 'AUGUST 25, 1991 \u00B7 FIRST POST', 82, 1177, { font: F.mono, weight: 400, size: 24, ls: 0.08, color: '#5d615e' });
  const fx = 600, fy = 800, fw = 400, fh = 575, kf = prog(lt, fr(7), fr(13));     // framed picture: the photo of him at 21, halftone
  if (kf > 0) { const im = halftone('p21e', IMG.p21, 131, 0, 195, 280, fw, fh, { cell: 6, paper: PAPER, ink: INK, gamma: 0.7 });
    ctx.save(); ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, 18); ctx.clip(); ctx.drawImage(im, fx, fy); blockReveal(ctx, fx, fy, fw, fh, kf, { color: PAPER, block: 40, seed: 14, solid: true }); ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, 18); ctx.stroke(); }
  if (f >= 14) txt(ctx, 'LINUS TORVALDS \u00B7 AGE ' + AGE, 600, 1416, { font: F.mono, weight: 400, size: 23, ls: 0.1, color: '#5d615e' });
  ctx.restore();
  label(ctx, 'RESPECT +', 262, 1330, lt - fr(18), { size: 76, bg: INK, color: PAPER });                   // meme: "mission passed", in our own type
  const kp = prog(lt, 0, sdur - fr(2)), xe = lerp(80, 975, kp); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(80, 1822); ctx.lineTo(xe, 1822); ctx.stroke();   // progress line
  ctx.fillStyle = PAPER; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(xe + 10, 1822, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}, { light: true });
sfx(tClose, 'kit:piano', 1); sfx(tClose + fr(18), 'kit:chime3', 1);

scenes.sort((a, b) => a.t0 - b.t0); scenes.forEach((s, i) => { s.t1 = i + 1 < scenes.length ? scenes[i + 1].t0 : DUR; });
// ---- sound, third pass. One clean sound per event: every cue sits on its frame and nothing is stacked
// (within 3 frames only the strongest cue stays). The two overused sounds are gone: the heavy punch ("impact", "boom", "sub")
// and the pluck pop, whose place a short chime from the UI sound pack takes, at least 0.6 s apart. The meme sounds
// and the clips' own sound are the "kit:" cues (out/kit, tools/prep_memes.py). Kept from before: shutter click on freeze
// frames, glitch, marker stroke on the highlighter, key clicks on type-on, swipes, the soft thud.
const SMAP = { tick: 'click', key: 'click', typing: 'click', scramble: 'click', draw: 'click', pour: 'click', ticks: null, riser: null, error: null, zoom: 'swipe', whoosh: 'swipe', swipe: 'swipe',
  thud: 'soft', lock: 'chime', pop: 'chime', impact: null, boom: null, sub: null, low: 'low', glitch: 'glitch', shutter: 'shutter', marker: 'marker' };
const SPRI = ['kit', 'low', 'glitch', 'shutter', 'soft', 'chime', 'marker', 'swipe', 'click'], pri = c => SPRI.indexOf(c.type.startsWith('kit:') ? 'kit' : c.type);
{ const all = SFX.filter(c => c.type.startsWith('kit:') || SMAP[c.type]).map(c => ({ t: Math.round(c.t * FPS) / FPS, type: c.type.startsWith('kit:') ? c.type : SMAP[c.type], gain: c.gain })).sort((a, b) => pri(a) - pri(b) || a.t - b.t);
  const kept = []; for (const c of all) if (!kept.some(k => Math.abs(k.t - c.t) < fr(3) - 1e-6) && !(c.type === 'chime' && kept.some(k => (k.type === 'chime' || k.type.startsWith('kit:chime')) && Math.abs(k.t - c.t) < 0.6))) kept.push(c);
  SFX.length = 0; SFX.push(...kept); }
SFX.sort((a, b) => a.t - b.t);

function draw(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.imageSmoothingEnabled = true;
  const sc = scenes.findLast(s => t >= s.t0 - 1e-6) || scenes[0];
  ctx.save(); sc.draw(t, t - sc.t0, sc); ctx.restore();
  grain(ctx, Math.round(t * FPS), sc.light ? 0.035 : 0.075);
}
window.renderAt = async t => { for (let i = 0; i < 6; i++) { pending = []; draw(t); if (!pending.length) break; await Promise.all(pending); } };
window.DURATION = DUR; window.FPS = FPS; window.SCENES = scenes.map(s => ({ t0: +s.t0.toFixed(3), t1: +s.t1.toFixed(3), name: s.name, type: s.type }));
window.SFX = SFX; window.WORDS = TL.words; window.MARKS = { clipFreeze: tZ, clipIn: FZ.clip_in, clipOnly: !!TL.draft, card: tCard, musicBack: tL4, closer: tClose, endClip: tEC, cardSound: 'reveal', drop: M.drop };
await window.renderAt(0);
window.ready = true;
