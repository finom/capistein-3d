// The Telegram login against real and forged proofs, with keys made here in place of Telegram's.
// With REDIS_URL set the Redis store is tested too. Run: node test-tg.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { tgConf, verifyInitData, verifyIdToken, login, makeSession, readSession, shownName } from "./lib/tg.mjs";
import { ranked, topOf, placeOf, shown, cardName, card, page } from "./lib/core.mjs";

const now = Date.UTC(2026, 10, 26), BOT = "7654321098", SECRET = "s".repeat(64);
// Telegram's side, played by us: an Ed25519 key for Mini App data, an RSA and an EC key for id_tokens
const ed = crypto.generateKeyPairSync("ed25519"), rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), ec = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwks = JSON.stringify({ keys: [{ ...rsa.publicKey.export({ format: "jwk" }), kid: "r1", alg: "RS256" }, { ...ec.publicKey.export({ format: "jwk" }), kid: "e1", alg: "ES256" }] });
const conf = tgConf({ TG_BOT_ID: BOT, TG_APP_LINK: "https://t.me/SomeBot/game", TG_PUBLIC_KEY: ed.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"), TG_JWKS: jwks });
assert.equal(conf.on, true); assert.equal(tgConf({}).on, false); assert.equal(tgConf({ TG_BOT_ID: "12:AAtoken" }).on, false, "a token in place of the number is refused");

function initData(user, { bot = BOT, at = now / 1000, key = ed.privateKey, extra = {} } = {}) {
  const f = { auth_date: String(at), query_id: "AAH", user: JSON.stringify(user), ...extra };
  const dcs = `${bot}:WebAppData\n` + Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join("\n");
  return new URLSearchParams({ ...f, signature: crypto.sign(null, Buffer.from(dcs), key).toString("base64url"), hash: "0".repeat(64) }).toString();
}
const anna = { id: 111222333, first_name: "Анна 🎉", username: "anna_k" };
// honest Mini App data
assert.deepEqual(verifyInitData(initData(anna), conf, now), { id: 111222333, name: "АННА" });
// forged: a changed user, another bot's data, a stranger's key, old data, no signature, junk
const good = initData(anna);
assert.equal(verifyInitData(good.replace("111222333", "111222334"), conf, now), null, "changed id");
assert.equal(verifyInitData(good.replace(encodeURIComponent("Анна"), "Boss"), conf, now), null, "changed name");
assert.equal(verifyInitData(initData(anna, { bot: "999999999" }), conf, now), null, "another bot");
assert.equal(verifyInitData(initData(anna, { key: crypto.generateKeyPairSync("ed25519").privateKey }), conf, now), null, "not Telegram's key");
assert.equal(verifyInitData(initData(anna, { at: now / 1000 - 25 * 3600 }), conf, now), null, "old data");
assert.equal(verifyInitData(good.replace(/signature=[^&]+&?/, ""), conf, now), null, "no signature");
assert.equal(verifyInitData(good + "&is_premium=true", conf, now), null, "an added field");
for (const junk of ["", "x", null, 5, "signature=" + "A".repeat(86), "a".repeat(5000)]) assert.equal(verifyInitData(junk, conf, now), null);
// the real production key is the default and refuses our test data
assert.equal(verifyInitData(good, tgConf({ TG_BOT_ID: BOT }), now), null);

function idToken(claims, { alg = "RS256", kid = "r1", key = rsa.privateKey } = {}) {
  const h = Buffer.from(JSON.stringify({ alg, kid, typ: "JWT" })).toString("base64url"), b = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sig = alg === "none" ? "" : crypto.sign("sha256", Buffer.from(h + "." + b), alg === "ES256" ? { key, dsaEncoding: "ieee-p1363" } : key).toString("base64url");
  return `${h}.${b}.${sig}`;
}
const claims = { iss: "https://oauth.telegram.org", aud: BOT, sub: "1234123412341234123", iat: now / 1000 - 5, exp: now / 1000 + 3600, id: 987654321, name: "John Doe", given_name: "John", preferred_username: "johndoe" };
assert.deepEqual(await verifyIdToken(idToken(claims), conf, now), { id: 987654321, name: "JOHN" });
assert.deepEqual(await verifyIdToken(idToken(claims, { alg: "ES256", kid: "e1", key: ec.privateKey }), conf, now), { id: 987654321, name: "JOHN" });
const bad = async (t, why) => assert.equal(await verifyIdToken(t, conf, now), null, why);
await bad(idToken({ ...claims, aud: "111111111" }), "another bot");
await bad(idToken({ ...claims, iss: "https://evil.example" }), "another issuer");
await bad(idToken({ ...claims, exp: now / 1000 - 1 }), "expired");
await bad(idToken(claims, { alg: "none" }), "no signature");
await bad(idToken(claims, { key: crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey }), "not Telegram's key");
await bad(idToken(claims, { kid: "zz" }), "unknown key");
await bad(idToken(claims, { alg: "ES256", kid: "r1", key: ec.privateKey }), "key of another kind");
{ const t = idToken(claims).split("."); t[1] = Buffer.from(JSON.stringify({ ...claims, id: 1 })).toString("base64url"); await bad(t.join("."), "changed body"); }
await bad(idToken({ ...claims, id: undefined }), "no id"); await bad("a.b", "junk"); await bad(null, "junk");
// HS256 signed with the public key as the secret: the classic trick
{ const h = Buffer.from(JSON.stringify({ alg: "HS256", kid: "r1" })).toString("base64url"), b = Buffer.from(JSON.stringify(claims)).toString("base64url"); await bad(`${h}.${b}.${crypto.createHmac("sha256", rsa.publicKey.export({ format: "pem", type: "spki" })).update(h + "." + b).digest("base64url")}`, "HS256"); }

// login gives a session; the session is ours alone
const l1 = await login(SECRET, conf, { initData: good }, now); assert.equal(l1.ok.name, "АННА");
const l2 = await login(SECRET, conf, { idToken: idToken(claims) }, now); assert.equal(l2.ok.name, "JOHN");
assert.equal((await login(SECRET, conf, { initData: good.replace("111222333", "5") }, now)).error, "bad login");
assert.equal((await login(SECRET, conf, {}, now)).error, "bad login");
assert.equal((await login(SECRET, tgConf({}), { initData: good }, now)).error, "login is off");
assert.deepEqual(readSession(SECRET, l1.ok.session, now), { id: 111222333, name: "АННА" });
assert.equal(readSession(SECRET, l1.ok.session, now + 31 * 864e5), null, "a session ends");
assert.equal(readSession("t".repeat(64), l1.ok.session, now), null, "another server's session");
{ const [b, s] = l1.ok.session.split("."), forged = Buffer.from(JSON.stringify({ i: 1, n: "BOSS", e: now + 1e9 })).toString("base64url"); assert.equal(readSession(SECRET, forged + "." + s, now), null, "a changed session"); assert.equal(readSession(SECRET, b, now), null); }
for (const junk of [undefined, null, 5, "", "a.b", {}]) assert.equal(readSession(SECRET, junk, now), null);

// names
assert.equal(shownName("  <b>Вася</b>  "), "BВАСЯB"); assert.equal(shownName("😀", "ok_user"), "OK_USER"); assert.equal(shownName("", null), "PLAYER"); assert.equal(shownName("a".repeat(40)).length, 14);
assert.equal(cardName("Щука Ёж"), "SCHUKA EZH"); assert.equal(cardName("مرحبا"), "PLAYER");

// a name from the address, with the login on and no session: a guest's result under that name
assert.equal(shown({ name: [3, 7], nick: "АННА" }), "АННА"); assert.equal(shown({ name: [3, 7], nick: "X", tg: { id: 1, name: "JOHN" } }), "JOHN"); assert.equal(shown({ name: [3, 7] }), "LAZY DJ");
{ const N = (id, score, nick) => ({ id: id.padEnd(16, "0"), name: [3, 7], score, level: 2, won: false, diff: 1, secs: 60, at: 1, nick }), l = [N("a", 5, "АННА"), N("b", 9, "АННА"), N("c", 7, "JOHN"), { ...N("d", 8), nick: undefined }, { ...N("e", 6), nick: undefined, tg: { id: 1, name: "АННА" } }];
  assert.deepEqual(ranked(l, true).map((r) => r.id[0]), ["b", "c", "e"], "a name is one player; a Telegram player of the same name is another"); assert.deepEqual(ranked(l).map((r) => r.id[0]), ["d"]); }
// two lists: Telegram players with one best result each, and guests with every result
const R = (id, score, x = {}) => ({ id: id.padEnd(16, "0"), name: [3, 7], score, level: 2, won: false, diff: 1, secs: 60, at: now + score, ...x });
const all = [R("a", 500, { tg: { id: 1, name: "АННА" } }), R("b", 900, { tg: { id: 1, name: "АННА" } }), R("d", 600), R("e", 100, { tg: { id: 2, name: "JOHN" } })];
all.push(R("f", 50));
assert.deepEqual(ranked(all, true).map((r) => r.id[0]), ["b", "e"]); assert.deepEqual(ranked(all).map((r) => r.id[0]), ["d", "f"]);
assert.deepEqual(topOf(all, true).map((r) => r.name), ["АННА", "JOHN"]); assert.deepEqual(topOf(all).map((r) => r.name), ["LAZY DJ", "LAZY DJ"]);
assert.deepEqual(placeOf(ranked(all, true), all[1]), { rank: 1, total: 2 }); assert.deepEqual(placeOf(ranked(all, true), all[0]), { rank: 2, total: 3 }, "a not-best run sees where it would stand"); assert.deepEqual(placeOf(ranked(all), all[4]), { rank: 2, total: 2 });
assert.ok(page(all[0], "https://x", 1, 3).includes("АННА")); assert.ok(!page(R("z", 1, { tg: { id: 3, name: "<B>" } }), "https://x", 1, 1).includes("<B>")); assert.equal(card(all[0]).readUInt32BE(16), 1200);

let redisNote = "Redis store not tested (no local REDIS_URL)";
// only ever a Redis on this machine: this part deletes every cap3d key
const testRedis = /^redis:\/\/(127\.0\.0\.1|localhost)[:/]/.test(process.env.REDIS_URL || "") ? process.env.REDIS_URL : null; delete process.env.REDIS_URL; delete process.env.KV_URL;
if (testRedis) {
  process.env.REDIS_URL = testRedis;
  const { store } = await import("./lib/redis-store.mjs"), { createClient } = await import("redis");
  const c = createClient({ url: testRedis }); await c.connect(); for (const k of await c.keys("cap3d:*")) await c.del(k);
  assert.equal(await store.claim("a".repeat(16)), true); assert.equal(await store.claim("a".repeat(16)), false, "a ticket counts once");
  assert.ok((await c.ttl("cap3d:used:" + "a".repeat(16))) > 0);
  for (const r of all) await store.save(r);
  assert.deepEqual(await store.find(all[0].id), all[0]); assert.equal(await store.find("f".repeat(16)), null);
  assert.deepEqual((await store.all()).map((r) => r.id).sort(), all.map((r) => r.id).sort());
  assert.equal(await c.ttl("cap3d:res:" + all[0].id), -1, "a result never expires");
  for (const k of await c.keys("cap3d:*")) await c.del(k); await c.close(); await store.close(); delete process.env.REDIS_URL; redisNote = "Redis store ok";
}
// the whole way through the local server: log in, play, send the run with the session, see the real name in the top list
{
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const { newRun, step, TPS } = await import("./sim.js"), { botInput } = await import("./bot.mjs"), { submit } = await import("./lib/core.mjs");
  Object.assign(process.env, { DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "cap3d-tg-")), TG_BOT_ID: BOT, TG_APP_LINK: "https://t.me/SomeBot/game", TG_PUBLIC_KEY: conf.key, TG_JWKS: jwks });
  const { server, store, SECRET_FOR_TESTS: sec } = await import("./server.mjs"); await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`, post = async (p, b) => { const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const fresh = (u) => initData(u, { at: Math.floor(Date.now() / 1000) });
  assert.deepEqual((await (await fetch(base + "/api/top")).json()).tg, { on: true, botId: BOT, link: "https://t.me/SomeBot/game" });
  const li = await post("/api/login", { initData: fresh(anna) }); assert.equal(li.status, 200); assert.equal(li.body.name, "АННА");
  assert.equal((await post("/api/login", { initData: fresh(anna).replace("111222333", "9") })).status, 400);
  assert.equal((await post("/api/login", { idToken: idToken({ ...claims, iat: Date.now() / 1000, exp: Date.now() / 1000 + 600 }) })).body.name, "JOHN");
  const play = async (extra) => { let t, run; for (let i = 0; i < 6; i++) { t = (await post("/api/start", {})).body; const s = newRun(t.seed), mem = {}, log = []; while (s.mode !== "won" && s.mode !== "over" && s.tick < TPS * 60 * 40) { const v = botInput(s, mem); if (log.length && log[log.length - 2] === v) log[log.length - 1]++; else log.push(v, 1); step(s, v); } run = { s, log }; if (s.mode === "won") break; } return submit(sec, store, { ...t, log: run.log, name: [3, 7], ...extra }, t.ts + (run.s.tick / TPS + 60) * 1000, true); };
  const a = await play({ session: li.body.session }); assert.equal(a.ok.name, "АННА"); assert.equal(a.ok.rank, 1);
  const gst = await play({}); assert.equal(gst.ok.name, "LAZY DJ", "no session: a guest"); assert.equal(gst.ok.rank, 1, "first in the guests' list"); assert.equal(gst.ok.total, 1);
  assert.equal((await play({ session: li.body.session.slice(0, -2) + "xx" })).error, "log in again", "a broken session is refused, not turned into a guest");
  const top = await (await fetch(base + "/api/top")).json(); assert.deepEqual(top.topTg.map((r) => r.name), ["АННА"]); assert.deepEqual(top.top.map((r) => r.name), ["LAZY DJ"]);
  assert.ok((await (await fetch(base + "/" + gst.ok.url)).text()).includes("PLACE 1 OF 1"));
  const html = await (await fetch(base + "/" + a.ok.url)).text(); assert.ok(html.includes("АННА") && html.includes("PLACE 1 OF 1"));
  assert.equal((await fetch(base + "/fonts/ps2p-cyrillic.woff2")).status, 200);
  server.close(); server.closeAllConnections();
}
console.log(`telegram ok: 2 honest proofs accepted, 20 forged ones refused, sessions, names, two lists (one best score per Telegram player; guests apart). ${redisNote}`);
