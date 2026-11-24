import { card } from "../lib/core.mjs";
import { store } from "../lib/blob-store.mjs";
export default async function handler(req, res) {
  const id = String(req.query.id || "").replace(/\.png$/, ""); if (!/^[a-f0-9]{16}$/.test(id)) return res.status(404).send("not found");
  const r = await store.find(id); if (!r) return res.status(404).send("not found");
  res.setHeader("Content-Type", "image/png"); res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, immutable");
  res.status(200).send(card(r));
}
