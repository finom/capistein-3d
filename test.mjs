// node test.mjs — the maps are sound, a bot can finish every level, a replayed run gives the same score,
// a changed run does not.   node test.mjs -v prints each level's numbers.
import assert from "node:assert/strict";
import { LEVELS } from "./levels.js";
import { newRun, step, replay, result, TPS } from "./sim.js";
import { botInput } from "./bot.mjs";

const V = process.argv.includes("-v");
// ----- maps -----
for (const [n, L] of LEVELS.entries()) {
  const m = L.map, w = m[0].length, at = (x, y) => m[y][x], find = (ch) => { const r = []; m.forEach((row, y) => [...row].forEach((c, x) => { if (c === ch) r.push([x, y]); })); return r; };
  m.forEach((row, y) => { assert.equal(row.length, w, `level ${n + 1} row ${y} is ${row.length} wide, not ${w}`); assert.ok("#%w".includes(row[0]) && "#%w=".includes(row[w - 1]) || row[w - 1] === "#", `level ${n + 1} row ${y} is open at a side`); });
  for (const ch of m[0] + m[m.length - 1]) assert.ok("#%w".includes(ch), `level ${n + 1} is open at the top or bottom`);
  for (const ch of "PBFk=") assert.equal(find(ch).length, 1, `level ${n + 1} needs exactly one ${ch}`);
  const flood = (sx, sy, door) => { const seen = new Set([sx + "," + sy]), q = [[sx, sy]]; for (let i = 0; i < q.length; i++) { const [x, y] = q[i]; for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, ch = at(nx, ny), k = nx + "," + ny; if (!seen.has(k) && !"#%w".includes(ch) && (door || ch !== "=")) { seen.add(k); q.push([nx, ny]); } } } return seen; };
  const [P] = find("P"), [B] = find("B"), [F] = find("F"), [K] = find("k"), [D] = find("=");
  const before = flood(P[0], P[1], false), all = flood(P[0], P[1], true);
  assert.ok(before.has(K.join()), `level ${n + 1}: the key is behind the door`);
  assert.ok(!before.has(B.join()) && !before.has(F.join()), `level ${n + 1}: the boss can be reached without the key`);
  assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => before.has((D[0] + ax) + "," + (D[1] + ay))), `level ${n + 1}: the door cannot be reached`);
  m.forEach((row, y) => [...row].forEach((c, x) => { if (!"#%w".includes(c)) assert.ok(all.has(x + "," + y), `level ${n + 1}: ${c} at ${x},${y} cannot be reached`); }));
}
console.log("maps ok");

// ----- a bot's run -----
function botRun(seed) {
  const s = newRun(seed), mem = {}, log = []; let lvl = 0, t0 = 0;
  for (let i = 0; i < TPS * 60 * 40 && s.mode !== "won" && s.mode !== "over"; i++) {
    const v = botInput(s, mem);
    if (log.length && log[log.length - 2] === v) log[log.length - 1]++; else log.push(v, 1);
    const mood = s.p.mood; step(s, v);
    if (V && s.ev.includes("clear")) { console.log(`  level ${lvl + 1}: ${((s.tick - t0) / TPS).toFixed(0)} s, play ${s.bonus.secs} s, mood left ${mood}, lives ${s.lives}, score ${s.score}`); lvl++; t0 = s.tick; }
    if (V && s.ev.includes("dead")) console.log(`  died on level ${s.level + 1} at ${(s.playT / TPS).toFixed(0)} s, boss ${s.boss ? s.boss.hp : "-"}`);
  }
  return { s, log };
}
let wins = 0; const runs = [];
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) { if (V) console.log("seed", seed); const r = botRun(seed); runs.push({ seed, ...r }); if (r.s.mode === "won") wins++; if (V) console.log("  →", r.s.mode, result(r.s)); }
console.log(`bot wins ${wins}/${runs.length}`);
assert.ok(wins >= 6, "the bot should finish most runs");

// ----- replays -----
for (const { seed, s, log } of runs) {
  const again = replay(seed, log); assert.deepEqual(result(again), result(s), `seed ${seed}: the replay differs`);
}
const { seed, s, log } = runs.find((r) => r.s.mode === "won");
const cut = log.slice(0, Math.floor(log.length / 4) * 2); assert.notEqual(replay(seed, cut).mode, "won", "a cut run still wins");
const other = replay(seed + 100, log); assert.ok(!(other.mode === "won" && other.score === s.score), "another seed gives the same result");
const bent = log.slice(); for (let i = Math.floor(bent.length / 6) * 2; i < Math.floor(bent.length / 3) * 2; i += 2) bent[i] = 12 + 25 * 64; // stand still for a sixth of the run assert.notDeepEqual(result(replay(seed, bent)), result(s), "a changed input changes nothing");
assert.equal(replay(seed, [999999, 5]), null, "a wrong input value is accepted");
console.log(`replays ok (a winning log is ${log.length / 2} runs of inputs, ${JSON.stringify(log).length} bytes, ${(s.tick / TPS / 60).toFixed(1)} min)`);

// ----- modes -----
{
  const { DIFF, newRun: nr } = await import("./sim.js");
  const play = (seed, diff) => { const s = nr(seed, diff), mem = {}, log = []; while (s.mode !== "won" && s.mode !== "over" && s.tick < TPS * 60 * 40) { const v = botInput(s, mem); if (log.length && log[log.length - 2] === v) log[log.length - 1]++; else log.push(v, 1); step(s, v); } return { s, log }; };
  const out = [];
  for (const d of [0, 1, 2]) { const { s, log } = play(3, d); assert.equal(s.lives <= DIFF[d].lives + 5, true); assert.deepEqual(result(replay(3, log, undefined, d)), result(s), "a mode run replays"); out.push(`${DIFF[d].name} ${s.mode} ${s.score}`); if (d !== 1) assert.notDeepEqual(result(replay(3, log, undefined, 1)), result(s), "another mode gives another result"); }
  assert.equal(nr(1, 0).lives, 5); assert.equal(nr(1, 2).lives, 2); assert.equal(nr(1, 9).diff, 1);
  console.log("modes ok:", out.join(", "));
}
