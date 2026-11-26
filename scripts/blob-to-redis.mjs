// Copies every result from the old Blob store into Redis, once. Results already in Redis are left alone.
// Run with both stores' settings in the environment (BLOB_READ_WRITE_TOKEN, REDIS_URL):
//   node --env-file=.env.local scripts/blob-to-redis.mjs          lists what it would copy
//   node --env-file=.env.local scripts/blob-to-redis.mjs --write  copies
import { store as blob } from "../lib/blob-store.mjs";
import { store as redis, redisUrl } from "../lib/redis-store.mjs";

if (!redisUrl()) { console.error("REDIS_URL is not set"); process.exit(1); }
const write = process.argv.includes("--write"), from = await blob.all(), have = new Set((await redis.all()).map((r) => r.id));
const todo = from.filter((r) => !have.has(r.id));
console.log(`${from.length} results in Blob, ${have.size} in Redis, ${todo.length} to copy${write ? "" : " (dry run, add --write)"}`);
if (write) { for (const r of todo) { await redis.claim(r.id); await redis.save(r); } console.log(`copied ${todo.length}; Redis now has ${(await redis.all()).length}`); }
await redis.close();
