import { page, ranked } from "../lib/core.mjs";
import { store } from "../lib/blob-store.mjs";
export default async function handler(req, res) {
  const id = String(req.query.id || ""); if (!/^[a-f0-9]{16}$/.test(id)) return res.status(404).send("No such result");
  const r = await store.find(id); if (!r) return res.status(404).send("No such result");
  const all = ranked(await store.all()), host = String(req.headers["x-forwarded-host"] || req.headers.host || "").replace(/[^\w.:-]/g, "");
  res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");
  res.status(200).send(page(r, "https://" + host, all.findIndex((x) => x.id === r.id) + 1, all.length));
}
