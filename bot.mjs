// A bot that plays the game through the same inputs a person has. It proves every level can be finished
// and gives the tests real runs to replay. It reads the game state, which a person cannot; it is a test tool only.
import { cos, sin, los, encode, ENEMY } from "./sim.js";

const open = (s, x, y, keys) => { const ch = s.grid[y] && s.grid[y][x]; return ch === "." || (ch === "=" && keys > 0); };
// steps to (gx, gy) from every tile
export function distMap(s, gx, gy, keys) {
  const d = Array.from({ length: s.h }, () => new Int32Array(s.w).fill(-1)), q = [[gx, gy]]; d[gy][gx] = 0;
  for (let i = 0; i < q.length; i++) { const [x, y] = q[i]; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay; if (open(s, nx, ny, keys) && d[ny][nx] < 0) { d[ny][nx] = d[y][x] + 1; q.push([nx, ny]); } } }
  return d;
}

export function botInput(s, mem) {
  const I = { my: 0, mx: 0, turn: 0, fire: 0, weapon: 0 };
  if (s.mode !== "play") { I.fire = s.tick % 2; return encode(I); }
  const p = s.p, c = cos(p.a), q = sin(p.a), px = Math.floor(p.x), py = Math.floor(p.y);
  const aim = (x, y) => { const dx = x - p.x, dy = y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = dx * c + dy * q, lat = dy * c - dx * q; I.turn = Math.max(-64, Math.min(64, f < 0 ? (lat > 0 ? 64 : -64) : Math.round(lat / d * 700))); return { f, lat, d }; };
  mem.t = (mem.t || 0) + 1;

  // someone to shoot
  let tg = null, td = 1e9;
  for (const e of s.ents) { if (e.hp <= 0) continue; const dx = e.x - p.x, dy = e.y - p.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 10 && d < td && los(s, p.x, p.y, e.x, e.y)) { tg = e; td = d; } }
  if (tg) {
    const boss = tg.t === "B", a = aim(tg.x, tg.y), r = boss ? 0.6 : ENEMY[tg.t].r;
    const w = s.weapons[2] && s.ammo[2] > 0 && (boss || td > 2.5) ? 2 : s.weapons[1] && s.ammo[1] > 0 ? 1 : 0;
    if (w !== s.weapon) I.weapon = w + 1;
    if (a.f > 0 && Math.abs(a.lat) < r) I.fire = 1;
    I.mx = Math.floor(mem.t / 22) % 2 ? 2 : -2;
    const far = boss ? 5 : ENEMY[tg.t].melee ? 2.2 : 4;
    if (td < far - 1) I.my = -2; else if (td > far + 2) I.my = 2;
    return encode(I);
  }

  // somewhere to go: guns, the key, food when low, then the boss, then the friend
  const locked = s.grid.some((r) => r.includes("="));
  const reach = distMap(s, px, py, p.keys);
  const near = (ts) => { let b = null, bd = 1e9; for (const it of s.items) { if (!ts.includes(it.t)) continue; const d = reach[Math.floor(it.y)][Math.floor(it.x)]; if (d >= 0 && d < bd) { b = it; bd = d; } } return b; };
  let goal = near(["G", "L"]);
  if (!goal && p.mood < s.maxMood * 0.55) goal = near(["o", "b"]);
  if (!goal && locked && p.keys === 0) goal = near(["k"]);
  if (!goal && s.weapons[1] && s.ammo[1] < 20) goal = near(["a"]);
  if (!goal) goal = s.boss && s.boss.hp > 0 ? s.boss : s.friend;
  const dm = distMap(s, Math.floor(goal.x), Math.floor(goal.y), p.keys || (locked && goal !== s.boss && goal !== s.friend ? 0 : 1));
  let nx = px, ny = py, best = dm[py][px];
  if (best < 0) { I.turn = 40; return encode(I); }
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = dm[py + ay] ? dm[py + ay][px + ax] : -1; if (v >= 0 && v < best) { best = v; nx = px + ax; ny = py + ay; } }
  const a = best === 0 || (nx === px && ny === py) ? aim(goal.x, goal.y) : aim(nx + 0.5, ny + 0.5);
  if (a.f > 0 && Math.abs(a.lat) < 0.35 + a.d * 0.3) I.my = 2;
  // stuck on a corner: step aside
  if (mem.t % 30 === 0) { mem.stuck = mem.lx !== undefined && Math.abs(p.x - mem.lx) + Math.abs(p.y - mem.ly) < 0.2 ? 12 : 0; mem.lx = p.x; mem.ly = p.y; }
  if (mem.stuck > 0) { mem.stuck--; I.mx = mem.t % 60 < 30 ? 2 : -2; I.my = 2; }
  return encode(I);
}
