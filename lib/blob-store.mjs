// Results on Vercel Blob. Everything a result holds sits in the blob's name, so lists need no reads of contents:
//   used/<id>                                              one per ticket; a second put fails, so a ticket counts once
//   results/<id>_<score>_<won>_<level>_<a>_<b>_<secs>_<at>_<mode>
import { put, list } from "@vercel/blob";

const opts = { access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "text/plain" };
const parse = (pathname) => { const m = pathname.match(/^results\/([a-f0-9]{16})_(\d+)_([01])_(\d)_(\d+)_(\d+)_(\d+)_(\d+)(?:_([012]))?$/); return m && { id: m[1], score: +m[2], won: m[3] === "1", level: +m[4], name: [+m[5], +m[6]], secs: +m[7], at: +m[8], diff: m[9] === undefined ? 1 : +m[9] }; };
export const store = {
  async claim(id) { try { await put(`used/${id}`, "1", opts); return true; } catch (e) { const { blobs } = await list({ prefix: `used/${id}`, limit: 1 }); if (blobs.length) return false; throw e; } }, // the put refuses a name that is taken
  async save(r) { await put(`results/${r.id}_${r.score}_${r.won ? 1 : 0}_${r.level}_${r.name[0]}_${r.name[1]}_${r.secs}_${r.at}_${r.diff ?? 1}`, "1", opts); },
  async find(id) { const { blobs } = await list({ prefix: `results/${id}_`, limit: 1 }); return blobs.length ? parse(blobs[0].pathname) : null; },
  async all() { const out = []; let cursor; do { const page = await list({ prefix: "results/", limit: 1000, cursor }); for (const b of page.blobs) { const r = parse(b.pathname); if (r) out.push(r); } cursor = page.hasMore ? page.cursor : undefined; } while (cursor && out.length < 20000); return out; },
};
export const secret = () => { const s = process.env.TICKET_SECRET; if (!s || s.length < 32) throw new Error("TICKET_SECRET is not set"); return s; };
