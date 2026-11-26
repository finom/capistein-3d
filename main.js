// The game in the browser: the loop, the keys and touch, the screens, the sounds, the talk with the server.
// It feeds inputs to sim.js and keeps the list of them; the server replays that list to check the score.
import { LEVELS } from "./levels.js";
import { TPS, newRun, step, replay, encode, cos, sin, los, WEAPON, ENEMY, DIFF } from "./sim.js";
import { W, VH, FULL, cv, ART, loadArt, label, setTheme, setView, view, EGGS } from "./render.js";
import { NAME_A, NAME_B } from "./names.js";

const canvas = document.getElementById("game"), g = canvas.getContext("2d"); g.imageSmoothingEnabled = false;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CX = W / 2;
// The canvas is CW x 480. On a phone CW is 270. In a wide window with a mouse the canvas takes the window's shape:
// the 3D view fills its width, and the menus and the status bar keep their 270 column in the middle, OX from the left.
let CW = W, OX = 0, wide = false;
let atEgg = false, mouseFire = false, autoFire = true; // read from the saved settings once they are loaded
// on a phone the gun fires by itself while an enemy is in the sights (not the disco launcher: its shots are few)
function aimed() {
  if (!s || s.mode !== "play" || s.cool > 0) return false; const p = s.p, c = cos(p.a), q = sin(p.a);
  for (const e of s.ents) { if (e.hp <= 0) continue; const dx = e.x - p.x, dy = e.y - p.y, f = dx * c + dy * q, lat = dy * c - dx * q; if (f > 0.2 && f < 9 && Math.abs(lat) < (e.t === "B" ? 0.6 : ENEMY[e.t].r) + 0.1 && los(s, p.x, p.y, e.x, e.y)) return true; }
  return false;
}
// full screen, where the browser has it (an iPhone's does not)
const fsEl = document.documentElement, canFs = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen), isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// a button only asks; the change is made when the finger or the mouse button goes up, which is when browsers allow it
let fsAsked = false; const toggleFs = () => { sfx("ui"); fsAsked = true; };
function doFs() { fsAsked = false; try { if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { const r = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); if (r && r.catch) r.catch(() => { /* refused */ }); } } catch { /* refused */ } }
function layout() {
  // the room left by the notch, the status bar and the home bar (the body's padding)
  const cs = getComputedStyle(document.body), px = (v) => parseFloat(v) || 0, aw = Math.max(50, document.body.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight)), ah = Math.max(50, document.body.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom));
  const a = aw / ah, was = CW; wide = !matchMedia("(pointer: coarse)").matches && a > 1.1;
  CW = wide ? clamp(Math.round(FULL * a / 2) * 2, 540, 960) : W; OX = (CW - W) / 2;
  const k = Math.min(aw / CW, ah / FULL); canvas.style.width = `${CW * k}px`; canvas.style.height = `${FULL * k}px`;
  if (CW === was && canvas.width === CW) return;
  canvas.width = CW; canvas.height = FULL; g.imageSmoothingEnabled = false;
  setView(CW, wide ? FULL - 40 : 318); roofSet = false; if (s && scr === "play") setTheme(LEVELS[s.level], s.level);
}
addEventListener("resize", layout); addEventListener("orientationchange", () => setTimeout(layout, 300)); if (window.visualViewport) visualViewport.addEventListener("resize", layout);
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem("cap3d." + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem("cap3d." + k, JSON.stringify(v)); } catch { /* private window */ } }, del: (k) => { try { localStorage.removeItem("cap3d." + k); } catch { /* same */ } } };
autoFire = store.get("auto") !== false;

let scr = "load", s = null, run = null, paused = false, touch = navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches, mapOn = false, muted = !!store.get("mute");
let diff = [0, 1, 2].includes(store.get("diff")) ? store.get("diff") : 1; // 0 easy, 1 normal, 2 hard
let name = store.get("name") || [Math.floor(Math.random() * NAME_A.length), Math.floor(Math.random() * NAME_B.length)];
// The Telegram login (lib/tg.mjs): tg is what the server says about it, me is this browser's session.
let tg = { on: false }, me = store.get("tg"), loginSays = ""; if (!me || typeof me.session !== "string" || !(me.until > Date.now() + 864e5)) me = null;
const initData = new URLSearchParams(location.hash.slice(1)).get("tgWebAppData") || "", who = () => (tg.on ? (me ? me.name : "") : NAME_A[name[0]] + " " + NAME_B[name[1]]);
let top = [], end = null, saved = store.get("run"), msg = null, parts = [], booms = [], seen = new Set(), prev = null, acc = 0, last = 0, frameN = 0, buttons = [], shake = 0, online = true;

// ---------- sound ----------
let ac = null, stale = false, music = null, tracks = [];
function audio() { if (ac && stale) { try { ac.close(); } catch { /* gone */ } ac = null; } stale = false; /* after a lock an iPhone can leave it silent while it says "running": a new one on the next tap */ if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no sound */ } } if (ac && ac.state === "closed") { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no sound */ } } if (ac && ac.state !== "running") { try { const r = ac.resume(); if (r && r.catch) r.catch(() => {}); } catch { /* next tap */ } } /* an iPhone leaves it "interrupted" after a lock or a call */ if (scr === "title" && (!music || music.paused)) playMusic(); }
function tone(type, f0, f1, dur, vol = 0.2, delay = 0) {
  if (!ac || muted) return; const t = ac.currentTime + delay, gn = ac.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur); gn.connect(ac.destination);
  if (type === "noise") { const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur); n.connect(f); f.connect(gn); n.start(t); return; }
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); o.connect(gn); o.start(t); o.stop(t + dur);
}
const SFX = {
  fire0: () => { tone("noise", 3000, 400, 0.14, 0.3); tone("square", 520, 160, 0.1, 0.12); }, fire1: () => tone("square", 880, 440, 0.06, 0.1), fire2: () => { tone("sawtooth", 180, 60, 0.3, 0.25); tone("noise", 1200, 200, 0.2, 0.2); },
  hit: () => tone("square", 300, 200, 0.05, 0.1), kill: () => { tone("square", 600, 120, 0.2, 0.15); tone("noise", 2000, 300, 0.15, 0.15); }, ouch: () => { tone("sawtooth", 200, 80, 0.2, 0.25); },
  pick: () => { tone("square", 660, 660, 0.06, 0.12); tone("square", 990, 990, 0.1, 0.12, 0.06); }, door: () => { tone("square", 220, 440, 0.25, 0.15); }, eshoot: () => tone("triangle", 500, 250, 0.1, 0.1),
  boss: () => { for (let i = 0; i < 3; i++) tone("sawtooth", 160, 150, 0.18, 0.2, i * 0.22); }, bossdead: () => { [523, 659, 784, 1047].forEach((f, i) => tone("square", f, f, 0.16, 0.15, i * 0.12)); tone("noise", 3000, 100, 0.7, 0.25); },
  clear: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone("square", f, f, 0.14, 0.14, i * 0.1)), dead: () => [392, 330, 262, 196].forEach((f, i) => tone("sawtooth", f, f * 0.9, 0.25, 0.18, i * 0.2)),
  scratch: () => { tone("sawtooth", 900, 140, 0.12, 0.2); tone("noise", 2600, 500, 0.12, 0.2); tone("sawtooth", 160, 1000, 0.1, 0.2, 0.13); tone("noise", 600, 2800, 0.1, 0.18, 0.13); }, // a record scratch: down, then back up
  boom: () => { tone("noise", 1800, 60, 0.5, 0.35); tone("sine", 120, 40, 0.4, 0.3); }, wind: () => tone("square", 200, 600, 0.4, 0.12), wake: () => tone("square", 150, 110, 0.08, 0.06), ui: () => tone("square", 700, 900, 0.06, 0.1),
};
const sfx = (n) => SFX[n] && SFX[n]();
// Music is a playlist in a random order: the next track starts with a new level or when one ends, and no track comes back
// until all the others were played. The party has its own two songs, and a boss has one (by level; null: the playlist goes on):
// it starts when the boss wakes up, loops, and the playlist comes back with the next level. No files: silence.
const BOSS_SONG = ["kish-kukla", "kish-kukla", "kish-okhotnik", "kish-myaso", "agata-tajga"]; // by level; the first two bosses share one
const special = (t) => PARTY_SONGS.some((p) => t.includes(p)) || BOSS_SONG.some((b) => b && t.includes(b));
const PARTY_SONGS = ["ruki-18", "serd-ne-ponyala"];
let played = new Set(), partyQ = [];
function playSrc(src, loop = false) { if (!music) { music = new Audio(); music.volume = 0.45; music.addEventListener("ended", () => playMusic()); } played.add(src); music.loop = loop; music.src = src; music.muted = muted; music.play().catch(() => { /* needs a tap first */ }); }
function bossMusic() { const b = BOSS_SONG[s.level], t = b && tracks.find((x) => x.includes(b)); if (t && !(music && music.loop && music.src.endsWith(t))) playSrc(t, true); return !!t; }
function playMusic(party) {
  if (!tracks.length) return;
  if (party) partyQ = PARTY_SONGS.slice(); /* the party: its songs in order, then the playlist goes on with what was not played */
  while (partyQ.length) { const n = partyQ.shift(), p = tracks.find((t) => t.includes(n)); if (p) return playSrc(p); }
  const pool = tracks.filter((t) => !special(t));
  if (!pool.length) return; let left = pool.filter((t) => !played.has(t)); if (!left.length) { const last = music && music.src; played = new Set(); left = pool.filter((t) => pool.length < 2 || !(last && last.endsWith(t))); }
  playSrc(left[Math.floor(Math.random() * left.length)]); // any of those not played yet
}

// ---------- the server ----------
async function api(path, body) { const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined); if (!r.ok) throw new Error(String(r.status)); return r.json(); }
async function loadTop() { try { const r = await api("api/top"); top = r.top; tg = r.tg || { on: false }; online = true; } catch { online = false; } }
const script = (src) => new Promise((ok) => { const el = document.createElement("script"); el.src = src; el.onload = () => ok(true); el.onerror = () => ok(false); document.head.append(el); });
async function tgLogin(proof) { loginSays = "LOGGING IN..."; try { me = await api("api/login", proof); store.set("tg", me); loginSays = ""; } catch { loginSays = "LOGIN FAILED"; } }
// Inside Telegram the login needs no tap. In a browser Telegram's own window asks, and it must be opened by the tap itself.
async function tgStart() {
  if (initData && await script("https://telegram.org/js/telegram-web-app.js")) { try { const w = window.Telegram.WebApp; w.ready(); w.expand(); if (w.disableVerticalSwipes) w.disableVerticalSwipes(); } catch { /* an old Telegram */ } }
  if (!tg.on) return;
  if (initData) await tgLogin({ initData }); else if (!me) script("https://oauth.telegram.org/js/telegram-login.js");
}
function askLogin() {
  sfx("ui"); const L = window.Telegram && window.Telegram.Login; if (!L) { loginSays = "LOGIN IS NOT READY, TRY AGAIN"; return; }
  try { L.auth({ client_id: Number(tg.botId) }, (r) => { if (r && r.id_token) tgLogin({ idToken: r.id_token }); else loginSays = r && r.error === "popup_closed" ? "" : "LOGIN FAILED"; }); } catch { loginSays = "LOGIN FAILED"; }
}
function logOut() { sfx("ui"); me = null; store.del("tg"); loginSays = ""; if (!window.Telegram || !window.Telegram.Login) script("https://oauth.telegram.org/js/telegram-login.js"); }

// ---------- a run ----------
function pushLog(v) { const l = run.log; if (l.length && l[l.length - 2] === v) l[l.length - 1]++; else l.push(v, 1); }
function enter(state) { roofSet = false; partyParts = []; s = state; prev = { x: s.p.x, y: s.p.y, a: s.p.a }; seen = new Set(); parts = []; booms = []; setTheme(LEVELS[s.level], s.level); s.shownLevel = s.level; scr = "play"; paused = false; acc = 0; lastSongLevel = s.level; partyQ = []; if (!(s.bossOn && bossMusic())) playMusic(); }
async function startRun() {
  if (tg.on && !me) { scr = "title"; return; }
  audio(); sfx("ui"); let t;
  try { t = await api("api/start", {}); online = true; } catch { online = false; t = { id: null, seed: (Math.random() * 2 ** 31) | 0, ts: Date.now(), sig: null }; }
  run = { ...t, diff, log: [] }; store.del("run"); saved = null; if (bot) bot.mem = {}; enter(newRun(run.seed, diff)); say("FIND THE KEY CARD, BEAT THE BOSS", 150);
}
function continueRun() { audio(); const st = replay(saved.seed, saved.log, undefined, saved.diff ?? 1); if (!st || st.mode === "over" || st.mode === "won") { store.del("run"); saved = null; return; } run = saved; saved = null; enter(st); paused = true; }
async function finish() {
  scr = s.mode === "won" ? "party" : "end"; partyT = 0; store.del("run"); end = { score: s.score, level: s.level + 1, won: s.mode === "won", state: "sending" }; if (s.mode === "won") playMusic(true);
  if (!run.id) { end.state = "offline"; return; }
  try { const r = await api("api/submit", { id: run.id, seed: run.seed, ts: run.ts, sig: run.sig, log: run.log, name, diff: run.diff, session: tg.on && me ? me.session : undefined }); Object.assign(end, r, { state: "ok" }); loadTop(); } catch (e) { end.state = "refused"; end.why = e.message; }
}
function say(text, ticks = 75) { msg = { text, t: ticks }; if (window.__says) window.__says.push([s ? s.level + 1 : 0, text]); /* a test hook */ }
// what a boss says during its fight (by kind): the next line every 5 seconds, when nothing else is on screen
const BOSS_SAYS = [
  ["THIS COULD BE AN EMAIL", "LET'S TAKE IT OFFLINE", "ONE MORE THING...", "CAN YOU SEE MY SCREEN?"],
  ["5 MORE MINUTES?", "SNOOZE DENIED", "IT'S MONDAY!", "WAKE UP!"],
  ["#REF!", "#DIV/0!", "CIRCULAR REFERENCE", "FINAL_V2_REAL.XLSX"],
  ["YOU ARE ABSOLUTELY RIGHT!", "LET ME THINK...", "GREAT QUESTION!", "I'LL FIX THAT", "COMPACTING..."],
  ["DUE YESTERDAY", "ASAP!", "WHERE IS THE REPORT?", "NO WEEKEND FOR YOU"],
];
let bossSayT = 75, bossSayN = 0;

// ---------- input ----------
const keys = new Set(), tapped = new Set(), down = (c) => keys.has(c) || tapped.has(c); let stick = null, fireId = null, look = null, turnAcc = 0, wpick = 0;
const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * CW / r.width - OX, y: (e.clientY - r.top) * FULL / r.height }; };
addEventListener("keydown", (e) => {
  if (e.code === "KeyF" && canFs && !e.repeat) doFs();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "AltLeft", "AltRight"].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys.add(e.code); tapped.add(e.code); audio(); touch = false;
  if (e.code === "KeyN") { muted = !muted; store.set("mute", muted); if (music) music.muted = muted; }
  if (scr === "play") {
    if (e.code === "KeyP" || e.code === "Escape") { paused = !paused; sfx("ui"); } else if (paused && (e.code === "Space" || e.code === "Enter")) paused = false;
    if (e.code === "KeyM") mapOn = !mapOn;
    if (e.code === "Digit1") wpick = 1; if (e.code === "Digit2") wpick = 2; if (e.code === "Digit3") wpick = 3;
  } else if (e.code === "Space" || e.code === "Enter") { const b = buttons.find((b) => b.main); if (b) b.fn(); }
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); if (scr === "play" && s.mode === "play" && !bot) paused = true; });
window.addEventListener("pagehide", () => { stale = true; });
document.addEventListener("visibilitychange", () => { if (document.hidden) { stale = true; if (scr === "play") { paused = !bot; save(); } if (music) music.pause(); } else { if (ac && ac.state !== "running") { try { const r = ac.resume(); if (r && r.catch) r.catch(() => {}); } catch { /* next tap */ } } if (music && scr !== "load") music.play().catch(() => {}); } });
let lastDown = null, fingers = 0, sawTouch = false; const letGo = () => { stick = null; look = null; fireId = null; }; // no finger on the screen: nothing is held
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault(); audio(); if (e.pointerType === "touch") touch = true; const p = pos(e), locked = document.pointerLockElement === canvas;
  if (!locked) for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) { if (b.up) armed = true; else b.fn(); return; } } // the last one drawn is on top
  if (scr !== "play" || paused) return;
  // a mouse: the first click takes the pointer (Esc gives it back and pauses), then moving turns and the left button fires
  if (e.pointerType === "mouse") { if (!locked) { if (s.mode === "play" && canvas.requestPointerLock) canvas.requestPointerLock(); } else if (e.button === 0) mouseFire = true; return; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* old browser */ }
  // a phone: the left thumb moves (the stick starts where the thumb lands), the right thumb looks; the fire button fires and looks at once
  // While the stick is held, a second finger anywhere looks (a swipe over the view turns).
  // A phone does not always report the end of a touch (a swipe from the screen's edge): with no finger down, whatever is still held is let go first.
  lastDown = { id: e.pointerId, x: p.x, y: p.y }; if (sawTouch && fingers === 0) letGo();
  if (p.x < CX && !stick) stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
  else { if (Math.hypot(p.x - 206, p.y - 430) < 44) fireId = e.pointerId; if (!look) look = { id: e.pointerId, x: p.x }; }
});
canvas.addEventListener("pointermove", (e) => { const p = pos(e); if (look && e.pointerId === look.id) { turnAcc += (p.x - look.x) * 7; look.x = p.x; } if (stick && e.pointerId === stick.id) { stick.x = p.x; stick.y = p.y; } });
let armed = false; // a button that opens a window acts when the finger lifts: a phone lets a page open one only then
const up = (e) => { if (armed) { armed = false; if (e.type === "pointerup") { const p = pos(e), b = buttons.findLast((b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h); if (b && b.up) b.fn(); } } if (fsAsked) doFs(); if (e.pointerType === "mouse") mouseFire = false; if (look && e.pointerId === look.id) look = null; if (stick && e.pointerId === stick.id) stick = null; if (e.pointerId === fireId) fireId = null; };
document.addEventListener("mousemove", (e) => { if (document.pointerLockElement === canvas && scr === "play" && !paused) turnAcc += e.movementX * 2.2; });
document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== canvas) { mouseFire = false; if (scr === "play" && s && s.mode === "play" && !bot) paused = true; } });
// a drag on the page must stay in the game: without this an in-app browser (Telegram) takes a swipe as "close the window"
for (const n of ["touchmove", "gesturestart"]) document.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
// The touch list is the phone's own count of fingers, so it shows a hold whose end was never reported.
for (const n of ["touchend", "touchcancel"]) document.addEventListener(n, (e) => { sawTouch = true; fingers = e.touches.length; if (fingers === 0) letGo(); });
document.addEventListener("touchstart", (e) => {
  sawTouch = true; fingers = e.touches.length; if (fingers !== 1 || !lastDown) return;
  const id = lastDown.id; // the one finger down is the one that has just landed: the rest is stale
  if (stick && stick.id !== id) stick = null; if (look && look.id !== id) look = null; if (fireId !== null && fireId !== id) fireId = null;
  if (!stick && look && look.id === id && lastDown.x < CX) { stick = { id, ox: lastDown.x, oy: lastDown.y, x: lastDown.x, y: lastDown.y }; look = null; } // it landed on the left while a stale stick was in its way
});
addEventListener("blur", letGo); document.addEventListener("visibilitychange", letGo); canvas.addEventListener("contextmenu", (e) => e.preventDefault());
function sample() {
  const I = { my: 0, mx: 0, turn: 0, fire: 0, weapon: wpick }; wpick = 0;
  if (down("ArrowUp") || down("KeyW")) I.my += 2; if (down("ArrowDown") || down("KeyS")) I.my -= 2;
  const side = down("AltLeft") || down("AltRight"); // Alt with left and right steps sideways
  if (down("KeyD") || (side && down("ArrowRight"))) I.mx += 2; if (down("KeyA") || (side && down("ArrowLeft"))) I.mx -= 2;
  if (!side) { if (down("ArrowRight")) I.turn += 46; if (down("ArrowLeft")) I.turn -= 46; }
  if (down("Space") || down("ControlLeft") || down("ControlRight") || mouseFire) I.fire = 1;
  if (stick) { I.mx += Math.round(clamp((stick.x - stick.ox) / 16, -2, 2)); I.my += Math.round(clamp((stick.oy - stick.y) / 16, -2, 2)); }
  if (fireId !== null || (touch && autoFire && aimed())) I.fire = 1;
  const t = clamp(Math.round(turnAcc), -64, 64); turnAcc -= t; if (!look && document.pointerLockElement !== canvas) turnAcc = 0; else turnAcc = clamp(turnAcc, -256, 256); I.turn = clamp(I.turn + t, -64, 64);
  I.my = clamp(I.my, -2, 2); I.mx = clamp(I.mx, -2, 2); I.turn = clamp(I.turn, -64, 64);
  tapped.clear(); return encode(I);
}

// ---------- one step ----------
let bot = null, fast = 1, held = false; // a test driver, only on a dev server: ?bot&fast=20
const PICK = { o: "VINCHIK! +15 MOOD", b: "BOTTLE OF VINCHIK! +40 MOOD", a: "+25 BALLOONS", s: "+2 DISCO BALLS", k: "KEY CARD!", u: "EXTRA LIFE!", G: "BALLOON BLASTER! KEY 2", L: "DISCO LAUNCHER! KEY 3" };
function save() { if (run && scr === "play") store.set("run", run); }
function tick() {
  prev = { x: s.p.x, y: s.p.y, a: s.p.a };
  const v = bot ? (sample(), bot.fn(s, bot.mem)) : sample(); pushLog(v); step(s, v);
  for (const e of s.ev) {
    const [n, a, b] = e.split(":");
    if (n === "pick") { sfx("pick"); say(touch ? PICK[a].replace(/ KEY \d/, "") : PICK[a]); }
    else if (n === "boom") { sfx("boom"); booms.push({ x: +a, y: +b, t: 0 }); shake = 6; }
    else if (n === "wake") sfx("wake");
    else if (n === "fire0" || n === "fire1" || n === "fire2") { sfx(n); for (let i = 0; i < (n === "fire1" ? 3 : 8); i++) parts.push({ x: CX + (Math.random() - 0.5) * 20, y: VH - (wide ? 165 : 110), vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 3, t: 0, c: `hsl(${Math.floor(Math.random() * 360)},95%,62%)` }); }
    else if (n === "ouch") { sfx("ouch"); shake = 5; if (touch && navigator.vibrate) navigator.vibrate(25); }
    else if (n === "door") { sfx("door"); say("DOOR OPEN"); }
    else if (n === "boss") { bossMusic(); sfx("boss"); say(LEVELS[s.level].boss + "!", 90); }
    else if (n === "bossdead") { sfx("bossdead"); say(s.level === 4 ? "GO TO THE PARTY!" : "SAVE YOUR FRIEND!", 120); shake = 10; }
    else if (n === "clear" || n === "dead" || n === "hit" || n === "kill" || n === "eshoot" || n === "wind") sfx(n);
    else if (n === "egg") { say("CAPYBAR IVANOVICH: NO REQUESTS!", 90); sfx("scratch"); }
    else if (n === "held") { say("ZOOM CALL: YOU WALK SLOWER", 70); sfx("wake"); }
    else if (n === "call") { sfx("wake"); if (s.level === 3) say("SUBAGENTS!", 60); }
  }
  if (s.level !== s.shownLevel || (s.mode === "intro" && s.modeT === 1)) { s.shownLevel = s.level; setTheme(LEVELS[s.level], s.level); seen = new Set(); prev = { x: s.p.x, y: s.p.y, a: s.p.a }; if (s.level !== lastSongLevel || (music && music.loop)) { lastSongLevel = s.level; playMusic(); } /* a level started again after a lost life: the boss song stops too */ booms = []; }
  const px = Math.floor(s.p.x), py = Math.floor(s.p.y); for (let y = py - 3; y <= py + 3; y++) for (let x = px - 3; x <= px + 3; x++) seen.add(x + "," + y);
  if (s.mode === "play" && s.bossOn && s.boss && s.boss.hp > 0) { if (--bossSayT <= 0 && !msg) { const l = BOSS_SAYS[s.boss.kind - 1]; say(l[bossSayN++ % l.length], 75); bossSayT = 150; } } else { bossSayT = 75; bossSayN = 0; }
  const egg = EGGS[s.level], nearEgg = !!egg && Math.hypot(egg[0] + 0.5 + ({ E: 1, W: -1 }[egg[2]] || 0) - s.p.x, egg[1] + 0.5 + ({ S: 1, N: -1 }[egg[2]] || 0) - s.p.y) < 1.8; /* in front of the photo, not behind its wall */ if (!nearEgg) atEgg = false; else if (!atEgg && (!msg || msg.egg) && s.mode === "play") { say("CAPYBAR IVANOVICH WAS HERE", 120); msg.egg = true; sfx("pick"); atEgg = true; } // once a visit, on every level; it waits for another message (a pickup next to the photo) to end
  if (msg && --msg.t <= 0) msg = null;
  if (s.tick % 150 === 0) save();
  if (s.mode === "over" || s.mode === "won") finish();
}

// ---------- drawing ----------
const SHOT = {}; // small pictures for flying things
function makeShots() {
  const mk = (n, w, h, paint) => { const [c, x] = cv(w, h); paint(x); SHOT[n] = c; };
  mk("ring", 12, 12, (x) => { x.fillStyle = "#14091C"; x.fillRect(2, 0, 8, 12); x.fillRect(0, 2, 12, 8); x.fillStyle = "#FF3B3B"; x.fillRect(3, 1, 6, 10); x.fillRect(1, 3, 10, 6); x.fillStyle = "#FFD0D0"; x.fillRect(4, 3, 3, 3); });
  mk("slide", 14, 11, (x) => { x.fillStyle = "#14091C"; x.fillRect(0, 0, 14, 11); x.fillStyle = "#FFF7E0"; x.fillRect(1, 1, 12, 9); x.fillStyle = "#FF3B3B"; x.fillRect(3, 5, 2, 4); x.fillRect(6, 3, 2, 6); x.fillRect(9, 4, 2, 5); });
  mk("cell", 12, 12, (x) => { x.fillStyle = "#14091C"; x.fillRect(0, 0, 12, 12); x.fillStyle = "#35C46A"; x.fillRect(1, 1, 10, 10); x.fillStyle = "#D8FFE0"; x.fillRect(2, 2, 3, 3); x.fillRect(7, 7, 3, 3); });
  for (const [n, t] of [["record", 0], ["record2", 1]]) mk(n, 16, 16, (x) => { // the DJ's headphones (the rules call the shot "record"), two frames so they wobble
    const R = (c, ...r) => { x.fillStyle = c; for (let i = 0; i < r.length; i += 4) x.fillRect(r[i], r[i + 1] + t, r[i + 2], r[i + 3]); };
    R("#14091C", 5, 0, 6, 1, 3, 1, 10, 1, 2, 2, 3, 1, 11, 2, 3, 1, 1, 3, 3, 4, 12, 3, 3, 4, 1, 7, 4, 1, 11, 7, 4, 1, 0, 8, 5, 5, 11, 8, 5, 5, 1, 13, 4, 1, 11, 13, 4, 1); // band and the cups' outline
    R("#C8CCD8", 5, 1, 6, 1, 3, 2, 2, 1, 11, 2, 2, 1, 2, 3, 1, 4, 13, 3, 1, 4); // the band
    R("#FF3B3B", 1, 8, 3, 5, 12, 8, 3, 5); R("#FFD0D0", 1, 9, 1, 2, 12, 9, 1, 2); R("#14091C", 4, 9, 1, 3, 11, 9, 1, 3); // the cups and their pads
  });
  mk("flash", 16, 16, (x) => { x.fillStyle = "#FFE14A"; x.fillRect(4, 0, 8, 16); x.fillRect(0, 4, 16, 8); x.fillStyle = "#fff"; x.fillRect(5, 3, 6, 10); x.fillRect(3, 5, 10, 6); });
}
const ESPR = { l: ["laptop", 0.55, 0], c: ["clock", 0.6, 0], m: ["mail", 0.36, 0.3], p: ["printer", 0.6, 0], t: ["phone", 0.64, 0], v: ["call", 0.6, 0.12] };
const BSPR = [null, "meeting", "alarm", "sheet", "claude", "boss"];
const ISPR = { o: ["wine", 0.3], b: ["bottle", 0.4], a: ["box", 0.34], s: ["ball", 0.32], k: ["key", 0.2], u: ["plush", 0.36], G: ["gun-idle", 0.32], L: ["disco", 0.32] };
function sprites() {
  const out = [], f = Math.floor(s.tick / 8) % 2;
  for (const it of s.items) { const [n, h] = ISPR[it.t]; out.push({ x: it.x, y: it.y, im: ART[n], h, z: 0.04 + (it.t === "k" ? 0.2 : 0) + Math.abs(Math.sin(s.tick / 9 + it.x)) * 0.05 }); }
  for (const e of s.ents) {
    let n, h, z = 0;
    if (e.t === "B") { n = BSPR[e.kind] + (e.hit > 0 || e.hp <= 0 || e.st === 1 ? "-b" : "-a"); h = e.kind === 5 ? 1.05 : 0.95; }
    else { const [b, hh, zz] = ESPR[e.t]; h = hh; z = zz; n = b + (ENEMY[e.t].shoot && e.t !== "m" ? (e.atk > 0 ? "-b" : "-a") : (e.awake && f ? "-b" : "-a")); }
    out.push({ x: e.x, y: e.y, im: ART[n + (e.hit > 3 && s.tick % 4 < 2 ? "!" : "")], h, z, alpha: e.hp <= 0 ? Math.max(0, e.die / 12) : undefined, e });
  }
  for (const b of s.shots) out.push(b.kind === "disco" ? { x: b.x, y: b.y, im: ART.ball, h: 0.3, z: 0.3 } : b.kind === "mail" ? { x: b.x, y: b.y, im: ART["mail-a"], h: 0.2, z: 0.32 } : b.kind === "paper" ? { x: b.x, y: b.y, im: ART.paper, h: 0.2, z: 0.32 } : b.kind === "record" ? { x: b.x, y: b.y, im: SHOT[s.tick & 4 ? "record" : "record2"], h: 0.3, z: 0.3 } : { x: b.x, y: b.y, im: SHOT[b.kind], h: 0.2, z: 0.32 });
  for (const b of booms) out.push({ x: b.x, y: b.y, im: SHOT.flash, h: 0.6 + b.t * 0.25, z: 0, alpha: Math.max(0, 1 - b.t / 10) });
  if (s.friend) { const free = !s.boss || s.boss.hp <= 0; out.push({ x: s.friend.x, y: s.friend.y, im: s.level === 4 ? ART.dj : ART[`friend${s.level}-${free ? "cheer" : f ? "dance-a" : "dance-b"}`], h: 0.62, z: 0 }); }
  return out;
}
const btn = (x, y, w, h, fn, main, up) => buttons.push({ x, y, w, h, fn, main, up });
function box(x, y, w, h, fill = "#1B1E4B", line = "#14091C") { g.fillStyle = line; g.fillRect(x, y, w, h); g.fillStyle = fill; g.fillRect(x + 1, y + 1, w - 2, h - 2); }
function button(text, cx, y, w, fn, main, col = "#FFE14A", up = false) { box(cx - w / 2, y, w, 20, col, "#14091C"); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(cx - w / 2 + 1, y + 17, w - 2, 2); label(g, text, cx, y + 10, 8, "#14091C", { stroke: null }); btn(cx - w / 2, y, w, 20, fn, main, up); }
function dim(a = 0.6) { g.fillStyle = `rgba(14,6,28,${a})`; g.fillRect(-OX, 0, CW, VH); }

function drawGame(al) {
  const p = s.p; let da = p.a - prev.a; if (da > 2048) da -= 4096; if (da < -2048) da += 4096;
  const moving = Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y) > 0.01;
  const cam = { x: prev.x + (p.x - prev.x) * al, y: prev.y + (p.y - prev.y) * al, a: (prev.a + da * al) * Math.PI / 2048, bob: 0 };
  const sh = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0; cam.bob = sh;
  const list = sprites(); view(g, s, cam, list);
  // confetti from the gun
  for (const q of parts) { g.fillStyle = q.c; g.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); }
  // the weapon
  const wn = [["can-idle", "can-fire"], ["gun-idle", "gun-fire"], ["disco", "disco-fire"]][s.weapon], fired = s.fireT < 3, im = ART[wn[fired ? 1 : 0]];
  const step8 = Math.floor(s.tick / 4), bx = moving ? Math.round(Math.sin(step8 * 0.8) * 3) : 0, by = moving ? Math.round(Math.abs(Math.cos(step8 * 0.8)) * 3) : 0;
  const ws = wide ? 3 : 2; if (s.mode === "play") g.drawImage(im, Math.round(CX - im.width * ws / 2 + bx), VH + 6 * ws + by + (s.fireT < 6 ? 6 - s.fireT : 0) - im.height * ws, im.width * ws, im.height * ws);
  g.fillStyle = "#fff"; g.fillRect(CX - 3, VH / 2, 2, 1); g.fillRect(CX + 2, VH / 2, 2, 1); g.fillRect(CX, VH / 2 - 3, 1, 2); g.fillRect(CX, VH / 2 + 2, 1, 2);
  if (p.hurt > 0) { g.fillStyle = `rgba(255,20,20,${p.hurt / 25})`; g.fillRect(-OX, 0, CW, VH); }
  // top line: score, level, key, the boss bar
  label(g, String(s.score).padStart(6, "0"), 4 - OX, 9, 8, "#FFE14A", { align: "left" }); label(g, `${s.level + 1}/5 ${LEVELS[s.level].name}`, W + OX - 4, 9, 8, "#fff", { align: "right" });
  if (p.keys > 0) g.drawImage(ART.key, 4, 16, 21, 16);
  if (s.bossOn && s.boss && s.boss.hp > 0) { const b = s.boss, w = Math.round(210 * b.hp / b.max); box(28, 18, 214, 13, "#4A1220"); g.fillStyle = "#FF3B3B"; g.fillRect(30, 20, w, 9); g.fillStyle = "#FF8A8A"; g.fillRect(30, 20, w, 2); label(g, LEVELS[s.level].boss, CX, 25, 8, "#fff", { stroke: null }); }
  if (msg && s.mode === "play") label(g, msg.text, CX, 62, 8, "#fff", { maxW: 262 });
  if (mapOn && s.mode === "play") drawMap();
  // cards
  const L = LEVELS[s.level], go = touch ? "TAP TO GO" : "PRESS SPACE";
  if (s.mode === "intro") { dim(0.8); label(g, `LEVEL ${s.level + 1} OF 5`, CX, 84, 8, "#fff"); label(g, L.name, CX, 112, 24, L.accent, { maxW: 262, stroke: "#fff" }); label(g, "BOSS: " + L.boss, CX, 146, 8, "#FF8A8A"); if (s.friend && s.level < 4) g.drawImage(ART[`friend${s.level}-dance-a`], CX - 27, 160, 54, 102); if (s.level === 4) g.drawImage(ART.dj, CX - 28, 164, 57, 88); if (Math.floor(frameN / 20) % 2) label(g, go, CX, 284, 8, "#FFE14A"); if (touch) label(g, "LEFT: MOVE  RIGHT: LOOK", CX, 302, 8, "#B9C0FF"); btn(-OX, 0, CW, FULL, () => { tapped.add("Space"); }); }
  if (s.mode === "clear") { dim(0.88); const b = s.bonus; label(g, s.level === 4 ? "PARTY FOUND!" : "FRIEND SAVED!", CX, 80, 16, "#FFE14A", { maxW: 262 }); if (s.level < 4) { g.drawImage(ART[`friend${s.level}-cheer`], CX - 29, 96, 58, 103); label(g, "PERK: " + L.perk, CX, 212, 8, "#35C46A", { maxW: 262 }); } let y = 232; for (const [k, v] of [["LEVEL", b.clear], [`TIME ${b.secs}S`, b.time], ["MOOD", b.mood]]) { label(g, k, 60, y, 8, "#fff", { align: "left" }); label(g, "+" + v, 210, y, 8, "#FFE14A", { align: "right" }); y += 14; } if (s.modeT > 30 && Math.floor(frameN / 20) % 2) label(g, go, CX, 290, 8, "#FFE14A"); btn(-OX, 0, CW, FULL, () => { tapped.add("Space"); }); }
  if (s.mode === "dead") { g.fillStyle = `rgba(160,10,30,${Math.min(0.7, s.modeT / 40)})`; g.fillRect(-OX, 0, CW, VH); label(g, "MOOD: ZERO", CX, 130, 16, "#fff"); label(g, s.lives > 0 ? `LIVES LEFT: ${s.lives}` : "NO LIVES LEFT", CX, 160, 8, "#FFE14A"); }
  hud();
  if (paused) { g.fillStyle = "rgba(14,6,28,.75)"; g.fillRect(-OX, 0, CW, FULL); label(g, "PAUSED", CX, 150, 24, "#FFE14A"); button("GO ON", CX, 200, 120, () => { paused = false; }, true); button(muted ? "SOUND: OFF" : "SOUND: ON", CX, 228, 120, () => { muted = !muted; store.set("mute", muted); if (music) music.muted = muted; }, false, "#B9C0FF"); button("QUIT TO TITLE", CX, 256, 120, () => { save(); saved = store.get("run"); scr = "title"; loadTop(); }, false, "#B9C0FF"); let py2 = 284; if (canFs) { button(isFs() ? "LEAVE FULL SCREEN" : "FULL SCREEN", CX, py2, 150, toggleFs, false, "#B9C0FF"); py2 += 28; } if (touch) button(autoFire ? "AUTO FIRE: ON" : "AUTO FIRE: OFF", CX, py2, 150, () => { autoFire = !autoFire; store.set("auto", autoFire); sfx("ui"); }, false, "#B9C0FF"); }
  else if (s.mode === "play") { const E = W + OX; box(E - 22, 34, 18, 16, "#1B1E4B"); label(g, "II", E - 13, 42, 8, "#fff", { stroke: null }); btn(E - 28, 24, 28, 34, () => { paused = true; }); box(E - 44, 34, 18, 16, mapOn ? "#35C46A" : "#1B1E4B"); label(g, "M", E - 35, 42, 8, "#fff", { stroke: null }); btn(E - 58, 24, 30, 34, () => { mapOn = !mapOn; }); }
}
function drawMap() {
  const T = 4, ox = Math.round(CX - s.w * T / 2), oy = Math.round(VH / 2 - s.h * T / 2); g.fillStyle = "rgba(14,6,28,.8)"; g.fillRect(ox - 4, oy - 4, s.w * T + 8, s.h * T + 8);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { if (!seen.has(x + "," + y)) continue; const ch = s.grid[y][x]; g.fillStyle = ch === "." ? "#3A3F7A" : ch === "=" ? "#FFE14A" : "#B9C0FF"; g.fillRect(ox + x * T, oy + y * T, T, T); }
  for (const it of s.items) if (it.t === "k" && seen.has(Math.floor(it.x) + "," + Math.floor(it.y))) { g.fillStyle = "#FFE14A"; g.fillRect(ox + Math.floor(it.x * T) - 1, oy + Math.floor(it.y * T) - 1, 3, 3); }
  const p = s.p; g.fillStyle = "#FF4FA3"; g.fillRect(ox + Math.floor(p.x * T) - 1, oy + Math.floor(p.y * T) - 1, 3, 3); g.fillStyle = "#fff"; g.fillRect(ox + Math.floor((p.x + cos(p.a) * 0.9) * T), oy + Math.floor((p.y + sin(p.a) * 0.9) * T), 1, 1);
}
function hud() {
  const p = s.p, y = VH; g.fillStyle = "#14091C"; g.fillRect(-OX, y, CW, FULL - y); box(0, y, W, 40, "#1B1E4B", "#5A63C8");
  if (wide) { // the keys left of the bar, the guns right of it
    label(g, "ARROWS OR CLICK FOR MOUSE", 8 - OX, y + 13, 8, "#8A90D8", { align: "left", stroke: null }); label(g, "SPACE FIRE  A D SIDE  M MAP", 8 - OX, y + 27, 8, "#8A90D8", { align: "left", stroke: null });
    for (let i = 0; i < 3; i++) { const x = W + OX - 92 + i * 29, has = s.weapons[i], empty = i > 0 && has && !(s.ammo[i] > 0); box(x, y + 10, 26, 20, empty ? "#6E6E6E" : s.weapon === i ? "#FFE14A" : has ? "#3A3F7A" : "#241C3A"); if (has) { g.globalAlpha = empty ? 0.35 : 1; g.drawImage(ART[["can-idle", "gun-idle", "disco"][i]], x + 3, y + 12, 20, 16); g.globalAlpha = 1; } label(g, i + 1, x + 4, y + 15, 8, "#fff", { align: "left" }); btn(x - 1, y + 6, 29, 28, () => { wpick = i + 1; }); }
  }
  label(g, "MOOD", 6, y + 9, 8, "#35C46A", { align: "left" }); box(6, y + 16, 84, 10, "#14091C"); const mw = Math.round(80 * p.mood / s.maxMood); g.fillStyle = p.mood > 50 ? "#35C46A" : p.mood > 25 ? "#FFB000" : "#FF3B3B"; g.fillRect(8, y + 18, mw, 6); label(g, p.mood, 6, y + 33, 8, "#fff", { align: "left", stroke: null });
  box(98, y + 3, 34, 34, "#14091C"); g.drawImage(ART[p.hurt > 0 || s.mode === "dead" ? "hero-hurt" : s.mode === "clear" || s.fireT < 8 ? "hero-glad" : "hero-normal"], 99, y + 4);
  label(g, s.weapon === 0 ? "CONFETTI" : s.weapon === 1 ? "BALLOONS" : "DISCO", 138, y + 9, 8, "#FFE14A", { align: "left" }); label(g, s.weapon === 0 ? "ENDLESS" : String(s.ammo[s.weapon]), 138, y + 25, s.weapon === 0 ? 8 : 16, "#fff", { align: "left" });
  label(g, "LIVES", W - 6, y + 9, 8, "#FF8A8A", { align: "right" }); label(g, "x" + s.lives, W - 6, y + 25, 16, "#fff", { align: "right" });
  // under the bar: friends (perks) and weapons; on a phone also the stick and the fire button
  if (wide) return;
  const py = y + 44;
  for (let i = 0; i < 4; i++) { const has = s.perks & (1 << i), x = 6 + i * 22; box(x, py, 20, 20, has ? LEVELS[i].accent : "#241C3A"); if (has) g.drawImage(ART["hero-glad"], 0, 0, 32, 32, x + 2, py + 2, 16, 16); }
  for (let i = 0; i < 3; i++) { const x = 180 + i * 29, has = s.weapons[i], empty = i > 0 && has && !(s.ammo[i] > 0); box(x, py, 26, 20, empty ? "#6E6E6E" : s.weapon === i ? "#FFE14A" : has ? "#3A3F7A" : "#241C3A"); if (has) { const im = ART[["can-idle", "gun-idle", "disco"][i]]; g.globalAlpha = empty ? 0.35 : 1; g.drawImage(im, x + 3, py + 2, 20, 16); g.globalAlpha = 1; } label(g, i + 1, x + 4, py + 5, 8, "#fff", { align: "left" }); btn(x - 1, py - 4, 29, 28, () => { wpick = i + 1; }); }
  if (touch) {
    const bx0 = stick ? stick.ox : 64, by0 = stick ? stick.oy : 430; g.globalAlpha = stick ? 0.8 : 1; g.fillStyle = "#241C3A"; g.beginPath(); g.arc(bx0, by0, 34, 0, 7); g.fill(); const sx = stick ? clamp(stick.x - stick.ox, -24, 24) : 0, sy = stick ? clamp(stick.y - stick.oy, -24, 24) : 0; g.fillStyle = "#5A63C8"; g.beginPath(); g.arc(bx0 + sx, by0 + sy, 16, 0, 7); g.fill(); g.globalAlpha = 1;
    g.fillStyle = fireId !== null ? "#FFE14A" : "#FF4FA3"; g.beginPath(); g.arc(206, 430, 34, 0, 7); g.fill(); label(g, "FIRE", 206, 430, 8, "#14091C", { stroke: null }); label(g, autoFire ? "AUTO FIRE ON" : "", 206, 472, 8, "#8A90D8", { stroke: null });
  } else { label(g, "ARROWS WALK  SPACE FIRE", CX, py + 36, 8, "#8A90D8", { stroke: null }); label(g, "A D SIDE  1 2 3 GUN", CX, py + 50, 8, "#8A90D8", { stroke: null }); label(g, "M MAP  P PAUSE  N SOUND", CX, py + 64, 8, "#8A90D8", { stroke: null }); }
}

// ---------- the party: the scene a winner walks into before the score ----------
let lastSongLevel = -1, partyT = 0, partyParts = [];
const RO = 30, ROOF = { grid: Array.from({ length: 77 }, (_, y) => Array.from({ length: 75 }, (_, x) => (y === 0 || y === 76 || x === 0 || x === 74 ? "#" : ".")).join("")) }; // an open roof: the edge is far away
// Dubai at night, far behind the dance floor: own simple shapes, no names
let SKY = null;
function makeSky() {
  const [c, x] = cv(620, 150), H = 150; let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lit = (x0, y0, w, h, n = 0.5) => { for (let yy = y0 + 2; yy < y0 + h - 2; yy += 4) for (let xx = x0 + 1; xx < x0 + w - 2; xx += 3) if (rnd() < n) { x.fillStyle = rnd() > 0.8 ? "#8FE3FF" : "#FFD76A"; x.fillRect(xx, yy, 1, 2); } };
  const tower = (x0, w, h, col = "#141A3E") => { x.fillStyle = col; x.fillRect(x0, H - h, w, h); lit(x0, H - h, w, h); };
  for (let i = 0; i < 52; i++) tower(i * 12 + Math.floor(rnd() * 6), 7 + Math.floor(rnd() * 8), 14 + Math.floor(rnd() * 34), "#1C2250"); // the far row
  for (let i = 0; i < 26; i++) tower(i * 24 + Math.floor(rnd() * 12), 10 + Math.floor(rnd() * 9), 26 + Math.floor(rnd() * 44));
  // the needle tower: stepped, thinner to the top, a spire
  let w = 26, y = H; x.fillStyle = "#0E1436"; for (let i = 0; i < 9; i++) { const h = 16 - i; y -= h; x.fillRect(252 - w / 2, y, w, h); lit(252 - w / 2, y, w, h, 0.6); x.fillStyle = "#0E1436"; w = Math.max(3, w - 3); } x.fillRect(251, y - 22, 2, 22); x.fillStyle = "#FF3B3B"; x.fillRect(251, y - 24, 2, 2);
  // the sail hotel: a curved sail on a mast
  x.fillStyle = "#0E1436"; for (let i = 0; i < 62; i++) { const ww = Math.round(4 + 22 * Math.sin((i / 62) * Math.PI * 0.62)); x.fillRect(198, H - 1 - i, ww, 1); } x.fillRect(196, H - 70, 3, 70); lit(200, H - 56, 18, 50, 0.5); x.fillStyle = "#35C46A"; x.fillRect(196, H - 72, 3, 2);
  // the twisted tower
  x.fillStyle = "#0E1436"; for (let i = 0; i < 84; i++) x.fillRect(Math.round(430 + Math.sin(i / 13) * 4), H - 1 - i, 14, 1); for (let i = 4; i < 84; i += 5) { x.fillStyle = "#8FE3FF"; x.fillRect(Math.round(432 + Math.sin(i / 13) * 4), H - 1 - i, 10, 1); }
  // the wheel
  x.strokeStyle = "#FF4FA3"; x.lineWidth = 2; x.beginPath(); x.arc(385, H - 30, 24, 0, 7); x.stroke(); x.fillStyle = "#0E1436"; x.fillRect(383, H - 30, 4, 30); for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? "#FFE14A" : "#8FE3FF"; x.fillRect(Math.round(385 + Math.cos(i * 0.524) * 24) - 1, Math.round(H - 30 + Math.sin(i * 0.524) * 24) - 1, 2, 2); }
  // the frame
  x.fillStyle = "#FFD76A"; x.fillRect(470, H - 58, 6, 58); x.fillRect(504, H - 58, 6, 58); x.fillRect(470, H - 58, 40, 6);
  // palms on the roof edge
  for (const px of [20, 230, 380, 590]) { x.fillStyle = "#0A0E2A"; x.fillRect(px, H - 26, 2, 26); for (let k = -4; k <= 4; k++) x.fillRect(px + k * 2, H - 28 + Math.abs(k), 3, 2); }
  SKY = c;
}
const CROWD = []; for (let i = 0; i < 13; i++) { const row = i % 5, side = i % 2 ? 1 : -1; CROWD.push({ x: 7.5 + side * (1.0 + ((i * 37) % 10) / 10 * (0.5 + row * 0.35)), y: 3.0 + row * 0.75 + ((i * 53) % 10) / 40, f: i % 4, ph: i * 7 }); }
function drawParty(dt) {
  partyT += dt; const t = partyT, beat = Math.floor(t * 4.2), n = Math.min(13, 4 + Math.floor(Math.max(0, t - 1.2) / 0.45));
  if (!SKY) makeSky(); const cam = { sky: SKY, x: RO + 7.5 + Math.sin(t * 0.7) * 0.5, y: RO + Math.max(7.6, 15 - t * 1.5), a: -Math.PI / 2 + Math.sin(t * 0.5) * 0.12, bob: Math.round(Math.sin(t * 6.6) * 1.5), disco: t }, list = [];
  CROWD.slice(0, n).forEach((c, i) => { const pose = i >= 4 && t - (1.2 + (i - 4) * 0.45) < 0.5 ? "cheer" : (beat + c.ph) % 2 ? "dance-a" : "dance-b"; list.push({ x: RO + c.x, y: RO + c.y, im: ART[`friend${c.f}-${pose}`], h: 0.8, z: (beat + c.ph) % 2 ? 0.05 : 0 }); });
  list.push({ x: RO + 7.5, y: RO + 1.8, im: ART[beat % 4 < 2 ? "djdesk-a" : "djdesk-b"], h: 2.3, z: 0.12 }, { x: RO + 7.5, y: RO + 5.6, im: ART.ball, h: 0.5, z: 1.45 });
  setThemeOnce(); view(g, ROOF, cam, list);
  for (let i = 0; i < 6; i++) { g.fillStyle = `hsla(${(i * 60 + beat * 40) % 360},95%,65%,.16)`; g.beginPath(); g.moveTo(CX, 40); const bx = CX + Math.sin(t * 1.3 + i * 1.05) * 150; g.lineTo(bx - 22, VH); g.lineTo(bx + 22, VH); g.fill(); }
  if (partyParts.length < 90) partyParts.push({ x: Math.random() * CW - OX, y: -4, vy: 1 + Math.random() * 2, c: `hsl(${Math.floor(Math.random() * 360)},95%,62%)` });
  for (const q of partyParts) { q.y += q.vy; if (q.y > VH) { q.y = -4; q.x = Math.random() * CW - OX; } g.fillStyle = q.c; g.fillRect(Math.round(q.x), Math.round(q.y), 2, 3); }
  label(g, "PARTY FOUND!", CX, 34, 16, beat % 2 ? "#FFE14A" : "#FF4FA3", { stroke: "#fff" });
  if (n > 4) label(g, "+1 FRIEND", CX, 64 - Math.round(((t - 1.2) % 0.45) * 30), 8, "#35C46A");
  g.fillStyle = "#14091C"; g.fillRect(-OX, VH, CW, FULL - VH); box(0, VH, W, 40, "#1B1E4B", "#5A63C8");
  label(g, "FRIENDS", 8, VH + 11, 8, "#35C46A", { align: "left" }); label(g, String(n), 8, VH + 27, 16, "#fff", { align: "left" });
  g.drawImage(ART["hero-glad"], CX - 16, VH + 4); label(g, "SCORE", W - 8, VH + 11, 8, "#FFE14A", { align: "right" }); label(g, String(end.score), W - 8, VH + 27, 16, "#fff", { align: "right" });
  if (wide) { label(g, "CAPYBARA PARTY", 8 - OX, VH + 13, 8, "#FFE14A", { align: "left" }); label(g, "CAPYSOCIAL.CLUB", 8 - OX, VH + 27, 8, "#35C46A", { align: "left" }); }
  else { label(g, "CAPYBARA PARTY", CX, VH + 62, 8, "#FFE14A"); label(g, "CAPYSOCIAL.CLUB", CX, VH + 78, 8, "#35C46A"); }
  if (t > 3) { if (Math.floor(frameN / 20) % 2) { if (wide) label(g, "PRESS SPACE", W + OX - 8, VH + 20, 8, "#B9C0FF", { align: "right" }); else label(g, touch ? "TAP TO GO ON" : "PRESS SPACE", CX, VH + 110, 8, "#B9C0FF"); } btn(-OX, 0, CW, FULL, () => { scr = "end"; }, true); }
}
let roofSet = false; function setThemeOnce() { if (!roofSet) { setTheme(LEVELS[4], 4); roofSet = true; } }

function drawTitle() {
  g.fillStyle = "#14091C"; g.fillRect(-OX, 0, CW, FULL);
  for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${(i * 53) % 360},90%,60%)`; g.fillRect((i * 67 + Math.floor(frameN / 3) * (1 + i % 3)) % CW - OX, (i * 41 + Math.floor(frameN / 2) * (1 + i % 2)) % 200, 2, 2); }
  label(g, "CAPISTEIN", CX, 54, 24, "#FFE14A", { stroke: "#FF4FA3" }); label(g, "3D", CX, 88, 32, "#FF4FA3", { stroke: "#fff" });
  g.drawImage(ART["hero-normal"], CX - 32, 112, 64, 64);
  label(g, "5 LEVELS. 5 BOSSES. 1 PARTY.", CX, 192, 8, "#fff", { maxW: 262 });
  let y = 206; const locked = tg.on && !me; // with the login on nobody plays before logging in
  if (locked) { if (initData && loginSays !== "LOGIN FAILED") label(g, "LOGGING IN...", CX, y + 10, 8, "#8A90D8", { stroke: null }); else if (initData) button("LOGIN FAILED: TRY AGAIN", CX, y, 206, () => tgLogin({ initData }), true, "#FF8A8A"); else button("LOG IN WITH TELEGRAM", CX, y, 190, askLogin, true, "#35A7F5", true); y += 24; }
  else { if (saved) { button("CONTINUE", CX, y, 150, continueRun, true, "#35C46A"); y += 26; } button(saved ? "NEW GAME" : "PLAY", CX, y, 150, startRun, !saved); y += 24; }
  DIFF.forEach((d, i) => button(d.name, CX - 62 + i * 62, y, 58, () => { diff = i; store.set("diff", i); sfx("ui"); }, false, i === diff ? "#FFE14A" : "#8A90D8")); y += 24;
  label(g, ["MORE LIVES, HALF SCORE", "THE USUAL RULES", "2 LIVES, SCORE X1.5"][diff], CX, y + 4, 8, "#8A90D8", { stroke: null, maxW: 262 }); y += 14;
  if (!tg.on) { label(g, "YOU ARE:", CX, y + 4, 8, "#8A90D8", { stroke: null }); button(NAME_A[name[0]] + " " + NAME_B[name[1]], CX, y + 12, 190, () => { name = [Math.floor(Math.random() * NAME_A.length), Math.floor(Math.random() * NAME_B.length)]; store.set("name", name); sfx("ui"); }, false, "#B9C0FF"); }
  else if (me) { label(g, "YOU ARE:", CX, y + 4, 8, "#8A90D8", { stroke: null }); if (initData) label(g, me.name, CX, y + 22, 16, "#B9C0FF", { maxW: 262 }); else { label(g, me.name, CX - 44, y + 22, 8, "#B9C0FF", { maxW: 150 }); button("LOG OUT", CX + 76, y + 12, 72, logOut, false, "#8A90D8"); } }
  else label(g, initData ? "" : loginSays || "LOG IN TO PLAY", CX, y + 16, 8, loginSays && loginSays !== "LOGGING IN..." ? "#FF8A8A" : "#8A90D8", { stroke: null, maxW: 262 });
  y += 44;
  label(g, online ? "TOP PARTY ANIMALS" : "NO SERVER: SCORES ARE NOT SAVED", CX, y, 8, "#FF8A8A", { maxW: 262 }); y += 14;
  top.slice(0, 7).forEach((r, i) => { label(g, `${i + 1}. ${r.name}${[" E", "", " H"][r.diff ?? 1]}`, 16, y, 8, "#fff", { align: "left", stroke: null }); label(g, r.score, W - 16, y, 8, r.won ? "#FFE14A" : "#B9C0FF", { align: "right", stroke: null }); y += 12; });
  if (canFs) { label(g, isFs() ? "LEAVE FULL SCREEN" : "FULL SCREEN", 6, FULL - 10, 8, "#8A90D8", { align: "left", stroke: null }); btn(0, FULL - 22, 140, 22, toggleFs); }
  else if (touch && !navigator.standalone) label(g, "FULL SCREEN: SAFARI SHARE,", CX, FULL - 38, 8, "#8A90D8", { stroke: null, maxW: 262 }), label(g, "ADD TO HOME SCREEN", CX, FULL - 26, 8, "#8A90D8", { stroke: null, maxW: 262 }); // an iPhone has no full screen for a page, only for a home screen icon
  label(g, muted ? "SOUND OFF" : "SOUND ON", W - 6, FULL - 10, 8, "#8A90D8", { align: "right", stroke: null }); btn(W - 90, FULL - 22, 90, 22, () => { muted = !muted; store.set("mute", muted); if (music) music.muted = muted; });
}
function drawEnd() {
  g.fillStyle = "#14091C"; g.fillRect(-OX, 0, CW, FULL);
  for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${(i * 53) % 360},90%,60%)`; if (end.won) g.fillRect((i * 149) % CW - OX, (i * 41 + frameN * (1 + i % 3)) % FULL, 2, 3); }
  label(g, end.won ? "PARTY FOUND!" : "GAME OVER", CX, 46, end.won ? 16 : 24, end.won ? "#FFE14A" : "#FF3B3B", { maxW: 262 });
  g.drawImage(ART[end.won ? "hero-glad" : "hero-hurt"], CX - 32, 66, 64, 64);
  label(g, end.name || who(), CX, 146, 8, "#B9C0FF"); label(g, String(end.score), CX, 172, 32, "#fff", { maxW: 262 });
  label(g, end.won ? "ALL 5 LEVELS" : `REACHED LEVEL ${end.level} OF 5`, CX, 200, 8, "#FF8A8A");
  const st = end.state; label(g, st === "sending" ? "CHECKING THE RUN..." : st === "ok" ? `PLACE ${end.rank} OF ${end.total}` : st === "offline" ? "NO SERVER: NOT SAVED" : "RUN NOT ACCEPTED", CX, 218, 8, st === "ok" ? "#35C46A" : "#8A90D8");
  let y = 234; if (st === "ok") { button(end.copied ? "LINK COPIED!" : "SHARE", CX, y, 150, share, true, "#35C46A"); y += 26; }
  button("PLAY AGAIN", CX, y, 150, startRun, st !== "ok"); y += 26; button("TITLE", CX, y, 150, () => { scr = "title"; loadTop(); }, false, "#B9C0FF"); y += 36;
  box(10, y, W - 20, 70, "#241C3A", "#FF4FA3"); label(g, "THE REAL PARTIES:", CX, y + 16, 8, "#FF4FA3"); label(g, "CAPYBARA PARTY", CX, y + 36, 16, "#FFE14A"); label(g, "CAPYSOCIAL.CLUB", CX, y + 56, 8, "#35C46A"); btn(10, y, W - 20, 70, () => window.open("https://capysocial.club/", "_blank", "noopener"));
}
async function share() {
  const url = new URL(end.url, location.href).href, text = `${end.score} points in Capistein 3D. Beat me.`;
  try { if (navigator.share && touch) { await navigator.share({ title: "Capistein 3D", text, url }); return; } await navigator.clipboard.writeText(url); end.copied = true; } catch { window.prompt("Copy the link", url); }
}

function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(0.25, (t - last) / 1000 || 0); last = t; frameN++; buttons = [];
  g.setTransform(1, 0, 0, 1, OX, 0);
  if (scr === "load") return;
  if (scr === "play") {
    if (!paused && !held) { acc += dt * fast; let n = 0; while (acc >= 1 / TPS && n < 5 * fast && scr === "play") { acc -= 1 / TPS; n++; tick(); } if (n === 5 * fast) acc = 0;
      for (const q of parts) { q.x += q.vx; q.y += q.vy; q.vy += 0.25; q.t++; } parts = parts.filter((q) => q.t < 24); for (const b of booms) b.t++; booms = booms.filter((b) => b.t < 10); if (shake > 0) shake--; }
    if (scr === "play") drawGame(paused ? 1 : clamp(acc * TPS, 0, 1));
  }
  if (scr === "party") drawParty(dt);
  if (scr === "title") drawTitle();
  if (scr === "end") drawEnd();
}

layout(); await loadArt(); makeShots();
try { tracks = (await api("music/list.json")).tracks; } catch { tracks = []; }
const q = new URLSearchParams(location.search); if (q.has("bot")) { try { const m = await import("./bot.mjs"); bot = { fn: m.botInput, mem: {} }; fast = Number(q.get("fast")) || 1; } catch { /* not a dev server */ } }
await loadTop(); tgStart(); scr = "title"; window.__game = { get s() { return s; }, get msg() { return msg && msg.text; }, get scr() { return scr; }, get run() { return run; }, get end() { return end; }, hold(v) { held = v; }, runTo(f, max = 40000) { let n = 0; while (bot && scr === "play" && !f() && n++ < max) tick(); held = true; return n; }, party() { end = { score: 12345, level: 5, won: true, state: "offline" }; partyT = 0; scr = "party"; playMusic(true); } };
requestAnimationFrame(loop);
