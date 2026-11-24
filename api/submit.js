import { submit } from "../lib/core.mjs";
import { store, secret } from "../lib/blob-store.mjs";
export const config = { maxDuration: 30 };
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store");
  const body = req.body; if (!body || typeof body !== "object") return res.status(400).json({ error: "bad body" });
  const r = await submit(secret(), store, body);
  if (r.error) return res.status(400).json(r);
  res.status(200).json(r.ok);
}
