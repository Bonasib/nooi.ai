// TEST DOUBLE for workers/blender-headless/render_scene.py: the same command line, output and folders, no Blender.
// The scene's id says what to do: slow… (hangs, with a child of its own that ignores SIGTERM) · bad… (exit 2) · crash… · anything else: draws.
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const a = process.argv.slice(2), arg = (k) => a[a.indexOf(k) + 1], scene = JSON.parse(fs.readFileSync(arg("--scene-json"), "utf8")), out = arg("--out-dir"), [f0, f1] = arg("--frames").split("-").map(Number), say = (o) => console.log(JSON.stringify(o)), dir = import.meta.dirname, of = f1 - f0 + 1;
const note = process.env.HOME && fs.existsSync(path.join(process.env.HOME, "fake-blender-notes")) ? path.join(process.env.HOME, "fake-blender-notes") : null; void dir;
say({ event: "start", device: "cpu", frames: of, notes: [] });
if (scene.id.startsWith("bad")) { say({ event: "error", code: 2, message: "the font isn't there" }); process.exit(2); }
if (scene.id.startsWith("crash")) process.kill(process.pid, "SIGKILL");
const hang = scene.id.startsWith("slow") && !(note && fs.existsSync(path.join(note, "go")));
if (hang) { const c = spawn("bash", ["-c", "trap '' TERM; while true; do sleep 1; done"], { stdio: "ignore" }); if (note) fs.writeFileSync(path.join(note, `run-${process.pid}`), JSON.stringify([process.pid, c.pid])); process.on("SIGTERM", () => {}); setInterval(() => {}, 1000); }
else { const d = path.join(out, "frames"); fs.mkdirSync(d, { recursive: true }); for (let f = f0; f <= f1; f++) { fs.writeFileSync(path.join(d, `frame_${String(f).padStart(6, "0")}.png`), "png" + f); say({ event: "frame", frame: f, done: f - f0 + 1, total: of, seconds: 0 }); } say({ event: "done" }); }
