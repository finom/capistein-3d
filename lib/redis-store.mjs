// Results in Redis (REDIS_URL): nothing here expires but a used ticket's mark.
//   cap3d:used:<id>   one per ticket, set only if absent, so a ticket counts once
//   cap3d:res:<id>    one result as JSON
//   cap3d:ids         the set of result ids
import { createClient } from "redis";

const P = "cap3d:", USED_FOR = 7 * 24 * 3600; // a ticket is refused after 6 hours anyway
let client = null;
export const redisUrl = () => process.env.REDIS_URL || process.env.KV_URL || null;
async function db() {
  if (!client) { const c = createClient({ url: redisUrl() }); c.on("error", (e) => console.error("redis", e.message)); client = c.connect().then(() => c, (e) => { client = null; throw e; }); }
  return client;
}
const read = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
export const store = {
  async claim(id) { return (await (await db()).set(`${P}used:${id}`, "1", { NX: true, EX: USED_FOR })) === "OK"; },
  async save(r) { const c = await db(); await c.set(`${P}res:${r.id}`, JSON.stringify(r)); await c.sAdd(`${P}ids`, r.id); },
  async find(id) { return read(await (await db()).get(`${P}res:${id}`)); },
  async all() { const c = await db(), ids = await c.sMembers(`${P}ids`), out = []; for (let i = 0; i < ids.length; i += 500) for (const s of await c.mGet(ids.slice(i, i + 500).map((id) => `${P}res:${id}`))) { const r = read(s); if (r) out.push(r); } return out; },
  async close() { if (client) { const c = await client; client = null; await c.close(); } },
};
