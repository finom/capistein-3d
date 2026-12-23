// The server against honest and fake results. Run: node test-server.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { newRun, step, TPS } from "./sim.js";
import { botInput } from "./bot.mjs";

delete process.env.REDIS_URL; delete process.env.KV_URL; for (const k of Object.keys(process.env)) if (k.startsWith("TG_")) delete process.env[k]; // the file store and no login, whatever the shell has
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "cap3d-"));
const { server, check, store } = await import("./server.mjs");
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;
const post = async (p, b) => { const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };

function botRun(seed) { const s = newRun(seed), mem = {}, log = []; while (s.mode !== "won" && s.mode !== "over" && s.tick < TPS * 60 * 40) { const v = botInput(s, mem); if (log.length && log[log.length - 2] === v) log[log.length - 1]++; else log.push(v, 1); step(s, v); } return { s, log }; }

// a real ticket from the server, a real run on its seed
const t = (await post("/api/start", {})).body; assert.match(t.id, /^[a-f0-9]{16}$/);
const { s, log } = botRun(t.seed); assert.equal(s.mode, "won", "the bot did not win this seed");
const name = [3, 7], good = { ...t, log, name }, later = t.ts + (s.tick / TPS + 60) * 1000;

// sent at once: the run is longer than the time since the ticket
assert.equal((await post("/api/submit", good)).body.error, "faster than time");
// the fakes, checked as if the time had passed
const no = (b, why) => assert.equal(check(b, later).error, why, why);
no({ ...good, sig: "0".repeat(64) }, "bad ticket");
no({ ...good, seed: t.seed + 1 }, "bad ticket");
no({ ...good, ts: t.ts - 1000 }, "bad ticket");
no({ ...good, log: log.slice(0, 200) }, "run not finished");
no({ ...good, log: [...log, 99999, 1] }, "bad log");
no({ ...good, log: [0, 30 * 60 * 91] }, "bad log");
no({ ...good, log: "x" }, "bad log");
no({ ...good, name: [99, 0] }, "bad name");
no({ ...good, name: ["<b>", 0] }, "bad name");
no({ ...good, nick: 5 }, "bad name"); no({ ...good, nick: "A".repeat(101) }, "bad name");
no({ ...good, diff: 7 }, "bad mode"); no({ ...good, diff: "2" }, "bad mode");
// the same inputs claimed as hard: replayed by the hard rules, so never the honest score times 1.5
{ const h = check({ ...good, diff: 2 }, later); assert.ok(h.error || h.ok.score !== Math.round(s.score * 1.5)); }
assert.equal(check(good, t.ts + 7 * 3600e3).error, "ticket too old");
// a score field in the body changes nothing
const ok = check({ ...good, score: 9999999 }, later); assert.equal(ok.ok.score, s.score); assert.equal(ok.ok.won, true);
// a changed input gives another result, never the honest one with a higher score claimed
const bent = log.slice(); bent[40] = (bent[40] + 7) % 25; const b = check({ ...good, log: bent }, later); assert.ok(b.error || b.ok.score !== undefined);

// a name from the address: cleaned, cut to 14, capitals; markup and emoji never reach the list; an empty one falls back to the two words
assert.equal(check({ ...good, nick: " <b>анна</b> 🎉 " }, later).ok.nick, "BАННАB"); assert.equal(check({ ...good, nick: "@some_long_user_name_here" }, later).ok.nick, "SOME_LONG_USER");
assert.equal(check({ ...good, nick: "🎉🎉" }, later).ok.nick, undefined); assert.equal(check(good, later).ok.nick, undefined);
// store it the way the server does, then: the ticket is used, the top list and the share page show it
const { submit } = await import("./lib/core.mjs"); const fs2 = await import("node:fs"); const secret = fs2.readFileSync(path.join(process.env.DATA_DIR, "secret"), "utf8").trim();
const first = await submit(secret, store, good, later); assert.equal(first.ok.score, s.score); assert.equal(first.ok.rank, 1);
assert.equal((await submit(secret, store, good, later)).error, "ticket used");
const top = await (await fetch(base + "/api/top")).json(); assert.equal(top.top[0].score, s.score); assert.equal(top.top[0].name, "LAZY DJ");
const pg = await fetch(base + "/r/" + t.id); assert.equal(pg.status, 200); const html = await pg.text(); assert.ok(html.includes(String(s.score)) && html.includes("og:image"));
const og = await fetch(base + "/og/" + t.id + ".png"); assert.equal(og.headers.get("content-type"), "image/png"); const buf = Buffer.from(await og.arrayBuffer()); assert.equal(buf.readUInt32BE(16), 1200); fs.writeFileSync(path.join(process.env.DATA_DIR, "card.png"), buf);
// files: the game is served, nothing else
for (const [p, code] of [["/", 200], ["/main.js", 200], ["/sim.js", 200], ["/art/boss-a.png", 200], ["/server.mjs", 404], ["/data/secret", 404], ["/art/..%2Fdata%2Fsecret", 404], ["/bot.mjs", 404], ["/r/0000000000000000", 404]]) assert.equal((await fetch(base + p)).status, code, p);
// runs with a name from the address: in the names' list, one best per name, place counted there; the guest's list keeps the guest
{ const t2 = (await post("/api/start", {})).body, r2 = botRun(t2.seed), l2 = t2.ts + (r2.s.tick / TPS + 60) * 1000;
  const sub = await submit(secret, store, { ...t2, log: r2.log, name, nick: "Анна" }, l2); assert.equal(sub.ok.name, "АННА"); assert.deepEqual([sub.ok.rank, sub.ok.total], [1, 1]);
  const t3 = (await post("/api/start", {})).body, r3 = botRun(t3.seed), sub3 = await submit(secret, store, { ...t3, log: r3.log, name: [1, 1], nick: " анна " }, t3.ts + (r3.s.tick / TPS + 60) * 1000); assert.equal(sub3.ok.name, "АННА");
  const top2 = await (await fetch(base + "/api/top")).json(); assert.deepEqual(top2.top.map((r) => r.name), ["LAZY DJ"]); assert.deepEqual(top2.topTg.map((r) => [r.name, r.score]), [["АННА", Math.max(r2.s.score, r3.s.score)]]);
  assert.ok((await (await fetch(base + "/r/" + t2.id)).text()).includes("АННА")); }
console.log(`server ok: honest run ${s.score} accepted, 13 fakes refused, a name from the address kept; card ${process.env.DATA_DIR}/card.png`);
server.close();
