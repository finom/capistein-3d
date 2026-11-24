// Draws the game state: a raycaster on a 270x318 pixel view, sprites against the wall depth, pixel text.
// Nothing here changes the game; sim.js owns the rules.
export const W = 270, FULL = 480, TS = 64; // W: the width of the column the menus and the status bar are drawn in
// the 3D view: VW x VH. A phone has 270x318; a wide window has a wide view (setView)
export let VH = 318, VW = W;
let HC = VH >> 1, FOV = 0.66, SCALE = W / (2 * FOV);
export const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = false; return [c, x]; };

// ---------- art ----------
const NAMES = "laptop-a laptop-b clock-a clock-b mail-a mail-b printer-a printer-b phone-a phone-b boss-a boss-b meeting-a meeting-b alarm-a alarm-b sheet-a sheet-b call-a call-b paper orange basket key balloon box ball plush gun-idle gun-fire can-idle can-fire disco disco-fire hero-normal hero-hurt hero-glad dj egg claude-a claude-b djdesk-a djdesk-b".split(" ");
for (let i = 0; i < 4; i++) NAMES.push(`friend${i}-dance-a`, `friend${i}-dance-b`, `friend${i}-cheer`);
export const ART = {};
export async function loadArt() {
  await Promise.all(NAMES.map((n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { ART[n] = i; ok(); }; i.onerror = () => no(new Error("art/" + n)); i.src = `art/${n}.png`; })));
  for (const n of NAMES) { const im = ART[n], [c, x] = cv(im.width, im.height); x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, im.width, im.height); ART[n + "!"] = c; } // white, for a hit flash
  await document.fonts.load("8px PS2P");
}

// ---------- pixel text ----------
const TXT = new Map();
function hard(x, w, h) { const im = x.getImageData(0, 0, w, h), d = im.data; for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 255 : 0; x.putImageData(im, 0, 0); }
function textSprite(s, px, fill, stroke) {
  const key = s + "|" + px + fill + stroke; let r = TXT.get(key); if (r) return r;
  if (TXT.size > 600) TXT.clear();
  const u = px / 8, pad = stroke ? u : 0, w = Math.max(1, s.length * px), [m, mx] = cv(w, px);
  mx.font = `${px}px PS2P`; mx.textBaseline = "top"; mx.fillStyle = "#fff"; mx.fillText(s, 0, 0); hard(mx, w, px);
  const tint = (col) => { const [c, x] = cv(w, px); x.drawImage(m, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = col; x.fillRect(0, 0, w, px); return c; };
  const [o, ox] = cv(w + pad * 2, px + pad * 3);
  if (stroke) { const S = tint(stroke); for (let dy = -u; dy <= 2 * u; dy += u) for (let dx = -u; dx <= u; dx += u) ox.drawImage(S, pad + dx, pad + dy); }
  ox.drawImage(tint(fill), pad, pad);
  r = { c: o, w, pad }; TXT.set(key, r); return r;
}
// x: the middle (or an end with o.align), y: the middle; px a multiple of 8
export function label(g, s, x, y, px, fill, o = {}) {
  s = String(s); let size = px; if (o.maxW) while (size > 8 && s.length * size > o.maxW) size -= 8;
  const t = textSprite(s, size, fill, o.stroke === null ? null : o.stroke || "#14091C");
  const left = o.align === "left" ? x : o.align === "right" ? x - t.w : x - t.w / 2;
  g.drawImage(t.c, Math.round(left) - t.pad, Math.round(y - size / 2) - t.pad);
}

// ---------- textures, made per level from its colours ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
const pack = (c, k = 1) => (255 << 24) | (Math.min(255, c[2] * k) << 16) | (Math.min(255, c[1] * k) << 8) | Math.min(255, c[0] * k);
let TEX = {}, ROWS = new Uint32Array(VH);
function tex(paint) {
  const [, x] = cv(TS, TS); paint(x); const d = new Uint32Array(x.getImageData(0, 0, TS, TS).data.buffer), dark = new Uint32Array(d.length);
  for (let i = 0; i < d.length; i++) { const v = d[i]; dark[i] = (255 << 24) | (((v >> 16 & 255) * 0.68) << 16) | (((v >> 8 & 255) * 0.68) << 8) | ((v & 255) * 0.68); }
  return [d, dark];
}
// Words on the walls, per level: the office the capybara runs from. Wall art is picked by the wall's place on the map.
const WORDS = [
  [["KPI"], ["NO", "FUN"], ["MEETING", "9:00"], ["ASAP"], ["AGENDA", "1 OF 47"]],
  [["MONDAY"], ["WAKE", "UP"], ["06:00"], ["SNOOZE", "DENIED"], ["NO", "BRUNCH"]],
  [["Q4"], ["REPORT", "DUE"], ["BUDGET"], ["ROW", "99999"], ["PIVOT", "TABLE"]],
  [["CONTEXT", "LIMIT"], ["YOU ARE", "ON MUTE"], ["SYNC"], ["PROMPT", "HARDER"], ["QUICK", "CALL?"]],
  [["DEAD", "LINE"], ["TODAY"], ["URGENT"], ["OVER", "TIME"], ["NO", "PARTY"]],
];
let POSTERS = 1, DECOS = 1;
export function setTheme(L, n) {
  const a = hex(L.wall[0]), b = hex(L.wall[1]), acc = L.accent, night = n === 4; let seed = 7 + n;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stamp = (x, str, cx, cy, col, px = 8) => { const t = textSprite(str, px, col, null); x.drawImage(t.c, Math.round(cx - t.w / 2), Math.round(cy - px / 2)); };
  const sheet = (x, x0, y0, w, h, fill) => { x.fillStyle = "#14091C"; x.fillRect(x0, y0, w, h); x.fillStyle = fill; x.fillRect(x0 + 1, y0 + 1, w - 2, h - 2); };
  // an office wall panel: speckled, a light strip on top, a dark skirting board, seams
  const base = (x) => { x.fillStyle = rgb(a); x.fillRect(0, 0, TS, TS); for (let i = 0; i < 260; i++) { x.fillStyle = rgb(a, 0.92 + rnd() * 0.16); x.fillRect(Math.floor(rnd() * TS), Math.floor(rnd() * TS), 1, 1); } x.fillStyle = rgb(a, 1.18); x.fillRect(0, 0, TS, 5); x.fillStyle = rgb(b, 0.45); x.fillRect(0, 57, TS, 7); x.fillStyle = rgb(b); x.fillRect(0, 0, 2, TS); x.fillRect(62, 0, 2, TS); x.fillRect(0, 30, TS, 1); };
  const city = (x) => { const sky = night ? ["#0A0E2A", "#1C1848", "#3B2A6B", "#7A3F78", "#C8557A"] : ["#5FB8FF", "#7CC8FF", "#9AD8FF", "#C2E8FF", "#FFE9C2"]; sky.forEach((c, i) => { x.fillStyle = c; x.fillRect(8, 8 + i * 8, 48, 8); }); for (let i = 0; i < 7; i++) { const bh = 8 + Math.floor(rnd() * 22), bx = 8 + i * 7; x.fillStyle = night ? "#141A3E" : "#6C8FB8"; x.fillRect(bx, 48 - bh, 6, bh); for (let k = 0; k < bh / 4 - 1; k++) for (let m = 0; m < 2; m++) if (rnd() > 0.45) { x.fillStyle = night ? "#FFD76A" : "#DFF3FF"; x.fillRect(bx + 1 + m * 3, 50 - bh + k * 4, 2, 2); } } };
  const poster = (w, i) => (x) => { base(x); const two = w.length > 1, long = Math.max(...w.map((q) => q.length)), px = long <= 3 ? 16 : 8, fill = i % 2 ? "#FFE14A" : "#FFF7E0"; sheet(x, 4, 6, 56, 42, fill); x.fillStyle = "#D62B2B"; x.fillRect(29, 3, 6, 5); if (two) { stamp(x, w[0], 32, 19, "#14091C", px); stamp(x, w[1], 32, 19 + px + 4, "#D62B2B", px); } else { stamp(x, w[0], 32, 24, "#D62B2B", px); x.fillStyle = "#14091C"; x.fillRect(12, 38, 40, 2); } };
  const decos = [
    (x) => { base(x); sheet(x, 5, 7, 54, 40, "#B98A55"); const cols = ["#FFE14A", "#FF8AC0", "#8FE3FF", "#B8FF9A", acc]; for (let i = 0; i < 7; i++) { const nx = 8 + Math.floor(rnd() * 40), ny = 10 + Math.floor(rnd() * 26); x.fillStyle = "#14091C"; x.fillRect(nx, ny, 10, 10); x.fillStyle = cols[i % 5]; x.fillRect(nx + 1, ny + 1, 8, 8); x.fillStyle = "#14091C"; x.fillRect(nx + 2, ny + 3, 5, 1); x.fillRect(nx + 2, ny + 5, 3, 1); } }, // a board of sticky notes
    (x) => { base(x); sheet(x, 4, 8, 56, 38, "#FFFFFF"); x.fillStyle = "#14091C"; x.fillRect(9, 12, 1, 28); x.fillRect(9, 40, 46, 1); x.fillStyle = "#D62B2B"; let py = 15; for (let i = 0; i < 11; i++) { const ny = Math.min(37, py + Math.floor(rnd() * 5)); x.fillRect(11 + i * 4, Math.min(py, ny), 4, Math.abs(ny - py) + 2); py = ny; } x.fillRect(49, py - 1, 4, 4); }, // a whiteboard, the line goes down
    (x) => { base(x); x.fillStyle = "#14091C"; x.fillRect(20, 8, 24, 24); x.fillStyle = "#FFF7E0"; x.fillRect(22, 10, 20, 20); x.fillStyle = "#14091C"; x.fillRect(31, 13, 2, 8); x.fillRect(31, 19, 7, 2); x.fillStyle = "#D62B2B"; x.fillRect(31, 19, 2, 2); stamp(x, n === 4 ? "23:59" : "LATE!", 32, 42, "#FFE14A"); }, // a wall clock
    (x) => { base(x); x.fillStyle = "#14091C"; x.fillRect(8, 22, 48, 35); x.fillStyle = "#C9CED8"; x.fillRect(10, 24, 44, 33); x.fillStyle = "#14091C"; for (let i = 0; i < 3; i++) { x.fillRect(10, 34 + i * 8, 44, 1); x.fillRect(28, 28 + i * 8, 8, 2); } x.fillStyle = "#FFF7E0"; x.fillRect(14, 12, 14, 11); x.fillRect(32, 15, 16, 8); x.fillStyle = "#14091C"; x.fillRect(16, 15, 9, 1); x.fillRect(16, 18, 6, 1); }, // a filing cabinet, papers on top
  ];
  const posters = WORDS[n].map((w, i) => tex(poster(w, i)));
  POSTERS = posters.length; DECOS = decos.length;
  TEX = {
    "#": tex(base),
    "w": tex((x) => { base(x); x.fillStyle = "#14091C"; x.fillRect(6, 6, 52, 44); city(x); x.fillStyle = "#14091C"; x.fillRect(31, 6, 2, 44); x.fillRect(6, 27, 52, 1); }),
    "=": tex((x) => { base(x); x.fillStyle = "#3A2A22"; x.fillRect(6, 2, 52, 62); x.fillStyle = "#8A5A34"; x.fillRect(9, 5, 46, 59); x.fillStyle = "#6B4226"; x.fillRect(13, 30, 38, 30); x.fillStyle = "#FFE14A"; x.fillRect(46, 40, 5, 4); sheet(x, 3, 9, 58, 18, "#FFF7E0"); stamp(x, "BOSS", 32, 14, "#D62B2B"); stamp(x, "KEY ONLY", 32, 23, "#14091C"); }),
  };
  // the easter egg: a framed photo of the DJ on one wall of a level (EGGS below)
  TEX.egg = tex((x) => { base(x); x.fillStyle = "#14091C"; x.fillRect(5, 3, 54, 54); x.fillStyle = "#FFD76A"; x.fillRect(6, 4, 52, 52); x.fillStyle = "#B98A1E"; x.fillRect(8, 6, 48, 48); x.drawImage(ART.egg, 10, 8); x.fillStyle = "#FFF7E0"; x.fillRect(22, 52, 20, 7); x.fillStyle = "#14091C"; x.fillRect(24, 54, 16, 1); x.fillRect(26, 56, 12, 1); });
  EGG = EGGS[n] || null;
  posters.forEach((t, i) => { TEX["%" + i] = t; }); decos.forEach((d, i) => { TEX["d" + i] = tex(d); });
  const ce = hex(L.ceil), fl = hex(L.floor);
  for (let y = 0; y < VH; y++) { const d = Math.abs(y - HC) / HC, k = 0.55 + 0.45 * Math.floor(d * 6) / 6; ROWS[y] = pack(y < HC ? ce : fl, k); }
}
// which picture a wall block carries: posters where the map says so, and about a third of the plain walls get office things
export const EGGS = [[0, 17, "E"], [0, 13, "E"], [3, 13, "N"], [3, 13, "N"], [3, 13, "N"]]; // one wall face a level (the side of the block it hangs on), each beside a quiet corner
let EGG = null;
function wallTex(ch, mx, my, face) {
  if (EGG && mx === EGG[0] && my === EGG[1] && face === EGG[2]) return TEX.egg;
  if (ch === "w" || ch === "=") return TEX[ch];
  const h = (Math.imul(mx, 73856093) ^ Math.imul(my, 19349663)) >>> 0;
  if (ch === "%") return TEX["%" + (h % POSTERS)];
  const k = h % 10; if (k < 1) return TEX["%" + ((h >>> 4) % POSTERS)]; if (k < 3) return TEX["d" + ((h >>> 4) % DECOS)];
  return TEX["#"];
}

const DISCO = [[255, 79, 163], [255, 225, 74], [53, 196, 106], [59, 140, 255], [180, 140, 255], [255, 159, 28]];
// ---------- the view ----------
let [viewC, vx] = cv(W, VH), frame = vx.createImageData(W, VH), buf = new Uint32Array(frame.data.buffer), zbuf = new Float64Array(W);
// Call before setTheme: the theme's rows of floor and ceiling colour depend on the height.
export function setView(w, h) {
  VW = w; VH = h; HC = h >> 1; SCALE = w === W ? W / 1.32 : h * 0.95; FOV = w / (2 * SCALE);
  [viewC, vx] = cv(w, h); frame = vx.createImageData(w, h); buf = new Uint32Array(frame.data.buffer); zbuf = new Float64Array(w); ROWS = new Uint32Array(h);
}
export function view(g, s, cam, sprites) {
  const dx = Math.cos(cam.a), dy = Math.sin(cam.a), plx = -dy * FOV, ply = dx * FOV, grid = s.grid, bob = cam.bob | 0;
  for (let y = 0; y < VH; y++) buf.fill(ROWS[Math.max(0, Math.min(VH - 1, y - bob))], y * VW, y * VW + VW);
  if (cam.disco !== undefined) { // the party: a night sky with stars, a floor of lit tiles that change with the beat
    const beat = Math.floor(cam.disco * 2.1);
    for (let y = 0; y < HC; y++) { const k = y / HC; buf.fill(pack([20 + 70 * k, 12 + 20 * k, 60 + 60 * k]), y * VW, y * VW + VW); }
    for (let i = 0; i < 70; i++) { const sx = (i * 97 + 13) % VW, sy = (i * 53 + 7) % (HC - 30); if ((i + beat) % 5) buf[sy * VW + sx] = 0xFFFFFFFF; }
    for (let y = HC + 1; y < VH; y++) {
      const dist = SCALE / (2 * (y - HC)), sh = Math.min(1, 0.35 + 1.6 / dist); let wx = cam.x + dist * (dx - plx), wy = cam.y + dist * (dy - ply); const ax = dist * 2 * plx / VW, ay = dist * 2 * ply / VW;
      for (let x = 0, o = y * VW; x < VW; x++, o++, wx += ax, wy += ay) { const cx = Math.floor(wx * 2), cy = Math.floor(wy * 2), edge = wx * 2 - cx < 0.08 || wy * 2 - cy < 0.08; buf[o] = edge ? 0xFF1C0914 : pack(DISCO[(((cx * 7 + cy * 13 + beat * (1 + ((cx + cy) & 1))) % 6) + 6) % 6], sh); }
    }
  }
  for (let x = 0; x < VW; x++) {
    const cx = 2 * x / VW - 1, rx = dx + plx * cx, ry = dy + ply * cx;
    let mx = Math.floor(cam.x), my = Math.floor(cam.y); const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry), sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
    let sdx = rx < 0 ? (cam.x - mx) * ddx : (mx + 1 - cam.x) * ddx, sdy = ry < 0 ? (cam.y - my) * ddy : (my + 1 - cam.y) * ddy, side = 0, ch = "#";
    for (let i = 0; i < 64; i++) { if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; } const row = grid[my]; ch = row ? row[mx] : "#"; if (ch !== ".") break; }
    const perp = Math.max(0.05, side === 0 ? sdx - ddx : sdy - ddy); zbuf[x] = perp;
    const lh = SCALE / perp, top = HC - lh / 2 + bob, t = wallTex(ch, mx, my, side === 0 ? (sx > 0 ? "W" : "E") : (sy > 0 ? "N" : "S"))[side];
    let wx = side === 0 ? cam.y + perp * ry : cam.x + perp * rx; wx -= Math.floor(wx);
    let tx = Math.floor(wx * TS); if ((side === 0 && rx < 0) || (side === 1 && ry > 0)) tx = TS - 1 - tx;
    const y0 = Math.max(0, Math.ceil(top)), y1 = Math.min(VH, Math.floor(top + lh)), st = TS / lh;
    for (let y = y0, ty = (y0 - top) * st; y < y1; y++, ty += st) buf[y * VW + x] = t[(Math.min(TS - 1, ty | 0)) * TS + tx];
  }
  vx.putImageData(frame, 0, 0);
  if (cam.sky) { const sx0 = Math.round((VW - cam.sky.width) / 2 - (cam.a + Math.PI / 2) * 231), sy0 = HC + bob - cam.sky.height + 2; for (let k = -1; k <= 1; k++) vx.drawImage(cam.sky, sx0 + k * cam.sky.width, sy0); } // a far skyline that turns with the camera
  // sprites, far to near, a column at a time against the wall depth
  const inv = 1 / (plx * dy - dx * ply);
  for (const o of sprites) { const rx = o.x - cam.x, ry = o.y - cam.y; o.tx = inv * (dy * rx - dx * ry); o.tz = inv * (-ply * rx + plx * ry); }
  sprites.sort((a, b) => b.tz - a.tz);
  for (const o of sprites) {
    if (o.tz < 0.15) continue;
    const im = o.im, k = SCALE / o.tz * o.h / im.height, w = im.width * k, h = im.height * k, sx = VW / 2 * (1 + o.tx / o.tz), left = sx - w / 2, floorY = HC + SCALE / o.tz / 2 + bob, top = floorY - h - (o.z || 0) * SCALE / o.tz;
    if (left > VW || left + w < 0) continue;
    if (o.alpha !== undefined) vx.globalAlpha = o.alpha;
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(VW, Math.ceil(left + w));
    let run = -1;
    for (let x = x0; x <= x1; x++) {
      const vis = x < x1 && zbuf[x] > o.tz;
      if (vis && run < 0) run = x;
      if (!vis && run >= 0) { const s0 = (run - left) / k, s1 = (x - left) / k; vx.drawImage(im, s0, 0, s1 - s0, im.height, run, Math.round(top), x - run, Math.round(h)); run = -1; }
    }
    vx.globalAlpha = 1;
    o.sx = sx; o.sy = top; o.sh = h;
  }
  g.drawImage(viewC, -Math.round((VW - W) / 2), 0); // the caller draws in the middle column
}
