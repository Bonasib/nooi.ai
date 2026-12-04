// v357: the same file is kept once. An upload whose bytes match a file this account already uploaded (SHA-256 of the content,
// so a renamed copy counts too) is dropped and the earlier address is answered — no second copy on the disk, and it doesn't count
// against the day's upload limit. Only files that are still on the disk and still the account's own are reused.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { MEDIA_DIR } from "./media.js";
import { user, save } from "./store.js";

export function hashFile357(p) {
  return new Promise((ok, no) => { const h = crypto.createHash("sha256"); fs.createReadStream(p).on("data", (d) => h.update(d)).on("error", no).on("end", () => ok(h.digest("hex"))); });
}
/** the name of the same file this account uploaded before, or null; `note` remembers this one when it is new */
export async function sameUpload357(uidv, filePath, size) {
  let hash; try { hash = await hashFile357(filePath); } catch { return { name: null, hash: null }; }
  const u = user(uidv), map = u.uphash357 || {}, key = size + ":" + hash, prev = map[key];
  if (prev && prev !== path.basename(filePath) && (u.uploads || []).includes(prev) && fs.existsSync(path.join(MEDIA_DIR, prev))) return { name: prev, hash: key };
  return { name: null, hash: key };
}
export function noteHash357(uidv, key, name) {
  if (!key) return; const u = user(uidv); const m = u.uphash357 || (u.uphash357 = {});
  m[key] = name; const ks = Object.keys(m); if (ks.length > 3000) for (const k of ks.slice(0, ks.length - 3000)) delete m[k];
  save();
}
