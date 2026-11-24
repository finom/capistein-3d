import { ticket } from "../lib/core.mjs";
import { secret } from "../lib/blob-store.mjs";
export default function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  res.setHeader("Cache-Control", "no-store"); res.status(200).json(ticket(secret()));
}
