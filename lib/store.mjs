// What the hosted functions keep results in: Redis (REDIS_URL, set by the Upstash integration).
import { store, redisUrl } from "./redis-store.mjs";
import { tgConf } from "./tg.mjs";
export { store };
export const secret = () => { const s = process.env.TICKET_SECRET; if (!s || s.length < 32) throw new Error("TICKET_SECRET is not set"); return s; };
export const tg = () => { if (!redisUrl()) throw new Error("REDIS_URL is not set"); return tgConf(); };
