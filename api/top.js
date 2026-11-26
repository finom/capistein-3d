import { topOf } from "../lib/core.mjs";
import { store, tg } from "../lib/store.mjs";
import { publicConf } from "../lib/tg.mjs";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=20"); // one list of the store per 20 seconds, whatever the crowd
  res.status(200).json({ top: topOf(await store.all()), tg: publicConf(tg()) });
}
