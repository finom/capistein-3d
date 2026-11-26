// What the hosted functions keep results in: Redis when REDIS_URL is set, else the old Blob store.
// The Telegram login needs Redis (a Blob name has no room for a person), so without it the login stays off.
import { store as blob, secret } from "./blob-store.mjs";
import { store as redis, redisUrl } from "./redis-store.mjs";
import { tgConf } from "./tg.mjs";
export { secret };
export const store = redisUrl() ? redis : blob;
export const tg = () => { const c = tgConf(); return redisUrl() ? c : { ...c, on: false }; };
