// Who the player is, by Telegram. Two ways in, both checked with Telegram's public keys and the bot's number,
// so this server never holds the bot's token:
//   inside Telegram: the Mini App's initData ("Validating data for Third-Party Use", core.telegram.org/bots/webapps)
//   in a browser:    the id_token of "Log In With Telegram" (core.telegram.org/widgets/login)
// After either check the player gets our own signed session, which the score comes in with.
import crypto from "node:crypto";

const PROD_KEY = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d"; // Telegram's Ed25519 key for Mini App data
const ISS = "https://oauth.telegram.org", JWKS_URL = ISS + "/.well-known/jwks.json";
const DATA_AGE = 24 * 3600, SESSION_AGE = 30 * 24 * 3600e3;

// TG_BOT_ID turns the login on; TG_APP_LINK is where "open in Telegram" leads; TG_PUBLIC_KEY and TG_JWKS are for tests.
export function tgConf(env = process.env) {
  const botId = /^\d{5,20}$/.test(env.TG_BOT_ID || "") ? env.TG_BOT_ID : null, link = /^https:\/\/t\.me\/[\w/?=-]+$/.test(env.TG_APP_LINK || "") ? env.TG_APP_LINK : null;
  return { on: !!botId, botId, link, key: /^[a-f0-9]{64}$/.test(env.TG_PUBLIC_KEY || "") ? env.TG_PUBLIC_KEY : PROD_KEY, jwks: env.TG_JWKS || null };
}
export const publicConf = (c) => (c.on ? { on: true, botId: c.botId, link: c.link } : { on: false });

// The name others see: letters, digits and a few signs of the first name, in capitals, 14 at most.
export function shownName(...tries) {
  for (const t of tries) { const s = Array.from(String(t ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim()).slice(0, 14).join("").trim().toUpperCase(); if (s) return s; }
  return "PLAYER";
}
const person = (id, ...names) => (Number.isSafeInteger(id) && id > 0 ? { id, name: shownName(...names) } : null);

export function verifyInitData(initData, conf, now = Date.now()) {
  if (typeof initData !== "string" || initData.length > 4096) return null;
  const q = new URLSearchParams(initData), sig = q.get("signature"), lines = [];
  if (!sig || !/^[\w-]{80,90}=*$/.test(sig)) return null;
  for (const [k, v] of q) if (k !== "hash" && k !== "signature") lines.push(`${k}=${v}`);
  lines.sort();
  let ok = false;
  try { const key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(conf.key, "hex")]), format: "der", type: "spki" }); ok = crypto.verify(null, Buffer.from(`${conf.botId}:WebAppData\n${lines.join("\n")}`), key, Buffer.from(sig, "base64url")); } catch { return null; }
  if (!ok) return null;
  const at = Number(q.get("auth_date")); if (!Number.isInteger(at) || now / 1000 - at > DATA_AGE || at > now / 1000 + 300) return null;
  let u; try { u = JSON.parse(q.get("user")); } catch { return null; }
  return u && person(u.id, u.first_name, u.username);
}

let jwksCache = null;
async function telegramKeys(conf) {
  if (conf.jwks) return JSON.parse(conf.jwks).keys;
  if (jwksCache && Date.now() - jwksCache.at < 3600e3) return jwksCache.keys;
  const r = await fetch(JWKS_URL, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("jwks " + r.status);
  jwksCache = { at: Date.now(), keys: (await r.json()).keys }; return jwksCache.keys;
}
const ALGS = { RS256: { hash: "sha256" }, ES256: { hash: "sha256", dsaEncoding: "ieee-p1363" } };
export async function verifyIdToken(token, conf, now = Date.now()) {
  if (typeof token !== "string" || token.length > 8192) return null;
  const parts = token.split("."); if (parts.length !== 3) return null;
  let head, c; try { head = JSON.parse(Buffer.from(parts[0], "base64url")); c = JSON.parse(Buffer.from(parts[1], "base64url")); } catch { return null; }
  const alg = ALGS[head.alg]; if (!alg) return null; // never "none", never a key type we did not ask for
  const jwk = (await telegramKeys(conf)).find((k) => k.kid === head.kid && (!k.alg || k.alg === head.alg)); if (!jwk) return null;
  let ok = false;
  try { ok = crypto.verify(alg.hash, Buffer.from(parts[0] + "." + parts[1]), { key: crypto.createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: alg.dsaEncoding }, Buffer.from(parts[2], "base64url")); } catch { return null; }
  if (!ok || c.iss !== ISS) return null;
  if (![].concat(c.aud).map(String).includes(conf.botId)) return null;
  if (!Number.isFinite(c.exp) || c.exp * 1000 < now || (Number.isFinite(c.iat) && c.iat * 1000 > now + 300e3)) return null;
  return person(Number(c.id), c.given_name, c.name, c.preferred_username);
}

// Our own pass after a check: who, until when, signed with the server's secret.
const mac = (secret, body) => crypto.createHmac("sha256", secret).update("tg-session|" + body).digest("base64url");
export function makeSession(secret, who, now = Date.now()) { const body = Buffer.from(JSON.stringify({ i: who.id, n: who.name, e: now + SESSION_AGE })).toString("base64url"); return body + "." + mac(secret, body); }
export function readSession(secret, token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 600) return null;
  const [body, sig] = token.split("."); if (!body || !sig) return null;
  const want = mac(secret, body); if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let v; try { v = JSON.parse(Buffer.from(body, "base64url")); } catch { return null; }
  if (!Number.isSafeInteger(v.i) || typeof v.n !== "string" || !(v.e > now)) return null;
  return { id: v.i, name: shownName(v.n) };
}
// The login: one of the two proofs in, the session out.
export async function login(secret, conf, body, now = Date.now()) {
  if (!conf.on) return { error: "login is off" };
  let who = null;
  if (body && typeof body.initData === "string") who = verifyInitData(body.initData, conf, now);
  else if (body && typeof body.idToken === "string") { try { who = await verifyIdToken(body.idToken, conf, now); } catch { return { error: "telegram is not answering" }; } }
  if (!who) return { error: "bad login" };
  return { ok: { session: makeSession(secret, who, now), name: who.name, until: now + SESSION_AGE } };
}
