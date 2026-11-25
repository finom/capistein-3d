// The game as a fixed-step simulation: 30 steps a second, own random numbers, own sine table.
// Only + - * / and sqrt are used on fractions, so the same inputs give the same run in any browser and in Node.
// The browser and the server run this same file; the server replays a run's inputs to check its score.
import { LEVELS, EGGS } from "./levels.js";

export const TPS = 30, ANG = 4096;
const SIN = new Float64Array(ANG);
for (let i = 0; i < ANG; i++) { // a Taylor series by hand: Math.sin may differ between engines
  const k = i & 1023, quad = i >> 10, x = (quad & 1 ? 1024 - k : k) * (3.141592653589793 / 2048), x2 = x * x;
  const s = x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156))))));
  SIN[i] = quad >= 2 ? -s : s;
}
export const sin = (a) => SIN[a & 4095], cos = (a) => SIN[(a + 1024) & 4095];

// one step's input as one number
export const encode = (i) => (i.my + 2) + 5 * (i.mx + 2) + 25 * (i.turn + 64) + 3225 * (i.fire ? 1 : 0) + 6450 * i.weapon;
export const decode = (n) => ({ my: n % 5 - 2, mx: Math.floor(n / 5) % 5 - 2, turn: Math.floor(n / 25) % 129 - 64, fire: Math.floor(n / 3225) % 2, weapon: Math.floor(n / 6450) % 4 });
export const MAX_INPUT = 6450 * 4;

export const ENEMY = {
  l: { hp: 30, sp: 0.035, r: 0.35, melee: 8, rate: 30, pts: 100 },
  c: { hp: 20, sp: 0.068, r: 0.3, melee: 6, rate: 24, pts: 120 },
  m: { hp: 15, sp: 0.05, r: 0.3, shoot: { rate: 62, sp: 0.13, dmg: 7, range: 7, n: 1 }, keep: 2.5, pts: 150 },
  p: { hp: 50, sp: 0, r: 0.4, shoot: { rate: 48, sp: 0.15, dmg: 9, range: 9, n: 1 }, pts: 200 },
  v: { hp: 25, sp: 0.045, r: 0.32, melee: 5, rate: 20, hold: 3.5, pts: 180 }, // a video call: while it sees the player from close, the player walks slower
  t: { hp: 35, sp: 0.03, r: 0.35, shoot: { rate: 78, sp: 0.12, dmg: 6, range: 7, n: 3 }, keep: 3.5, pts: 250 },
};
// easy, normal, hard: damage taken, enemy and boss health, lives at the start, and what the final score is multiplied by
export const DIFF = [
  { name: "EASY", dmg: 0.5, hp: 0.75, lives: 5, score: 0.5 },
  { name: "NORMAL", dmg: 1, hp: 1, lives: 3, score: 1 },
  { name: "HARD", dmg: 1.5, hp: 1.25, lives: 2, score: 1.5 },
];
export const LEVEL_UP = 0.08; // enemy health and every hit on the player grow by this much a level
export const BOSS_HP = [0, 520, 400, 640, 760, 1000]; // by kind: the alarm (2) is the first boss, the meeting (1) the second
export const WEAPON = [
  { name: "CONFETTI CANNON", cool: 12, dmg: 20 },
  { name: "BALLOON BLASTER", cool: 4, dmg: 9 },
  { name: "DISCO LAUNCHER", cool: 30, dmg: 90 },
];
const SOLID = { "#": 1, "%": 1, "w": 1, "=": 1 };

function rnd(s) { // mulberry32 on whole numbers
  s.rng = (s.rng + 0x6D2B79F5) | 0; let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newRun(seed, diff = 1) {
  if (!DIFF[diff]) diff = 1;
  const s = { seed, diff, rng: seed | 0, tick: 0, level: 0, lives: DIFF[diff].lives, score: 0, weapons: [true, false, false], ammo: [0, 0, 0], weapon: 0, perks: 0, maxMood: 100, hits: 0, kills: 0, deaths: 0, ev: [], mode: "intro", modeT: 0 };
  loadLevel(s); return s;
}

function loadLevel(s) {
  const L = LEVELS[s.level], hpOf = (n) => Math.round(n * DIFF[s.diff].hp), foeHp = (n) => hpOf(n * (1 + LEVEL_UP * s.level)); // every level the same enemy is a bit tougher
  s.snap = { score: s.score, weapons: s.weapons.slice(), ammo: s.ammo.slice(), weapon: s.weapon };
  s.w = L.map[0].length; s.h = L.map.length; s.grid = L.map.map((r) => r.split(""));
  s.ents = []; s.items = []; s.shots = []; s.spots = []; s.boss = null; s.friend = null; s.playT = 0; s.cool = 0; s.fireT = 99; s.bossOn = false; s.doorT = 0; s.held = 0; s.eggT = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const ch = s.grid[y][x], cx = x + 0.5, cy = y + 0.5;
    if (SOLID[ch] || ch === ".") continue;
    s.grid[y][x] = ".";
    if (ch === "P") s.p = { x: cx, y: cy, a: L.dir, mood: s.maxMood, keys: 0, hurt: 0 };
    else if (ENEMY[ch]) s.ents.push({ t: ch, x: cx, y: cy, hp: foeHp(ENEMY[ch].hp), cd: 20 + Math.floor(rnd(s) * 30), awake: false, atk: 0, hit: 0 });
    else if (ch === "B") { s.boss = { t: "B", kind: L.kind, x: cx, y: cy, hx: cx, hy: cy, hp: hpOf(BOSS_HP[L.kind]), max: hpOf(BOSS_HP[L.kind]), cd: 40, awake: false, atk: 0, hit: 0, st: 0, stT: 0, vx: 0, vy: 0, dir: 1, calls: 0, struck: false }; s.ents.push(s.boss); }
    else if (ch === "F") s.friend = { x: cx, y: cy };
    else if (ch === "T") s.spots.push({ x: cx, y: cy });
    else s.items.push({ t: ch, x: cx, y: cy });
  }
}

export const solid = (s, x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return tx < 0 || ty < 0 || tx >= s.w || ty >= s.h || SOLID[s.grid[ty][tx]] === 1; };
function free(s, x, y, r) { return !solid(s, x - r, y - r) && !solid(s, x + r, y - r) && !solid(s, x - r, y + r) && !solid(s, x + r, y + r); }
function move(s, o, dx, dy, r) { let m = false; if (free(s, o.x + dx, o.y, r)) { o.x += dx; m = true; } if (free(s, o.x, o.y + dy, r)) { o.y += dy; m = true; } return m; }
export function los(s, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy), n = Math.floor(d / 0.2) + 1;
  for (let i = 1; i < n; i++) if (solid(s, x0 + dx * i / n, y0 + dy * i / n)) return false;
  return true;
}

function hurt(s, dmg) {
  const p = s.p; if (s.mode !== "play") return;
  p.mood -= Math.max(1, Math.round(dmg * DIFF[s.diff].dmg * (1 + LEVEL_UP * s.level))); p.hurt = 10; s.ev.push("ouch");
  if (p.mood <= 0) { p.mood = 0; s.lives--; s.deaths++; s.mode = "dead"; s.modeT = 0; s.ev.push("dead"); }
}
// The DJ's photo throws a record back when it is shot: (x0, y0) is the last point before the wall, (x1, y1) the first one inside it.
function egg(s, x0, y0, x1, y1) {
  const E = EGGS[s.level], tx = Math.floor(x1), ty = Math.floor(y1), px = Math.floor(x0), py = Math.floor(y0);
  if (!E || s.eggT > 0 || tx !== E[0] || ty !== E[1]) return;
  const face = py === ty ? (px > tx ? "E" : px < tx ? "W" : "") : px === tx ? (py > ty ? "S" : "N") : "";
  if (face !== E[2]) return;
  const ox = tx + 0.5 + (face === "E" ? 0.7 : face === "W" ? -0.7 : 0), oy = ty + 0.5 + (face === "S" ? 0.7 : face === "N" ? -0.7 : 0);
  const dx = s.p.x - ox, dy = s.p.y - oy, d = Math.sqrt(dx * dx + dy * dy) || 1;
  s.eggT = 60; shot(s, ox, oy, dx / d, dy / d, 0.12, 10, "record"); s.ev.push("egg");
}
function wall(s, x, y, c, q) { // where a straight shot from (x, y) meets a wall
  let px = x, py = y;
  for (let i = 1; i < 400; i++) { const nx = x + c * i * 0.05, ny = y + q * i * 0.05; if (solid(s, nx, ny)) return { x0: px, y0: py, x1: nx, y1: ny, d: i * 0.05 }; px = nx; py = ny; }
  return null;
}
function shot(s, x, y, ux, uy, sp, dmg, kind) { s.shots.push({ x, y, vx: ux * sp, vy: uy * sp, dmg, kind, life: 200 }); }
// a fan of n shots around the aim, st table steps apart
function fan(s, e, n, st, sp, dmg, kind, skip = -1) {
  const dx = s.p.x - e.x, dy = s.p.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
  for (let i = 0; i < n; i++) { if (i === skip) continue; const a = Math.round((i - (n - 1) / 2) * st), c = cos(a), q = sin(a); shot(s, e.x, e.y, ux * c - uy * q, ux * q + uy * c, sp, dmg, kind); }
  e.atk = 12; s.ev.push("eshoot");
}
function damage(s, e, dmg) {
  if (e.hp <= 0) return;
  s.hits++; if ((s.perks & 4) && s.hits % 5 === 0) dmg *= 2;
  if (e.t === "B" && !s.bossOn) { s.bossOn = true; s.ev.push("boss"); } // a boss hit from far away wakes up too
  e.hp -= dmg; e.hit = 6; e.awake = true;
  if (e.hp > 0) { s.ev.push("hit"); return; }
  s.kills++;
  if (e.t === "B") { s.score += 1000 * (s.level + 1); s.ev.push("bossdead"); s.shots = s.shots.filter((b) => b.kind === "disco"); for (const o of s.ents) if (o !== e && o.hp > 0) { o.hp = 0; o.die = 12; } }
  else { s.score += ENEMY[e.t].pts; s.ev.push("kill"); }
  e.die = 12;
}

function fire(s, w) {
  const p = s.p, W = WEAPON[w]; s.cool = W.cool; s.fireT = 0; if (w > 0) s.ammo[w]--;
  s.ev.push("fire" + w);
  const c = cos(p.a), q = sin(p.a);
  if (w === 2) { shot(s, p.x + c * 0.3, p.y + q * 0.3, c, q, 0.35, W.dmg, "disco"); return; }
  let best = null, bf = 1e9;
  for (const e of s.ents) {
    if (e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y, f = dx * c + dy * q, lat = dy * c - dx * q, r = (e.t === "B" ? 0.6 : ENEMY[e.t].r) + 0.12;
    if (f > 0.1 && f < bf && lat < r && lat > -r && los(s, p.x, p.y, e.x, e.y)) { best = e; bf = f; }
  }
  const hit = wall(s, p.x, p.y, c, q);
  if (best) damage(s, best, W.dmg); else if (hit) egg(s, hit.x0, hit.y0, hit.x1, hit.y1);
}

function stepBoss(s, b, d, see) {
  const p = s.p, k = b.kind, low = b.hp * 2 < b.max, ux = (p.x - b.x) / (d || 1), uy = (p.y - b.y) / (d || 1);
  b.cd--; b.stT++;
  if (k === 1) { // walks, throws slides
    if (d > 3) move(s, b, ux * 0.03, uy * 0.03, 0.4);
    if (b.cd <= 0 && see) { if (low) fan(s, b, 3, 110, 0.15, 10, "slide"); else fan(s, b, 1, 0, 0.15, 10, "slide"); b.cd = low ? 44 : 52; }
  } else if (k === 2 || (k === 5 && low && b.st > 0)) { // rest, wind up, dash
    if (b.st === 0 && b.stT > (k === 2 ? 44 : 1)) { b.st = 1; b.stT = 0; s.ev.push("wind"); }
    else if (b.st === 1 && b.stT > 15) { b.st = 2; b.stT = 0; b.vx = ux * 0.16; b.vy = uy * 0.16; b.struck = false; s.ev.push("dash"); }
    else if (b.st === 2) { const m = move(s, b, b.vx, b.vy, 0.4); if (!b.struck && d < 0.9) { b.struck = true; hurt(s, 16); } if (b.stT > 28 || !m) { b.st = 0; b.stT = 0; } }
    if (k === 2) { const need = b.hp * 3 < b.max ? 2 : b.hp * 3 < b.max * 2 ? 1 : 0; if (b.calls < need) { b.calls++; call(s, b, "c"); call(s, b, "c"); } }
  } else if (k === 3) { // slides side to side, rows of cells with one gap
    if (!move(s, b, b.dir * 0.05, 0, 0.4) || b.x - b.hx > 5 || b.hx - b.x > 5) b.dir = -b.dir;
    if (b.cd <= 0 && see) { fan(s, b, 7, 150, 0.12, 9, "cell", Math.floor(rnd(s) * 7)); b.cd = low ? 50 : 70; }
  } else if (k === 4) { // jumps between spots, rings all around, aimed shots between
    if (b.stT > 110 && s.spots.length) { const t = s.spots[Math.floor(rnd(s) * s.spots.length)]; b.x = t.x; b.y = t.y; b.stT = 0; b.st = 1; s.ev.push("warp"); }
    if (b.st === 1 && b.stT === 20) { b.st = 0; for (let i = 0; i < 10; i++) shot(s, b.x, b.y, cos(i * 410 + 200), sin(i * 410 + 200), 0.11, 8, "ring"); b.atk = 12; s.ev.push("eshoot"); }
    if (b.cd <= 0 && see) { fan(s, b, low ? 3 : 1, 120, 0.13, 8, "ring"); b.cd = 42; }
  }
  if (k === 5) { // aimed emails, calls help; under half health also dashes
    if (!(low && b.st > 0)) {
      if (d > 4) move(s, b, ux * 0.035, uy * 0.035, 0.4);
      if (b.cd <= 0 && see) { fan(s, b, low ? 3 : 1, 110, 0.17, 10, "mail"); b.cd = low ? 30 : 36; }
      if (low && b.stT > 150) { b.st = 1; b.stT = 0; s.ev.push("wind"); }
    }
    if (s.tick % 240 === 0 && s.ents.length < 14) call(s, b, "m");
  }
}
function call(s, b, t) {
  for (let i = 0; i < 8; i++) { const a = Math.floor(rnd(s) * ANG), x = b.x + cos(a) * 1.2, y = b.y + sin(a) * 1.2; if (free(s, x, y, 0.3)) { s.ents.push({ t, x, y, hp: ENEMY[t].hp, cd: 30, awake: true, atk: 0, hit: 0 }); s.ev.push("call"); return; } }
}

// one step of the run; inp is a number from encode()
export function step(s, inp) {
  s.ev.length = 0;
  if (s.mode === "over" || s.mode === "won") return;
  const I = decode(inp), p = s.p; s.tick++; s.modeT++;
  if (s.mode === "intro") { if (s.modeT > 20 && I.fire) { s.mode = "play"; s.modeT = 0; s.cool = 8; s.ev.push("go"); } return; }
  if (s.mode === "dead") {
    if (s.modeT > 60) {
      if (s.lives <= 0) { s.score = Math.round(s.score * DIFF[s.diff].score); s.mode = "over"; s.ev.push("over"); return; }
      s.score = s.snap.score; s.weapons = s.snap.weapons.slice(); s.ammo = s.snap.ammo.slice(); s.weapon = s.snap.weapon;
      loadLevel(s); s.mode = "intro"; s.modeT = 0;
    }
    return;
  }
  if (s.mode === "clear") {
    if (s.modeT > 30 && I.fire) {
      if (s.level === LEVELS.length - 1) { s.score = Math.round((s.score + s.lives * 1500) * DIFF[s.diff].score); s.mode = "won"; s.ev.push("won"); return; }
      s.level++; loadLevel(s); s.mode = "intro"; s.modeT = 0;
    }
    return;
  }
  // ----- play -----
  s.playT++;
  if (p.hurt > 0) p.hurt--;
  if ((s.perks & 2) && s.playT % 90 === 0 && p.mood < s.maxMood) p.mood++;
  p.a = (p.a + I.turn) & 4095;
  const c = cos(p.a), q = sin(p.a), sp = ((s.perks & 8) ? 0.095 : 0.085) * (s.held > 0 ? 0.55 : 1), f = I.my * 0.5 * sp, st = I.mx * 0.5 * sp * 0.8;
  if (f !== 0 || st !== 0) move(s, p, c * f - q * st, q * f + c * st, 0.22);
  if (I.weapon > 0 && s.weapons[I.weapon - 1]) s.weapon = I.weapon - 1;
  if (s.weapon > 0 && s.ammo[s.weapon] <= 0) s.weapon = 0;
  if (s.held > 0) s.held--;
  if (s.eggT > 0) s.eggT--;
  if (s.cool > 0) s.cool--; s.fireT++;
  if (I.fire && s.cool <= 0) fire(s, s.weapon);

  // the locked door
  if (p.keys > 0) for (let y = Math.floor(p.y) - 1; y <= Math.floor(p.y) + 1; y++) for (let x = Math.floor(p.x) - 1; x <= Math.floor(p.x) + 1; x++) {
    if (y >= 0 && x >= 0 && y < s.h && x < s.w && s.grid[y][x] === "=" && (x === Math.floor(p.x) || y === Math.floor(p.y))) { s.grid[y][x] = "."; p.keys--; s.ev.push("door"); }
  }
  // pickups
  for (let i = s.items.length - 1; i >= 0; i--) {
    const it = s.items[i], dx = it.x - p.x, dy = it.y - p.y; if (dx * dx + dy * dy > 0.3) continue;
    let ok = true;
    if (it.t === "o" || it.t === "b") { if (p.mood >= s.maxMood) ok = false; else p.mood = Math.min(s.maxMood, p.mood + (it.t === "o" ? 15 : 40)); }
    else if (it.t === "a") s.ammo[1] = Math.min(200, s.ammo[1] + 25);
    else if (it.t === "s") s.ammo[2] = Math.min(12, s.ammo[2] + 2);
    else if (it.t === "k") p.keys++;
    else if (it.t === "u") s.lives++;
    else if (it.t === "G") { s.weapons[1] = true; s.ammo[1] += 40; s.weapon = 1; }
    else if (it.t === "L") { s.weapons[2] = true; s.ammo[2] += 3; s.weapon = 2; }
    if (ok) { s.items.splice(i, 1); s.score += 10; s.ev.push("pick:" + it.t); }
  }
  // enemies
  for (let i = s.ents.length - 1; i >= 0; i--) {
    const e = s.ents[i];
    if (e.hp <= 0) { if (--e.die <= 0) { if (e === s.boss) s.bossOn = false; s.ents.splice(i, 1); } continue; }
    if (e.atk > 0) e.atk--; if (e.hit > 0) e.hit--;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy), see = d < 11 && los(s, e.x, e.y, p.x, p.y);
    if (!e.awake) { if (see && d < (e.t === "B" ? 9 : 10)) { e.awake = true; if (e.t === "B") { s.bossOn = true; s.ev.push("boss"); } else s.ev.push("wake:" + e.t); } else continue; }
    if (e.t === "B") { stepBoss(s, e, d, see); if (s.mode !== "play") return; continue; }
    const D = ENEMY[e.t]; e.cd--;
    if (D.hold && see && d < D.hold) { if (s.held === 0) s.ev.push("held"); s.held = 8; }
    if (D.sp > 0 && d > 0.01) {
      if (D.keep && see && d < D.keep) move(s, e, -dx / d * D.sp * 0.6, -dy / d * D.sp * 0.6, 0.25);
      else if (!(D.keep && see && d < D.keep + 1) && d > 0.6) move(s, e, dx / d * D.sp, dy / d * D.sp, 0.25);
    }
    if (D.melee && d < 0.75 && e.cd <= 0) { e.cd = D.rate; e.atk = 8; hurt(s, D.melee); if (s.mode !== "play") return; }
    if (D.shoot && e.cd <= 0 && see && d < D.shoot.range) { e.cd = D.shoot.rate; fan(s, e, D.shoot.n, 130, D.shoot.sp, D.shoot.dmg, e.t === "p" ? "paper" : e.t === "t" ? "ring" : "mail"); }
  }
  // shots
  for (let i = s.shots.length - 1; i >= 0; i--) {
    const b = s.shots[i]; if (!b) continue; b.x += b.vx; b.y += b.vy; b.life--;
    let gone = b.life <= 0 || solid(s, b.x, b.y);
    if (b.kind === "disco") {
      if (!gone) for (const e of s.ents) { if (e.hp > 0) { const dx = e.x - b.x, dy = e.y - b.y; if (dx * dx + dy * dy < 0.36) { gone = true; break; } } }
      if (gone && solid(s, b.x, b.y)) egg(s, b.x - b.vx, b.y - b.vy, b.x, b.y);
      if (gone) { s.ev.push("boom:" + b.x.toFixed(2) + ":" + b.y.toFixed(2)); for (const e of s.ents.slice()) { if (e.hp <= 0) continue; const dx = e.x - b.x, dy = e.y - b.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 2.2) damage(s, e, Math.round(b.dmg * (1 - d / 2.6))); } }
    } else if (!gone) { const dx = p.x - b.x, dy = p.y - b.y; if (dx * dx + dy * dy < 0.09) { gone = true; if (b.kind === "record") { p.mood = Math.max(1, p.mood - b.dmg); p.hurt = 10; s.ev.push("ouch"); } else hurt(s, b.dmg); } }
    if (gone) { const at = s.shots.indexOf(b); if (at >= 0) s.shots.splice(at, 1); }
    if (s.mode !== "play") return;
  }
  // the friend behind the boss
  if (s.friend && (!s.boss || s.boss.hp <= 0)) {
    const dx = s.friend.x - p.x, dy = s.friend.y - p.y;
    if (dx * dx + dy * dy < 0.5) {
      const L = LEVELS[s.level], secs = Math.floor(s.playT / TPS);
      s.bonus = { clear: 500 * (s.level + 1), time: Math.max(0, L.par - secs) * 10, mood: p.mood * 5, secs };
      s.score += s.bonus.clear + s.bonus.time + s.bonus.mood;
      if (s.level === 0) { s.perks |= 1; s.maxMood = 125; } else if (s.level < 4) s.perks |= 1 << s.level;
      s.mode = "clear"; s.modeT = 0; s.ev.push("clear");
    }
  }
}

// plays a whole list of inputs: [value, count, value, count, …]
export function replay(seed, log, maxTicks = 30 * 60 * 90, diff = 1) {
  const s = newRun(seed, diff); let n = 0;
  for (let i = 0; i + 1 < log.length; i += 2) {
    const v = log[i], k = log[i + 1];
    if (!Number.isInteger(v) || !Number.isInteger(k) || v < 0 || v >= MAX_INPUT || k < 1) return null;
    n += k; if (n > maxTicks) return null;
    for (let j = 0; j < k; j++) { step(s, v); if (s.mode === "over" || s.mode === "won") break; }
  }
  return s;
}
export const result = (s) => ({ score: s.score, diff: s.diff, level: s.level + 1, won: s.mode === "won", done: s.mode === "won" || s.mode === "over", ticks: s.tick, kills: s.kills, deaths: s.deaths, lives: s.lives });
