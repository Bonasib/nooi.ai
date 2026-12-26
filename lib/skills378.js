// v378: ready skills — how to make one kind of video with nooi's tools, step by step (lib/recipes378/*.md, nooi's own writing).
// An AI assistant connected to nooi reads them with the nooi_skills tool; the nooi command (public/cli/nooi.mjs) lists them and can
// put them where Claude Code finds them. Also: nooi_edit_video, a paid change to a finished video or another camera angle of it.
//   GET /v1/skills378 → { skills } · GET /v1/skills378/:name → text
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ANGLES378 } from "./angles378.js";
const DIR = fileURLToPath(new URL("./recipes378", import.meta.url));
const ALL = fs.readdirSync(DIR).filter((f) => f.endsWith(".md")).sort().map((f) => { const text = fs.readFileSync(path.join(DIR, f), "utf8"), h = {}; for (const l of (/^---\n([\s\S]*?)\n---/.exec(text) || ["", ""])[1].split("\n")) { const m = /^(\w+):\s*(.*)$/.exec(l); if (m) h[m[1]] = m[2]; } return { ...h, name: f.slice(0, -3), text }; });
export const skills378 = () => ALL.map(({ text, ...h }) => h);
export const skill378 = (n) => ALL.find((x) => x.name === String(n || "").replace(/\.md$/, "")) || null;
export const TOOLS378 = [
  { name: "nooi_skills", description: "Ready step-by-step recipes for making a kind of video with nooi (performance ads, an AI actor, storyboards, a short from footage, more angles from one take, language versions…). No name: the list. With a name: the whole recipe. Read the fitting one before starting a video.", inputSchema: { type: "object", properties: { name: { type: "string", enum: ALL.map((x) => x.name) } } } },
  { name: "nooi_edit_video", description: "Change a finished video of the user with AI, or film the same seconds from another camera angle; the rest of the video and its sound stay. Costs credits (ask the user first). Give change (what to change, in words) or angle. At least 4 seconds, up to 2 minutes. Returns a job id; poll nooi_job_status.", inputSchema: { type: "object", properties: { library_id: { type: "string", description: "The video's id from nooi_list_assets" }, change: { type: "string" }, angle: { type: "string", enum: Object.keys(ANGLES378) }, from: { type: "number", description: "Seconds" }, to: { type: "number" }, people: { type: "boolean", description: "true when real filmed people are seen (another engine that accepts them)" } }, required: ["library_id"] } },
];
export function registerSkills378(app) {
  app.get("/v1/skills378", (_q, res) => res.set("Cache-Control", "public, max-age=300").json({ skills: skills378() }));
  app.get("/v1/skills378/:name", (req, res) => { const s = skill378(req.params.name); if (!s) return res.status(404).json({ error: "There's no skill with that name.", errorAr: "لا توجد مهارة بهذا الاسم." }); res.set("Cache-Control", "public, max-age=300").type("text/plain; charset=utf-8").send(s.text); });
}
