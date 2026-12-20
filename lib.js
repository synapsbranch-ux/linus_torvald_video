// Shared drawing kit for the kinetic-documentary style.
// Everything draws into one 1080x1920 (9:16) 2D canvas and is a pure function of time, so any frame can be
// rendered on its own. Sizes are in pixels of that canvas; times are film seconds.
export const W = 1080, H = 1920, FPS = 24;

// ---- palette (hex values) ----
export const C = {
  bg: '#08090B', bg2: '#0B0F10', white: '#F3F4EF', paper: '#EAE9E5', grid: '#E3E2DE', ink: '#0B0C0E',
  red: '#BB0917', redBox: '#C2101C', redMap: '#E1301E', redBg1: '#A53438', redBg2: '#6F2827',
  gold: '#E2B93B', orange: '#F2A01E', mapLand: '#303636', cream: '#F1E6C8', teal1: '#4492A8', teal2: '#2E626F',
  navy: '#294970', blockOrange: '#B96F1A',
};
export const F = {
  sans: "'Heros', 'Inter Tight', Arial, sans-serif", serif: "'Instrument Serif', serif", black: "'UnifrakturCook', serif",
  pixel: "'Pixelify Sans', monospace", pixmono: "'VT323', monospace", mono: "'JetBrains Mono', monospace",
  head: "'Poppins', sans-serif", wiki: "'Playfair Display', Georgia, serif",
};

// emphasis words (captions, quotes): the face is set by the film (the display font of the version)
export const EM = { font: F.serif, style: 'italic', weight: 400, scale: 1.18, ls: -0.01 };

// ---- maths ----
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const eo = x => 1 - Math.pow(1 - clamp(x), 3);            // ease-out cubic: every entrance
export const eo5 = x => 1 - Math.pow(1 - clamp(x), 5);           // snap zooms
export const eio = x => (x = clamp(x), x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const back = x => { x = clamp(x); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }; // overshoot pop
export const fr = n => n / FPS;                                   // frames -> seconds
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => (s ^= s << 13, s ^= s >>> 17, s ^= s << 5, ((s >>> 0) % 100000) / 100000); }

// ---- text ----
// opts: font, size, weight, style, color, align, ls (letter-spacing in em), glow (px), alpha, base
export function txt(ctx, s, x, y, o = {}) {
  const size = o.size || 46;
  ctx.save();
  ctx.font = `${o.style || 'normal'} ${o.weight || 400} ${size}px ${o.font || F.sans}`;
  ctx.letterSpacing = `${((o.ls ?? -0.045) * size).toFixed(2)}px`;
  ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'alphabetic';
  ctx.globalAlpha *= o.alpha ?? 1; ctx.fillStyle = o.color || C.white;
  if (o.glow) { ctx.shadowColor = o.glowColor || 'rgba(255,255,255,.55)'; ctx.shadowBlur = o.glow; }
  ctx.fillText(s, x, y);
  ctx.restore();
}
export function tw(ctx, s, o = {}) {
  const size = o.size || 46;
  ctx.save(); ctx.font = `${o.style || 'normal'} ${o.weight || 400} ${size}px ${o.font || F.sans}`;
  ctx.letterSpacing = `${((o.ls ?? -0.045) * size).toFixed(2)}px`;
  const w = ctx.measureText(s).width; ctx.restore(); return w;
}
const ABC = 'abcdefghijklmnopqrstuvwxyz';
// "Scrambled then decoded": the word is shown Caesar-shifted (+3, then +2, +1) in a pixel
// font and resolves it left to right. k = 0..1 progress.
export function decodeText(s, k, seed = 1) {
  const n = s.length, r = rng(seed), done = Math.floor(clamp(k) * (n + 1));
  let out = '';
  for (let i = 0; i < n; i++) {
    const ch = s[i];
    if (i < done || !/[a-z]/i.test(ch)) { out += ch; continue; }
    const up = ch === ch.toUpperCase(), base = ABC.indexOf(ch.toLowerCase());
    const shift = 1 + Math.floor(r() * 3) + Math.floor((1 - k) * 2);
    const c2 = ABC[(base + shift) % 26]; out += up ? c2.toUpperCase() : c2;
  }
  return { text: out, done };
}
// decoded text drawn with the resolved part in the final face and the rest in the pixel face
export function drawDecode(ctx, s, x, y, k, o = {}) {
  const d = decodeText(s, k, o.seed || s.length);
  const a = d.text.slice(0, d.done), b = d.text.slice(d.done);
  let wA = tw(ctx, a, o);
  const po = { ...o, font: o.pixelFont || F.pixel, weight: 700, ls: 0.12, size: (o.size || 46) * (o.pixelScale || 0.62) };
  const total = wA + (b ? tw(ctx, b, po) : 0);
  let x0 = x; if (o.align === 'center') x0 = x - total / 2; if (o.align === 'right') x0 = x - total;
  txt(ctx, a, x0, y, { ...o, align: 'left' });
  if (b) txt(ctx, b, x0 + wA + (a ? po.size * 0.1 : 0), y, { ...po, align: 'left' });
  return total;
}

// Word-by-word subtitle. words: [{w, s}] (s = film time the word is spoken). The whole phrase is laid
// out once, so words never move when the next one lands. Options: y, size, gap (px between words),
// x (centre), emph (Set of word indexes set in the italic serif), caps, lines (array of word counts),
// lineH, alignLeft (x is then the left edge), dimBefore (index: words before it are dimmed).
export function subs(ctx, t, words, o = {}) {
  const size = o.size || 46, gap = o.gap ?? size * 1.7, lineH = o.lineH || size * 1.5;
  const lines = []; let k = 0;
  for (const n of (o.lines || [words.length])) { lines.push(words.slice(k, k + n).map((w, i) => ({ ...w, i: k + i }))); k += n; }
  const fo = i => (o.emph && o.emph.has(i)) ? { font: EM.font, style: EM.style, weight: EM.weight, size: size * EM.scale, ls: EM.ls } : { font: o.font || F.sans, size, ls: o.ls ?? -0.045, weight: o.weight || 400 };
  lines.forEach((ln, li) => {
    const ws = ln.map(w => tw(ctx, o.caps ? w.w.toUpperCase() : w.w, fo(w.i)));
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ln.length - 1);
    let x = o.alignLeft ? (o.x ?? 150) : (o.x ?? W / 2) - total / 2;
    const y = (o.y ?? H / 2 + size * 0.33) + (li - (lines.length - 1) / 2) * lineH;
    ln.forEach((w, j) => {
      const dt = t - w.s, str = o.caps ? w.w.toUpperCase() : w.w;
      if (dt >= 0) {
        const f = fo(w.i);
        const dim = (o.dimBefore != null && w.i < o.dimBefore) ? (o.dimAlpha ?? 0.35) : 1;
        if (dt < fr(2) && !o.noScramble) {       // 2-frame scrambled entrance in the pixel face
          const d = decodeText(str, 0, w.i + 7).text;
          txt(ctx, d, x + ws[j] / 2, y, { font: F.pixel, weight: 700, size: size * 0.6, ls: 0.1, align: 'center', color: o.color, alpha: 0.9 });
        } else txt(ctx, str, x, y, { ...f, color: o.color, glow: o.glow ?? 10, alpha: dim * (o.alpha ?? 1) });
      }
      x += ws[j] + gap;
    });
  });
}

// Boxed word label laid over footage: white box, black tight grotesque, pops with a 2-frame white bloom.
export function label(ctx, s, x, y, dt, o = {}) {
  if (dt < 0) return;
  const size = o.size || 58, padX = size * 0.16, w = tw(ctx, s, { size, ls: -0.05 }) + padX * 2, h = size * 1.12;
  const k = dt < fr(3) ? lerp(1.18, 1, eo(dt / fr(3))) : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (dt < fr(4)) { ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 60 * (1 - dt / fr(4)); }
  ctx.fillStyle = o.bg || C.white; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowBlur = 0;
  txt(ctx, s, 0, size * 0.33, { size, ls: -0.05, color: o.color || C.ink, align: 'center' });
  ctx.restore();
}

// Red "face detection" box with the solid tab on its top-left corner. k = draw-on progress.
export function faceBox(ctx, x, y, w, h, k = 1, o = {}) {
  if (k <= 0) return;
  const s = lerp(1.35, 1, eo(k));
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(s, s); ctx.globalAlpha *= clamp(k * 3);
  ctx.strokeStyle = o.color || C.redBox; ctx.lineWidth = o.lw || 3; ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = o.color || C.redBox; ctx.fillRect(-w / 2 - 1.5, -h / 2 - 14, w * 0.24, 14);
  ctx.restore();
}
// Selection frame with square handles (the "bounding box" motif). k = grow-on progress.
export function handles(ctx, x, y, w, h, k = 1, o = {}) {
  if (k <= 0) return;
  const e = eo(k), cx = x + w / 2, cy = y + h / 2, ww = w * e, hh = h * e, hs = o.hs || 14;
  ctx.save(); ctx.strokeStyle = o.color || C.white; ctx.lineWidth = o.lw || 2; ctx.globalAlpha *= o.alpha ?? 1;
  ctx.strokeRect(cx - ww / 2, cy - hh / 2, ww, hh);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = cx + sx * ww / 2, py = cy + sy * hh / 2;
    ctx.fillStyle = o.fill || C.bg; ctx.fillRect(px - hs / 2, py - hs / 2, hs, hs); ctx.strokeRect(px - hs / 2, py - hs / 2, hs, hs);
  }
  if (o.cross) { ctx.globalAlpha *= 0.6; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - ww / 2, cy - hh / 2); ctx.lineTo(cx + ww / 2, cy + hh / 2); ctx.moveTo(cx + ww / 2, cy - hh / 2); ctx.lineTo(cx - ww / 2, cy + hh / 2); ctx.stroke(); }
  ctx.restore();
}
// Corner brackets (the thin L marks around a face) and small plus marks.
export function brackets(ctx, x, y, w, h, o = {}) {
  const l = o.len || 14; ctx.save(); ctx.strokeStyle = o.color || C.white; ctx.lineWidth = o.lw || 1.5; ctx.beginPath();
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const px = x + sx * w, py = y + sy * h, dx = sx ? -l : l, dy = sy ? -l : l;
    ctx.moveTo(px + dx, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy);
  }
  ctx.stroke(); ctx.restore();
}
export function plus(ctx, x, y, s = 7, color = C.white) { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke(); ctx.restore(); }
// Dot grid block (the square-dot matrix behind 3D objects and charts).
export function dotGrid(ctx, x, y, w, h, step = 30, o = {}) {
  ctx.save(); ctx.fillStyle = o.color || C.white; const r = rng(o.seed || 3);
  for (let yy = y; yy <= y + h; yy += step) for (let xx = x; xx <= x + w; xx += step) {
    const a = (o.alpha ?? 0.35) * (0.3 + 0.7 * r()); ctx.globalAlpha = a; const s = o.size || 3; ctx.fillRect(xx - s / 2, yy - s / 2, s, s);
  }
  ctx.restore();
}

// ---- images ----
// draw an image scaled to cover a rect, with zoom about a focus point (fx, fy in 0..1 of the image)
export function cover(ctx, img, x, y, w, h, o = {}) {
  if (!img) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih) * (o.zoom || 1), fx = o.fx ?? 0.5, fy = o.fy ?? 0.5;
  const dw = iw * s, dh = ih * s;
  let dx = x + w / 2 - dw * fx + (o.dx || 0), dy = y + h / 2 - dh * fy + (o.dy || 0);
  dx = Math.min(x, Math.max(x + w - dw, dx)); dy = Math.min(y, Math.max(y + h - dh, dy));
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (o.filter) ctx.filter = o.filter;
  ctx.globalAlpha *= o.alpha ?? 1;
  ctx.drawImage(img, dx, dy, dw, dh); ctx.restore();
}
// draw an image by height, anchored at its (ax, ay) fraction
export function place(ctx, img, x, y, h, o = {}) {
  if (!img) return;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, w = iw * h / ih;
  ctx.save(); if (o.filter) ctx.filter = o.filter; ctx.globalAlpha *= o.alpha ?? 1;
  ctx.drawImage(img, x - w * (o.ax ?? 0.5), y - h * (o.ay ?? 0.5), w, h); ctx.restore();
  return w;
}
// dark graded footage: contrast up, lifted blacks crushed, cold tint, heavy vignette
export function grade(ctx, o = {}) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = o.tint || '#9fb0b4'; ctx.globalAlpha = o.tintA ?? 0.55; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(4,6,8,0)'); g.addColorStop(1, `rgba(4,6,8,${o.vig ?? 0.82})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (o.dark) { ctx.fillStyle = `rgba(6,8,10,${o.dark})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

// ---- whole-frame effects (transition kit) ----
let scratch;
function snap(ctx) { scratch ||= new OffscreenCanvas(W, H); const s = scratch.getContext('2d'); s.clearRect(0, 0, W, H); s.drawImage(ctx.canvas, 0, 0); return scratch; }
// invert a band of the frame (the signature 2-4 frame "inverted half" flash)
export function invertBand(ctx, y0, y1) { ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, y0, W, y1 - y0); ctx.restore(); }
export function whiteBand(ctx, y0, y1, a = 1) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.white; ctx.fillRect(0, y0, W, y1 - y0); ctx.restore(); }
export function flash(ctx, a, color = C.white) { if (a <= 0) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore(); }
export function pixelate(ctx, block, x = 0, y = 0, w = W, h = H) {
  if (block <= 1) return; const s = snap(ctx), sw = Math.max(1, Math.round(w / block)), sh = Math.max(1, Math.round(h / block));
  const tmp = new OffscreenCanvas(sw, sh), tc = tmp.getContext('2d'); tc.drawImage(s, x, y, w, h, 0, 0, sw, sh);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, sw, sh, x, y, w, h); ctx.restore();
}
export function glitch(ctx, seed, amount = 1) {
  const s = snap(ctx), r = rng(seed);
  for (let i = 0; i < 7; i++) { const y = r() * H, h = 12 + r() * 70, dx = (r() - 0.5) * 220 * amount; ctx.drawImage(s, 0, y, W, h, dx, y, W, h); }
}
// random pixel blocks covering a rect; k = 0 fully covered .. 1 gone (the "pixel-block reveal")
export function blockReveal(ctx, x, y, w, h, k, o = {}) {
  const b = o.block || 36, r = rng(o.seed || 11); ctx.save(); ctx.fillStyle = o.color || C.bg;
  for (let yy = y; yy < y + h; yy += b) for (let xx = x; xx < x + w; xx += b) {
    const th = r() * 0.85 + (o.sweep ? (1 - (xx - x) / w) * 0.4 : 0);
    if (th > k * (o.sweep ? 1.4 : 1)) { ctx.globalAlpha = o.solid ? 1 : 0.55 + 0.45 * r(); ctx.fillRect(xx, yy, b + 0.5, b + 0.5); }
  }
  ctx.restore();
}
export function vignette(ctx, a = 0.55) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
let grainTiles;
export function grain(ctx, frame, a = 0.07) {
  if (!grainTiles) {
    grainTiles = [];
    for (let k = 0; k < 6; k++) {
      const c = new OffscreenCanvas(270, 480), g = c.getContext('2d'), d = g.createImageData(270, 480), r = rng(k + 41);
      for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0); grainTiles.push(c);
    }
  }
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay'; ctx.imageSmoothingEnabled = true;
  ctx.drawImage(grainTiles[frame % grainTiles.length], 0, 0, W, H); ctx.restore();
}
export function bg(ctx, color = C.bg) { ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); }
export function lightGrid(ctx, o = {}) {
  bg(ctx, C.grid); ctx.save(); ctx.strokeStyle = 'rgba(0,0,0,.09)'; ctx.lineWidth = 1; const s = o.step || 127, ox = o.ox || 0, oy = o.oy || 0;
  ctx.beginPath(); for (let x = ((ox % s) + s) % s; x < W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = ((oy % s) + s) % s; y < H; y += s) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); ctx.restore();
}
// polyline that draws on; pts in px; k progress; arrow at the end
export function drawLine(ctx, pts, k, o = {}) {
  if (k <= 0) return; const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  let left = total * eo(k), end = pts[0], dir = [1, 0];
  ctx.save(); ctx.strokeStyle = o.color || '#222'; ctx.lineWidth = o.lw || 2.5; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const f = Math.min(1, left / segs[i - 1]); end = [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)];
    dir = [(pts[i][0] - pts[i - 1][0]) / segs[i - 1], (pts[i][1] - pts[i - 1][1]) / segs[i - 1]]; ctx.lineTo(end[0], end[1]); left -= segs[i - 1];
  }
  ctx.stroke();
  if (o.arrow) { const a = o.arrow === true ? 9 : o.arrow; ctx.fillStyle = o.color || '#222'; ctx.beginPath(); ctx.moveTo(end[0] + dir[0] * a, end[1] + dir[1] * a); ctx.lineTo(end[0] - dir[1] * a * 0.7, end[1] + dir[0] * a * 0.7); ctx.lineTo(end[0] + dir[1] * a * 0.7, end[1] - dir[0] * a * 0.7); ctx.fill(); }
  ctx.restore();
}
// highlighter sweep behind a text line: rect grows left to right. k progress.
export function highlight(ctx, x, y, w, h, k, color = C.orange) { if (k <= 0) return; ctx.save(); ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(k), h); ctx.restore(); }
