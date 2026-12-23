// The local server: the files, a ticket for every run, and the score check (the rules are in lib/core.mjs).
// The hosted version does the same with api/*.js and another store.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { ticket, submit, check as coreCheck, ranked, named, placeOf, topOf, card, page } from "./lib/core.mjs";
import { tgConf, publicConf, login } from "./lib/tg.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(ROOT, "data");
const MUSIC = process.env.MUSIC_DIR || path.join(ROOT, "music");
const PORT = Number(process.env.PORT || 4820), MAX_BODY = 600_000;
fs.mkdirSync(DATA, { recursive: true });

const secretFile = path.join(DATA, "secret");
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
const SECRET = fs.readFileSync(secretFile, "utf8").trim();

// results in one JSON file
const resultsFile = path.join(DATA, "results.json");
const results = fs.existsSync(resultsFile) ? JSON.parse(fs.readFileSync(resultsFile, "utf8")) : {};
const persist = () => { const tmp = resultsFile + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(results)); fs.renameSync(tmp, resultsFile); };
const fileStore = {
  async claim(id) { if (results[id]) return false; results[id] = { id, pending: true }; return true; },
  async save(r) { results[r.id] = r; persist(); },
  async find(id) { const r = results[id]; return r && !r.pending ? r : null; },
  async all() { return Object.values(results).filter((r) => !r.pending); },
};
// REDIS_URL set: the same store as the hosted version
export const store = process.env.REDIS_URL ? (await import("./lib/redis-store.mjs")).store : fileStore;
export const TG = tgConf(), SECRET_FOR_TESTS = SECRET;
export const check = (body, now) => coreCheck(SECRET, body, now, TG.on);

// ---------- http ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const PUBLIC = new Set(["index.html", "manifest.webmanifest", "main.js", "render.js", "sim.js", "levels.js", "names.js"]);
if (process.env.DEV) PUBLIC.add("bot.mjs"); // the test driver, never on a real server
const send = (res, code, body, type = "application/json", extra = {}) => { res.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", ...extra }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
function file(res, dir, name, cache) {
  const full = path.join(dir, name);
  if (!full.startsWith(dir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return send(res, 404, { error: "not found" });
  send(res, 200, fs.readFileSync(full), TYPES[path.extname(full)] || "application/octet-stream", cache ? { "Cache-Control": "public, max-age=3600" } : {});
}
const hits = new Map(); // a small limit per address
function limited(req, max) { const k = req.socket.remoteAddress + "|" + Math.floor(Date.now() / 60000), n = (hits.get(k) || 0) + 1; hits.set(k, n); if (hits.size > 5000) hits.clear(); return n > max; }
function readBody(req) { return new Promise((ok, no) => { let n = 0; const parts = []; req.on("data", (d) => { n += d.length; if (n > MAX_BODY) { no(new Error("too big")); req.destroy(); } else parts.push(d); }); req.on("end", () => { try { ok(JSON.parse(Buffer.concat(parts).toString("utf8") || "{}")); } catch (e) { no(e); } }); req.on("error", no); }); }

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), p = decodeURIComponent(url.pathname);
    if (req.method === "POST" && p === "/api/start") {
      if (limited(req, 30)) return send(res, 429, { error: "slow down" });
      return send(res, 200, ticket(SECRET));
    }
    if (req.method === "POST" && p === "/api/submit") {
      if (limited(req, 30)) return send(res, 429, { error: "slow down" });
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "bad body" }); }
      const r = await submit(SECRET, store, body, Date.now(), TG.on); if (r.error) return send(res, 400, r);
      return send(res, 200, r.ok);
    }
    if (req.method === "POST" && p === "/api/login") {
      if (limited(req, 30)) return send(res, 429, { error: "slow down" });
      let body; try { body = await readBody(req); } catch { return send(res, 400, { error: "bad body" }); }
      const r = await login(SECRET, TG, body); if (r.error) return send(res, 400, r);
      return send(res, 200, r.ok);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method" });
    if (p === "/api/top") { const all = await store.all(); return send(res, 200, { top: topOf(all), topTg: topOf(all, true), tg: publicConf(TG) }); }
    let m;
    if ((m = p.match(/^\/r\/([a-f0-9]{16})$/))) { const r = await store.find(m[1]); if (!r) return send(res, 404, "No such result", "text/plain"); const at = placeOf(ranked(await store.all(), named(r)), r), origin = `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}`; return send(res, 200, page(r, origin.replace(/[^\w.:\/-]/g, ""), at.rank, at.total), TYPES[".html"]); }
    if ((m = p.match(/^\/og\/([a-f0-9]{16})\.png$/))) { const r = await store.find(m[1]); if (!r) return send(res, 404, { error: "not found" }); return send(res, 200, card(r), "image/png", { "Cache-Control": "public, max-age=86400" }); }
    if (p === "/music/list.json") { const tracks = fs.existsSync(MUSIC) ? fs.readdirSync(MUSIC).filter((f) => /^[\w.-]+\.mp3$/.test(f)).sort().map((f) => "music/" + f) : []; return send(res, 200, { tracks }); }
    if ((m = p.match(/^\/music\/([\w.-]+\.mp3)$/))) return file(res, MUSIC, m[1], true);
    if ((m = p.match(/^\/(art|fonts)\/([\w.!-]+\.(png|woff2))$/))) return file(res, path.join(ROOT, m[1]), m[2], true);
    const name = p === "/" ? "index.html" : p.slice(1);
    if (PUBLIC.has(name)) return file(res, ROOT, name, false);
    send(res, 404, { error: "not found" });
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: "server" }); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, process.env.HOST || "127.0.0.1", () => console.log(`Capistein 3D on http://127.0.0.1:${PORT}`));
