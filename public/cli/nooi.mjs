#!/usr/bin/env node
// nooi — nooi.ai from the terminal, for people and for AI agents (Claude Code, Codex and others). One file, no packages; Node 18+.
//   mkdir -p ~/.local/bin && curl -fsSL https://nooi.ai/cli/nooi.mjs -o ~/.local/bin/nooi && chmod +x ~/.local/bin/nooi
// The connection key is made on nooi.ai → Integrations. It is asked for by `nooi login` (never as an argument, so it doesn't stay in
// the shell's history) and kept in ~/.config/nooi/config.json, readable only by you. NOOI_TOKEN works too.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import readline from "node:readline";
const DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "nooi"), FILE = path.join(DIR, "config.json");
const conf = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const SITE = (process.env.NOOI_SITE || conf().site || "https://nooi.ai").replace(/\/$/, ""), token = () => process.env.NOOI_TOKEN || conf().token || "";
const argv = process.argv.slice(2), flags = {}, args = [];
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === "--") { args.push(...argv.slice(i + 1)); break; } if (a.startsWith("--")) { const [k, v] = a.slice(2).split(/=(.*)/s); flags[k] = v !== undefined ? v : argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") && !["yes", "json", "wait", "people", "help"].includes(k) ? argv[++i] : true; } else args.push(a); }
class Stop extends Error {} const stop = (m) => { throw new Stop(m); };
const say = (x) => console.log(flags.json || typeof x !== "string" ? JSON.stringify(x, null, 2) : x), note = (x) => { if (!flags.json) console.error(x); };
async function http(p, body, method) {
  let r; try { r = await fetch(SITE + p, { method: method || (body ? "POST" : "GET"), headers: { ...(token() ? { Authorization: "Bearer " + token() } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); } catch (e) { stop(`${SITE} didn't answer (${e.cause?.code || e.message})`); }
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  if (r.status === 401) stop(token() ? "This connection key isn't accepted any more — make a new one on nooi.ai → Integrations, then: nooi login" : "Sign in first: nooi login");
  if (!r.ok) stop((d && d.error) || `nooi answered ${r.status}`); return d;
}
let n = 0;
async function rpc(method, params) { const d = await http("/mcp", { jsonrpc: "2.0", id: ++n, method, params }); if (d.error) stop(d.error.message); return d.result; }
async function tool(name, a = {}) { const r = await rpc("tools/call", { name, arguments: a }), t = (r.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n"); if (r.isError) stop(t); try { return JSON.parse(t); } catch { return t; } }
const ask = (q, hide) => new Promise((ok) => { const rl = readline.createInterface({ input: process.stdin, output: process.stderr, terminal: !!process.stdin.isTTY }); if (hide) { const w = rl._writeToOutput.bind(rl); rl._writeToOutput = (s) => { if (s.includes(q)) w(s); }; } rl.question(q, (a) => { rl.close(); if (hide) process.stderr.write("\n"); ok(a.trim()); }); rl.on("close", () => ok("")); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(id) { for (let i = 0; i < 900; i++) { const j = await tool("nooi_job_status", { job_id: id }); if (j.status === "done") return j; if (j.status === "failed" || j.status === "cancelled") stop(j.error || "It couldn't be made — nothing was charged."); note(`${j.status}${j.progress ? " · " + Math.round(j.progress * 100) + "%" : ""}`); await sleep(i < 20 ? 3000 : 8000); } stop("Still being made — look later: nooi status " + id); }
const KINDS = { video: "nooi_generate_video", image: "nooi_generate_image", voice: "nooi_generate_sound", music: "nooi_generate_sound", sound: "nooi_generate_sound" };
const HELP = `nooi — make and edit videos from the terminal

  nooi login                     connect this computer (the key comes from nooi.ai → Integrations)
  nooi credits                   what is left
  nooi skills                    ready recipes for agents
  nooi skills read NAME          one recipe
  nooi skills install [NAME…]    put them where Claude Code finds them (~/.claude/skills)
  nooi make video "words"        also: image, voice, music, sound     (costs credits: asks first; --yes skips the question)
        --aspect 9:16  --seconds 5  --start URL  --dialect najdi  --gender female  --wait
  nooi edit ID "what to change"  change a finished video, or --angle close|profile|over|top|low|wide|hidden|window|hands|inside
        --from 2 --to 8  --people (filmed people)
  nooi status ID · nooi wait ID  how a job is going
  nooi library [video|image]     your finished files
  nooi tools                     every tool an agent can use
  nooi call TOOL '{"…":"…"}'     use any of them
  nooi logout

  --json prints only data, for scripts and agents.`;
const paid = async (what) => { if (flags.yes) return; const c = await tool("nooi_credits"); if (!process.stdin.isTTY) stop(`${what} costs credits (you have ${c.credits}). Add --yes to go on.`); const a = await ask(`${what} costs credits (you have ${c.credits}). Go on? [y/N] `); if (!/^y(es)?$/i.test(a)) stop("Nothing was made."); };
const out = async (j) => { if (flags.wait) { const d = await wait(j.job_id); say(flags.json ? d : `${d.url}`); } else say(flags.json ? j : `${j.job_id}  ·  ${j.cost_credits ?? 0} credits  ·  nooi wait ${j.job_id}`); };
const cmds = {
  async login() { const t = process.env.NOOI_TOKEN || (await ask("Connection key (nooi.ai → Integrations): ", true)); if (!/^nooi_[A-Za-z0-9_-]{20,}$/.test(t)) stop("That isn't a nooi connection key (it starts with nooi_)."); process.env.NOOI_TOKEN = t; const c = await tool("nooi_credits"); fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); fs.writeFileSync(FILE, JSON.stringify({ ...(process.env.NOOI_SITE ? { site: SITE } : {}), token: t }), { mode: 0o600 }); fs.chmodSync(FILE, 0o600); say(flags.json ? { ok: true, ...c } : `Connected · ${c.credits} credits`); },
  async logout() { try { fs.unlinkSync(FILE); } catch { /* not signed in */ } say(flags.json ? { ok: true } : "The key was removed from this computer. To switch it off everywhere, delete the connection on nooi.ai → Integrations."); },
  async credits() { const c = await tool("nooi_credits"); say(flags.json ? c : `${c.credits} credits`); },
  async skills() {
    const list = (await http("/v1/skills378")).skills;
    if (args[1] === "read") { if (!args[2]) stop("Which one? nooi skills read NAME"); return say(await http("/v1/skills378/" + encodeURIComponent(args[2]))); }
    if (args[1] === "install") { const want = args.slice(2), pick = want.length ? list.filter((x) => want.includes(x.name)) : list; if (pick.length < want.length) stop("No such skill: " + want.filter((w) => !list.some((x) => x.name === w)).join(", "));
      const root = path.resolve(typeof flags.dir === "string" ? flags.dir : path.join(os.homedir(), ".claude", "skills")), made = [];
      for (const x of pick) { if (!/^[a-z0-9-]+$/.test(x.name)) continue; const d = path.join(root, "nooi-" + x.name); fs.mkdirSync(d, { recursive: true }); const body = String(await http("/v1/skills378/" + x.name)).replace(/^---\n[\s\S]*?\n---\n*/, ""); fs.writeFileSync(path.join(d, "SKILL.md"), `---\nname: nooi-${x.name}\ndescription: ${JSON.stringify(x.description + " Made with nooi.ai.")}\n---\n\nThe nooi_… tools below are nooi.ai's tools: through its MCP connection when it is there, otherwise \`nooi call TOOL 'JSON'\` in the terminal.\n\n${body}`); made.push(d); }
      return say(flags.json ? { made } : made.map((d) => "✓ " + d).join("\n")); }
    say(flags.json ? list : list.map((x) => `${x.name.padEnd(20)} ${x.description}`).join("\n")); },
  async make() { const kind = args[1], words = args.slice(2).join(" ").trim(); if (!KINDS[kind] || !words) stop('nooi make video|image|voice|music|sound "words"'); await paid("Making this");
    const s = flags.seconds ? +flags.seconds : undefined; await out(await tool(KINDS[kind], KINDS[kind] === "nooi_generate_sound" ? { kind: kind === "sound" ? "sfx" : kind, text: words, ...(s ? { seconds: s } : {}), ...(flags.dialect ? { dialect: flags.dialect } : {}), ...(flags.gender ? { gender: flags.gender } : {}) } : { prompt: words, ...(flags.aspect ? { aspect: flags.aspect } : {}), ...(kind === "video" && s ? { duration: s } : {}), ...(kind === "video" && flags.start ? { start_image_url: flags.start } : {}) })); },
  async edit() { const id = args[1], change = args.slice(2).join(" ").trim(); if (!id || (!change && !flags.angle)) stop('nooi edit ID "what to change"   or   nooi edit ID --angle close'); await paid("Changing this video"); await out(await tool("nooi_edit_video", { library_id: id, ...(change ? { change } : {}), ...(flags.angle ? { angle: flags.angle } : {}), ...(flags.from != null ? { from: +flags.from } : {}), ...(flags.to != null ? { to: +flags.to } : {}), ...(flags.people ? { people: true } : {}) })); },
  async status() { if (!args[1]) stop("nooi status ID"); say(await tool("nooi_job_status", { job_id: args[1] })); },
  async wait() { if (!args[1]) stop("nooi wait ID"); const j = await wait(args[1]); say(flags.json ? j : j.url); },
  async library() { const l = await tool("nooi_list_assets", { kind: args[1] || "any", limit: +flags.limit || 20 }); say(flags.json ? l : l.map((x) => `${x.id}  ${String(x.kind).padEnd(6)} ${String(x.title || "").slice(0, 50)}\n    ${x.url}`).join("\n") || "Nothing yet."); },
  async tools() { const l = (await rpc("tools/list", {})).tools; say(flags.json ? l : l.map((x) => `${x.name.padEnd(28)} ${x.description.split(/(?<=\.)\s/)[0].slice(0, 110)}`).join("\n")); },
  async call() { if (!args[1]) stop("nooi call TOOL '{…}'"); let a = {}; if (args[2]) try { a = JSON.parse(args[2] === "-" ? fs.readFileSync(0, "utf8") : args[2]); } catch { stop("The second part must be JSON, like '{\"name\":\"storyboards\"}'"); } say(await tool(args[1], a)); },
};
try { const c = args[0]; if (!c || flags.help || c === "help") console.log(HELP); else if (!Object.prototype.hasOwnProperty.call(cmds, c)) stop(`There's no "${c}". nooi help shows what there is.`); else await cmds[c](); } catch (e) { if (!(e instanceof Stop)) throw e; if (flags.json) console.log(JSON.stringify({ error: e.message })); else console.error(e.message); process.exitCode = 1; }
