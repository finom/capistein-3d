// The rules of the server, shared by the local server (server.mjs) and the hosted functions (api/*.js).
// A score is never taken from the browser: the browser sends the list of inputs, and this plays them again
// with the same rules (sim.js) and keeps what comes out.
import crypto from "node:crypto";
import zlib from "node:zlib";
import { replay, result, TPS, MAX_INPUT, DIFF } from "../sim.js";
import { NAME_A, NAME_B, nameOf, cleanName } from "../names.js";
import { FACE } from "./face.mjs";
import { readSession } from "./tg.mjs";

const MAX_AGE = 6 * 3600e3, MAX_TICKS = 30 * 60 * 90;
export const sign = (secret, id, seed, ts) => crypto.createHmac("sha256", secret).update(`${id}|${seed}|${ts}`).digest("hex");
export function ticket(secret, now = Date.now()) { const id = crypto.randomBytes(8).toString("hex"), seed = crypto.randomInt(1, 2 ** 31 - 1); return { id, seed, ts: now, sig: sign(secret, id, seed, now) }; }

// Everything that can be checked without the store. Returns { error } or { ok: the result to keep }.
// tg: the Telegram login is on. A run with a session goes to the Telegram list, a run without one is a guest's.
// nick: the name the Capybara Social page gave in the game's address. Nothing proves it; such a run goes to the names' list, under that name.
export function check(secret, body, now = Date.now(), tg = false) {
  const { id, seed, ts, sig, log, name } = body || {}, diff = body && body.diff === undefined ? 1 : body && body.diff;
  if (typeof id !== "string" || !/^[a-f0-9]{16}$/.test(id) || !Number.isInteger(seed) || !Number.isInteger(ts) || typeof sig !== "string") return { error: "bad ticket" };
  const want = sign(secret, id, seed, ts);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return { error: "bad ticket" };
  if (now - ts > MAX_AGE || ts > now + 5000) return { error: "ticket too old" };
  if (!Array.isArray(log) || log.length % 2 || log.length > 120_000) return { error: "bad log" };
  let ticks = 0;
  for (let i = 0; i < log.length; i += 2) { const v = log[i], n = log[i + 1]; if (!Number.isInteger(v) || v < 0 || v >= MAX_INPUT || !Number.isInteger(n) || n < 1) return { error: "bad log" }; ticks += n; if (ticks > MAX_TICKS) return { error: "bad log" }; }
  if (!Array.isArray(name) || name.length !== 2 || !NAME_A[name[0]] || !NAME_B[name[1]]) return { error: "bad name" };
  if (body.nick !== undefined && (typeof body.nick !== "string" || body.nick.length > 100)) return { error: "bad name" };
  const nick = cleanName(body.nick);
  if (!Number.isInteger(diff) || !DIFF[diff]) return { error: "bad mode" };
  const who = tg && body.session !== undefined ? readSession(secret, body.session, now) : null; if (tg && body.session !== undefined && !who) return { error: "log in again" };
  if (ticks / TPS > (now - ts) / 1000 + 5) return { error: "faster than time" }; // nobody plays 10 minutes in 10 seconds
  const s = replay(seed, log, undefined, diff); // the mode changes the rules, so a run played on easy does not replay as hard
  if (!s) return { error: "bad log" };
  const r = result(s);
  if (!r.done) return { error: "run not finished" };
  return { ok: { id, name: [name[0], name[1]], score: r.score, level: r.level, won: r.won, diff, secs: Math.round(r.ticks / TPS), at: now, ...(who ? { tg: who } : nick ? { nick } : {}) } };
}
// The name others see: the Telegram first name, the name from the address, or a guest's two words.
export const shown = (r) => (r.tg ? r.tg.name : r.nick || nameOf(r.name));
// Two lists by score. Players with a name (a Telegram login, or a name from the address): one result per player, the best one.
// A name from the address has no id behind it, so there the name itself is the player. Guests: every result.
export const named = (r) => !!(r.tg || r.nick);
const who = (r) => (r.tg ? "t" + r.tg.id : "n" + r.nick);
export function ranked(all, tg = false) { const seen = new Set(); return all.filter((r) => named(r) === tg).sort((a, b) => b.score - a.score || a.at - b.at).filter((r) => !named(r) || (!seen.has(who(r)) && seen.add(who(r)))); }
// A result's place in that list; a not-best one's is where it would stand.
export function placeOf(list, r) { const i = list.findIndex((x) => x.id === r.id); return i >= 0 ? { rank: i + 1, total: list.length } : { rank: list.filter((x) => x.score > r.score).length + 1, total: list.length + 1 }; }
export const topOf = (all, tg = false) => ranked(all, tg).slice(0, 20).map((r) => ({ name: shown(r), score: r.score, won: r.won, level: r.level, diff: r.diff ?? 1 }));
// The whole submit: the check, then one result per ticket (store.claim says no the second time).
export async function submit(secret, store, body, now = Date.now(), tg = false) {
  const c = check(secret, body, now, tg); if (c.error) return c;
  if (!(await store.claim(c.ok.id))) return { error: "ticket used" };
  await store.save(c.ok);
  const all = await store.all(); if (!all.some((x) => x.id === c.ok.id)) all.push(c.ok); // a store that lists a moment late
  return { ok: { score: c.ok.score, level: c.ok.level, won: c.ok.won, ...placeOf(ranked(all, named(c.ok)), c.ok), url: "r/" + c.ok.id, name: shown(c.ok) } };
}

// ---------- the share card: a PNG drawn from a small pixel font, no libraries ----------
const GLYPH = { A: "0101111111101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100", G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101", S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010", Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "111001011001111", 4: "101101111001001", 5: "111100110001110", 6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111", ".": "000000000000010", ":": "000010000010000", "!": "010010010000010", "-": "000000111000000", " ": "000000000000000" };
GLYPH.A = "010101111101101";
const face = (rect, x, y, u) => { for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const o = (j * 32 + i) * 4; if (FACE[o + 3] > 127) rect(x + i * u, y + j * u, u, u, [FACE[o], FACE[o + 1], FACE[o + 2]]); } };
function png(w, h, paint) {
  const px = Buffer.alloc(w * h * 3), rect = (x, y, rw, rh, c) => { for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++) for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) { const o = (j * w + i) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; } };
  const text = (s, cx, y, u, c) => { let x = Math.round(cx - (s.length * 4 - 1) * u / 2); for (const ch of s) { const gl = GLYPH[ch] || GLYPH[" "]; for (let k = 0; k < 15; k++) if (gl[k] === "1") rect(x + (k % 3) * u, y + Math.floor(k / 3) * u, u, u, c); x += 4 * u; } };
  paint(rect, text);
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([len, td, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// the picture a link to the game itself shows (art/og.png is this, saved once: node -e 'import("./lib/core.mjs").then(m=>require("fs").writeFileSync("art/og.png",m.cover()))')
export function cover() {
  return png(1200, 630, (rect, text) => {
    rect(0, 0, 1200, 630, [20, 9, 28]);
    for (let i = 0; i < 180; i++) rect((i * i * 37 + i * 613) % 1200, (i * i * 91 + i * 157) % 630, 8, 8, [[255, 79, 163], [255, 225, 74], [53, 196, 106], [59, 140, 255]][i % 4]);
    rect(90, 120, 1020, 390, [27, 30, 75]);
    text("CAPISTEIN 3D", 600, 150, 20, [255, 225, 74]);
    face(rect, 126, 280, 6);
    text("5 LEVELS 5 BOSSES 1 PARTY", 710, 330, 7, [255, 255, 255]);
    text("PLAY IN YOUR BROWSER", 710, 410, 7, [255, 79, 163]);
  });
}
export function card(r) {
  return png(1200, 630, (rect, text) => {
    rect(0, 0, 1200, 630, [20, 9, 28]);
    for (let i = 0; i < 140; i++) rect((i * i * 37 + i * 613) % 1200, (i * i * 91 + i * 157) % 630, 8, 8, [[255, 79, 163], [255, 225, 74], [53, 196, 106], [59, 140, 255]][i % 4]);
    rect(60, 150, 1080, 420, [27, 30, 75]);
    text("CAPISTEIN 3D", 600, 44, 16, [255, 225, 74]); face(rect, 96, 36, 3); face(rect, 1008, 36, 3);
    text(cardName(shown(r)), 600, 190, 10, [185, 192, 255]);
    text(String(r.score), 600, 270, 36, [255, 255, 255]);
    text(r.won ? "PARTY FOUND!" : `LEVEL ${r.level} OF 5`, 600, 490, 10, r.won ? [255, 225, 74] : [255, 138, 138]);
  });
}
// the card's font has only A-Z and digits: Cyrillic is written in Latin letters, the rest is left out
const LAT = { А: "A", Б: "B", В: "V", Г: "G", Ґ: "G", Д: "D", Е: "E", Ё: "E", Є: "E", Ж: "ZH", З: "Z", И: "I", І: "I", Ї: "I", Й: "Y", К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P", Р: "R", С: "S", Т: "T", У: "U", Ф: "F", Х: "KH", Ц: "TS", Ч: "CH", Ш: "SH", Щ: "SCH", Ъ: "", Ы: "Y", Ь: "", Э: "E", Ю: "YU", Я: "YA" };
export const cardName = (s) => Array.from(String(s).normalize("NFD").toUpperCase()).map((ch) => LAT[ch] ?? (GLYPH[ch] ? ch : "")).join("").replace(/\s+/g, " ").trim().slice(0, 20) || "PLAYER";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export function page(r, origin, place, total) {
  const title = `${shown(r)}: ${r.score} points in Capistein 3D`, desc = r.won ? "All 5 levels done, party found. Can you beat it?" : `Reached level ${r.level} of 5. Can you beat it?`, mode = DIFF[r.diff ?? 1].name;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${origin}/og/${r.id}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">
<style>@font-face{font-family:PS2P;src:url(/fonts/ps2p-latin.woff2) format("woff2");unicode-range:U+0000-024F,U+2013}@font-face{font-family:PS2P;src:url(/fonts/ps2p-cyrillic.woff2) format("woff2");unicode-range:U+0400-04FF}body{margin:0;min-height:100vh;background:#14091C;color:#fff;font:12px/1.8 PS2P,monospace;display:flex;align-items:center;justify-content:center;text-align:center}main{padding:24px;max-width:520px}h1{font-size:20px;color:#FFE14A;margin:0 0 24px}.n{color:#B9C0FF}.s{font-size:48px;margin:16px 0}.w{color:${r.won ? "#FFE14A" : "#FF8A8A"}}.p{color:#35C46A;margin:16px 0 28px}a{display:inline-block;background:#FFE14A;color:#14091C;text-decoration:none;padding:14px 22px;border-bottom:4px solid #B99A12}small{display:block;margin-top:28px;color:#8A90D8;font-size:8px}</style></head>
<body><main><h1>CAPISTEIN 3D</h1><div class="n">${esc(shown(r))} · ${mode}</div><div class="s">${r.score}</div><div class="w">${r.won ? "PARTY FOUND!" : `LEVEL ${r.level} OF 5`}</div><div class="p">PLACE ${place} OF ${total}</div><a href="/">BEAT THIS SCORE</a><small>This score was replayed and checked by the server.</small></main></body></html>`;
}

