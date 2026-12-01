// (v287) The scene editor of the 3D World — what Higgsfield's 3D Jutsu does, on top of what nooi's World already had.
// Everything in the world can be picked (a tap on it, or its line in the outline) and moved, turned, resized, copied or removed
// with a gizmo (three.js TransformControls, the standard one), without building the world again. You can add basic shapes,
// lights (point · spot · sun), cameras (a saved view), any of the World's 80+ ready models, an AI-made 3D model from your
// library or a .glb file. What you change is kept in the plan (plan.edits: changes to the things the world was built with;
// plan.added: what you added) so a saved world opens as you left it; state()/setState() give the page undo, redo and
// checkpoints. The camera timeline (plan.shot: keyframes over 1–60 s) is played here too.
// Nothing here runs on the server and nothing here needs a graphics card on the server.
import { SHAPES287, LIGHTS287 } from "./plan.js";
const clone = (o) => JSON.parse(JSON.stringify(o || null));
const r3 = (x) => Math.round(x * 1000) / 1000;

export function createEditor(T, ctx) {
  const { engine, scene, root, plan, info, movers, chunks, mats, terrain, player, tpl, sky, tier } = ctx;
  const physics = ctx.physics, shadows = tier.shadows > 0;
  const objs = new Map();                   // id → { id, kind, obj, rec?, base? } for everything edited, added or AI-made
  const helpers = new T.Group(); helpers.name = "nooi_helpers287"; helpers.visible = false; scene.add(helpers);
  const listeners = new Set(), emit = (what) => { for (const f of listeners) try { f(what); } catch (e) { console.warn(e); } };
  let tc = null, tcHelper = null, sel = null, on = false, box = null, gltfLoader = null;
  const gltfCache = new Map();
  plan.edits = plan.edits || {}; plan.added = plan.added || [];
  const zero = new T.Matrix4().makeScale(0, 0, 0), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pv = new T.Vector3(), sv = new T.Vector3();

  // ---- the things the world was built with ----
  const recs = () => info.concat(movers.map((m) => m.userData.rec));
  const recById = (id) => recs().find((r) => r.id === id) || null;
  const moverOf = (r) => movers.find((m) => m.userData.rec === r) || null;
  function setInstance(r, matrix) { for (const im of chunks) { const L = im.userData.list, k = L.indexOf(r); if (k >= 0) { im.setMatrixAt(k, matrix); im.instanceMatrix.needsUpdate = true; } } }
  // a thing drawn as one instance of many becomes a thing of its own while you edit it (the instance is hidden)
  function detach(r) {
    if (r.obj) return r.obj;
    r.base = r.base || { x: r.x, y: r.y, z: r.z, ry: r.ry, s: r.s }; r.det = true; setInstance(r, zero);
    const g = new T.Group(); for (const k in r.md.parts) { const m = new T.Mesh(r.md.parts[k], mats[k]); m.castShadow = shadows; m.receiveShadow = shadows; g.add(m); }
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.ry; g.scale.setScalar(r.s); g.userData.id = r.id; root.add(g); r.obj = g; return g;
  }
  function attach(r) {   // back to how the world built it
    if (r.obj) { root.remove(r.obj); r.obj = null; }
    const b = r.base || r; Object.assign(r, { x: b.x, y: b.y, z: b.z, ry: b.ry, s: b.s }); r.det = false;
    m4.compose(pv.set(r.x, r.y, r.z), q.setFromEuler(e.set(0, r.ry, 0)), sv.set(r.s, r.s, r.s)); setInstance(r, m4);
    staticCollider(r, { p: [r.x, r.y, r.z], r: [0, r.ry, 0], sc: [r.s, r.s, r.s] });
  }
  function staticCollider(r, x) {
    if (!physics) return; if (r.col) { physics.removeStatic(r.col); r.col = null; } if (!x) return;
    const sz = r.md.size || [1, 1, 1], hy = (sz[1] * x.sc[1]) / 2; r.col = physics.addStatic({ shape: "box", hx: Math.max(0.05, (sz[0] * x.sc[0]) / 2), hy: Math.max(0.05, hy), hz: Math.max(0.05, (sz[2] * x.sc[2]) / 2), y: hy }, x.p[0], x.p[1], x.p[2], x.r[1], 1);
  }
  const xformOf = (o) => ({ p: [r3(o.position.x), r3(o.position.y), r3(o.position.z)], r: [r3(o.rotation.x), r3(o.rotation.y), r3(o.rotation.z)], sc: [r3(o.scale.x), r3(o.scale.y), r3(o.scale.z)] });
  const putXform = (o, x) => { o.position.set(x.p[0], x.p[1], x.p[2]); o.rotation.set(x.r[0], x.r[1], x.r[2]); o.scale.set(x.sc[0], x.sc[1], x.sc[2]); };
  // a change to one of the world's own things
  function applyEdit(id, ed) {
    if (id[0] === "m") { const h = ctx.models.get(id); if (!h) return; if (!h.userData.base) h.userData.base = xformOf(h); if (!ed) { putXform(h, h.userData.base); h.visible = true; return; } if (ed.del) { h.visible = false; return; } h.visible = true; putXform(h, ed); return; }
    const r = recById(id); if (!r) return; const mv = moverOf(r);
    if (mv) { r.base = r.base || { x: mv.position.x, y: mv.position.y, z: mv.position.z, ry: new T.Euler().setFromQuaternion(mv.quaternion, "YXZ").y, s: mv.scale.x }; let body = mv.userData.body; const b = r.base;   // (where it stood when you first touched it)
      if (!ed) { mv.visible = true; mv.scale.setScalar(b.s); mv.position.set(b.x, b.y, b.z); mv.rotation.set(0, b.ry, 0, "YXZ"); if (physics) { if (!body || body.gone) mv.userData.body = body = physics.addDynamic(mv, r.md.collider, r.type, r.mat, b.s, { mass: r.md.mass, floats: r.md.floats }); else physics.placeBody(body, b.x, b.y, b.z, b.ry); } return; }
      if (ed.del) { mv.visible = false; if (physics && body && !body.gone) { physics.remove(body); mv.userData.body = null; } return; }
      mv.visible = true; mv.scale.set(ed.sc[0], ed.sc[1], ed.sc[2]);
      if (physics) { if (body && !body.gone) physics.remove(body); mv.position.set(ed.p[0], ed.p[1], ed.p[2]); mv.rotation.set(ed.r[0], ed.r[1], ed.r[2]); mv.userData.body = physics.addDynamic(mv, r.md.collider, r.type, r.mat, (ed.sc[0] + ed.sc[1] + ed.sc[2]) / 3, { mass: r.md.mass, floats: r.md.floats }); physics.rest(mv.userData.body); }
      else putXform(mv, ed); return; }
    if (!ed) { if (r.det) attach(r); return; }
    const g = detach(r); if (ed.del) { g.visible = false; staticCollider(r, null); return; }
    g.visible = true; putXform(g, ed); Object.assign(r, { x: ed.p[0], y: ed.p[1], z: ed.p[2], ry: ed.r[1], s: (ed.sc[0] + ed.sc[1] + ed.sc[2]) / 3 }); staticCollider(r, ed);
  }

  // ---- what you add ----
  const SHAPE_GEO = {
    box: () => new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), sphere: () => new T.SphereGeometry(0.5, 32, 18).translate(0, 0.5, 0), cone: () => new T.ConeGeometry(0.5, 1, 32).translate(0, 0.5, 0),
    cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 32).translate(0, 0.5, 0), pyramid: () => new T.ConeGeometry(0.62, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    plane: () => new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), torus: () => new T.TorusGeometry(0.4, 0.14, 16, 48).translate(0, 0.54, 0)
  };
  async function loadGlb(url) {
    if (!gltfLoader) { const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"); gltfLoader = new GLTFLoader(); }
    if (!gltfCache.has(url)) gltfCache.set(url, gltfLoader.loadAsync(url).then((g) => g.scene));
    const src = await gltfCache.get(url), o = src.clone(true), b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()), k = 1 / Math.max(s.x, s.y, s.z, 0.01);
    o.position.set(-c.x * k, -b.min.y * k, -c.z * k); o.scale.setScalar(k); o.traverse((n) => { if (n.isMesh) { n.castShadow = shadows; n.receiveShadow = shadows; } });
    const h = new T.Group(); h.add(o); return h;   // one unit at its biggest, standing on its base
  }
  function makeAdded(a) {
    let g = null;
    if (a.k === "shape") { const geo = (SHAPE_GEO[a.shape] || SHAPE_GEO.box)(), mat = new T.MeshStandardMaterial({ color: a.color || "#d9d9d9", roughness: a.glass ? 0.05 : 0.55, metalness: 0, transparent: !!a.glass, opacity: a.glass ? 0.35 : 1, side: a.shape === "plane" ? T.DoubleSide : T.FrontSide });
      g = new T.Group(); const m = new T.Mesh(geo, mat); m.castShadow = shadows; m.receiveShadow = shadows; g.add(m); }
    else if (a.k === "thing") { const md = tpl(a.type, 0, a.color, a.color2); g = new T.Group(); for (const k in md.parts) { const m = new T.Mesh(md.parts[k], mats[k]); m.castShadow = shadows; m.receiveShadow = shadows; g.add(m); } g.userData.md = md; }
    else if (a.k === "light") { g = new T.Group(); const col = new T.Color(a.color || "#fff1d6");
      const L = a.type === "spot" ? new T.SpotLight(col, a.power * 8, a.range, 0.55, 0.5, 1.6) : a.type === "sun" ? new T.DirectionalLight(col, a.power * 0.6) : new T.PointLight(col, a.power * 6, a.range, 1.6);
      if (L.target) { L.target.position.set(0, -1, -0.6); g.add(L.target); } if (a.type === "sun") L.position.set(0, 0, 0);
      g.add(L); g.userData.light = L;
      const bulb = new T.Mesh(new T.SphereGeometry(0.14, 16, 10), new T.MeshBasicMaterial({ color: col })); bulb.userData.helper = true; g.add(bulb);
      if (a.type !== "point") { const cone = new T.Mesh(new T.ConeGeometry(0.35, 0.7, 16, 1, true).translate(0, -0.35, 0).rotateX(a.type === "spot" ? 0.55 : 0), new T.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.5 })); cone.userData.helper = true; g.add(cone); } }
    else if (a.k === "cam") { g = new T.Group(); const f = new T.Mesh(new T.ConeGeometry(0.32, 0.55, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2).translate(0, 0, -0.27), new T.MeshBasicMaterial({ color: 0xd9f43b, wireframe: true })); f.userData.helper = true; g.add(f);
      const body = new T.Mesh(new T.BoxGeometry(0.34, 0.24, 0.26).translate(0, 0, 0.14), new T.MeshBasicMaterial({ color: 0x1b1d20 })); body.userData.helper = true; g.add(body); }
    else if (a.k === "glb") { g = new T.Group(); loadGlb(a.url).then((h) => { if (objs.get(a.id) && objs.get(a.id).obj === g) g.add(h); }).catch((err) => console.warn("nooi 3D: model", err)); }
    if (!g) return null;
    g.userData.id = a.id; putXform(g, a);
    // the helpers (bulbs, camera frames) show only while you edit; they never go into a picture, a video or a .glb
    g.traverse((n) => { if (n.userData.helper) n.visible = on; });
    root.add(g); return g;
  }
  function addedCollider(a, g) {
    if (!physics || !(a.k === "shape" || a.k === "thing" || a.k === "glb")) return; if (g.userData.col) physics.removeStatic(g.userData.col);
    const sz = a.k === "thing" && g.userData.md ? g.userData.md.size : [1, 1, 1], hy = (sz[1] * a.sc[1]) / 2;
    g.userData.col = physics.addStatic({ shape: "box", hx: Math.max(0.05, (sz[0] * a.sc[0]) / 2), hy: Math.max(0.05, hy), hz: Math.max(0.05, (sz[2] * a.sc[2]) / 2), y: hy }, a.p[0], a.p[1], a.p[2], a.r[1], 1);
  }
  function dropAdded(id) { const o = objs.get(id); if (!o || o.kind !== "added") return; if (physics && o.obj.userData.col) physics.removeStatic(o.obj.userData.col); root.remove(o.obj); objs.delete(id); }   // (the shared model parts and materials stay: other things use them)
  function buildAdded() {
    for (const [id, o] of [...objs]) if (o.kind === "added") dropAdded(id);
    for (const a of plan.added) { const g = makeAdded(a); if (g) { objs.set(a.id, { id: a.id, kind: "added", obj: g }); addedCollider(a, g); } }
  }
  const addedOf = (id) => plan.added.find((a) => a.id === id) || null;

  // ---- picking and the gizmo ----
  function objOf(id) {
    if (!id) return null; const o = objs.get(id); if (o) return o.obj;
    if (id[0] === "m") { const h = ctx.models.get(id) || null; if (h && !h.userData.base) h.userData.base = xformOf(h); return h; }   // (where it stood before you touched it: undo goes back there)
    const r = recById(id); if (!r) return null; const mv = moverOf(r);
    if (mv && !r.base) r.base = { x: mv.position.x, y: mv.position.y, z: mv.position.z, ry: new T.Euler().setFromQuaternion(mv.quaternion, "YXZ").y, s: mv.scale.x };
    const g = mv || detach(r); if (g.rotation.order !== "YXZ") g.rotation.reorder("YXZ"); return g;   // (a turn reads as one angle)
  }
  function pick(cx, cy) {
    const rect = engine.canvas.getBoundingClientRect(), rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1), player.camera); rc.far = 400;
    const targets = [...chunks.filter((c) => c.visible), ...movers.filter((m) => m.visible), ...ctx.models.values(), ...[...objs.values()].map((o) => o.obj), ...recs().filter((r) => r.obj && r.obj.visible).map((r) => r.obj)];
    for (const h of rc.intersectObjects(targets, true)) {
      if (h.object.isInstancedMesh && h.instanceId != null) { const r = h.object.userData.list[h.instanceId]; if (r && !r.det) return r.id; continue; }
      let o = h.object; while (o && !o.userData.id && !o.userData.rec) o = o.parent; if (!o || !o.visible) continue;
      if (o.userData.id) return o.userData.id; if (o.userData.rec) return o.userData.rec.id;
    }
    return null;
  }
  async function ensureGizmo() {
    if (tc) return tc; const { TransformControls } = await import("three/addons/controls/TransformControls.js");
    tc = new TransformControls(player.camera, engine.canvas); tc.setSize(matchMedia("(pointer:coarse)").matches ? 1.35 : 1); tcHelper = tc.getHelper(); scene.add(tcHelper);
    tc.addEventListener("dragging-changed", (ev) => { if (!ev.value) commit(); else emit({ type: "drag" }); });
    tc.addEventListener("objectChange", () => { if (box) box.setFromObject(tc.object); if (sel && sel[0] === "a") { const a = addedOf(sel); if (a && a.k === "cam") emit({ type: "move" }); } });
    player.setBlock(() => !!(tc && on && (tc.dragging || tc.axis)));
    return tc;
  }
  function commit() {
    if (!sel || !tc || !tc.object) return; const x = xformOf(tc.object);
    if (sel[0] === "a") { const a = addedOf(sel); if (a) { Object.assign(a, x); addedCollider(a, tc.object); } }
    else { plan.edits[sel] = x; applyEdit(sel, x); }
    emit({ type: "change", id: sel });
  }
  function outlineBox(o) { if (box) { scene.remove(box); box = null; } if (!o) return; box = new T.BoxHelper(o, 0xd9f43b); box.userData.helper = true; scene.add(box); }

  // ---- names in the outline ----
  const name = (id) => { const a = addedOf(id); if (a) return a.name || (a.k === "shape" ? a.shape : a.k === "light" ? a.type + " light" : a.k === "cam" ? "camera" : a.k === "thing" ? a.type : "model");
    if (id[0] === "m") { const m = (plan.models || []).find((x) => "m" + x.i === id); return (m && m.name) || "3D model"; } const r = recById(id); return r ? r.name || r.type : id; };
  const kindOf = (id) => { const a = addedOf(id); if (a) return a.k; if (id[0] === "m") return "model"; const r = recById(id); return r && moverOf(r) ? "mover" : "thing"; };

  const api = {
    get on() { return on; }, get selected() { return sel; }, helpers,
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    // edit mode: the helpers show, the camera orbits what you pick, a tap picks
    async enable(v) {
      on = !!v; helpers.visible = on; for (const o of objs.values()) o.obj.traverse((n) => { if (n.userData.helper) n.visible = on; });
      if (on) { await ensureGizmo(); if (player.mode !== "orbit") player.setMode("orbit"); }
      else { api.select(null); player.focus(null); }
      emit({ type: "mode", on });
    },
    pick,
    select(id) {
      sel = id || null; const o = objOf(sel);
      if (tc) { if (o) tc.attach(o); else tc.detach(); tcHelper.visible = !!o && on; }
      outlineBox(on ? o : null);
      if (o && on) { const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()); player.focus(c.x, c.y, c.z); if (player.orbit) player.orbit.dist = Math.max(2.5, Math.min(60, Math.max(s.x, s.y, s.z) * 2.6 + 1.5)); }
      emit({ type: "select", id: sel }); return sel;
    },
    tool(m) { if (tc) tc.setMode(m === "rotate" ? "rotate" : m === "scale" ? "scale" : "translate"); },
    get tool287() { return tc ? tc.mode : "translate"; },
    get gizmo() { return tc; },
    info(id = sel) { const o = objOf(id); if (!o) return null; return { id, name: name(id), kind: kindOf(id), ...xformOf(o), added: !!addedOf(id), light: (addedOf(id) || {}).k === "light" ? addedOf(id) : null }; },
    // numbers typed in the panel
    set(id, x) { const o = objOf(id); if (!o) return; const cur = xformOf(o), nx = { p: x.p || cur.p, r: x.r || cur.r, sc: x.sc || cur.sc }; putXform(o, nx);
      if (id[0] === "a") { const a = addedOf(id); if (a) { Object.assign(a, nx); addedCollider(a, o); } } else { plan.edits[id] = nx; applyEdit(id, nx); }
      if (box) box.setFromObject(o); emit({ type: "change", id }); },
    setLight(id, k) { const a = addedOf(id), o = objs.get(id); if (!a || a.k !== "light" || !o) return; Object.assign(a, k); const L = o.obj.userData.light; if (k.color) L.color.set(k.color); if (k.power != null) L.intensity = a.type === "spot" ? a.power * 8 : a.type === "sun" ? a.power * 0.6 : a.power * 6; emit({ type: "change", id }); },
    remove(id = sel) { if (!id) return; if (id[0] === "a") { plan.added = plan.added.filter((a) => a.id !== id); dropAdded(id); } else { plan.edits[id] = { del: true }; applyEdit(id, plan.edits[id]); }
      if (sel === id) api.select(null); emit({ type: "change", id }); },
    duplicate(id = sel) {
      const o = objOf(id); if (!o) return null; const x = xformOf(o), b = new T.Box3().setFromObject(o), w = Math.max(0.6, b.max.x - b.min.x) * 1.15; x.p[0] = r3(x.p[0] + w);
      let a = clone(addedOf(id));
      if (!a) { if (id[0] === "m") { const m = (plan.models || []).find((q) => "m" + q.i === id); a = m && { k: "glb", url: m.url, name: m.name }; if (a) { const h = new T.Box3().setFromObject(o).getSize(new T.Vector3()); x.sc = [r3(Math.max(h.x, h.y, h.z)), r3(Math.max(h.x, h.y, h.z)), r3(Math.max(h.x, h.y, h.z))]; } }
        else { const r = recById(id); if (r) a = { k: "thing", type: r.type, name: r.name !== r.type ? r.name : undefined }; } }
      if (!a) return null; return api.add({ ...a, ...x, id: undefined });
    },
    // something new, in front of you on the ground (or where `at` says)
    add(a) {
      const id = "a" + Math.random().toString(36).slice(2, 9); a = { ...a, id };
      if (!a.p) { const cam = player.camera, d = new T.Vector3(); cam.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
        const dist = a.k === "light" || a.k === "cam" ? 3 : 4.5, x = cam.position.x + d.x * dist, z = cam.position.z + d.z * dist; a.p = [r3(x), r3(terrain.heightAt(x, z) + (a.k === "light" ? 2.6 : a.k === "cam" ? 1.7 : 0)), r3(z)]; }
      if (a.k === "cam" && !a.r) { const cam = player.camera; a.p = [r3(cam.position.x), r3(cam.position.y), r3(cam.position.z)]; a.r = [r3(cam.rotation.x), r3(cam.rotation.y), r3(cam.rotation.z)]; a.fov = cam.fov; }
      a.r = a.r || [0, 0, 0]; a.sc = a.sc || (a.k === "glb" ? [2, 2, 2] : [1, 1, 1]);
      if (a.k === "shape" && !SHAPES287.includes(a.shape)) a.shape = "box"; if (a.k === "light" && !LIGHTS287.includes(a.type)) a.type = "point";
      if (a.k === "light") Object.assign(a, { color: a.color || "#fff1d6", power: a.power ?? 4, range: a.range ?? 18 });
      plan.added.push(a); const g = makeAdded(a); if (g) { objs.set(id, { id, kind: "added", obj: g }); addedCollider(a, g); }
      emit({ type: "change", id }); if (on) api.select(id); return id;
    },
    // what the outline lists: the world's main things, what moves, the room's furniture, AI models, what you added
    items() {
      const out = [], seen = new Set();
      for (const r of recs()) { if (seen.has(r.id)) continue; const ed = plan.edits[r.id]; if (ed && ed.del) continue; if (!(r.idx >= 0 || moverOf(r) || plan.place === "room" || ed)) continue; seen.add(r.id); out.push({ id: r.id, name: r.name || r.type, kind: moverOf(r) ? "mover" : "thing", type: r.type }); }
      for (const [id] of ctx.models) { const ed = plan.edits[id]; if (ed && ed.del) continue; out.push({ id, name: name(id), kind: "model" }); }
      for (const a of plan.added) out.push({ id: a.id, name: name(a.id), kind: a.k, type: a.type || a.shape });
      return out.slice(0, 300);
    },
    // undo, redo and checkpoints: the page keeps copies of this
    state() { return clone({ edits: plan.edits, added: plan.added }); },
    setState(st) {
      st = st || {}; const old = Object.keys(plan.edits); plan.edits = clone(st.edits) || {}; plan.added = clone(st.added) || [];
      for (const id of new Set(old.concat(Object.keys(plan.edits)))) applyEdit(id, plan.edits[id] || null);
      buildAdded(); if (sel && !objOf(sel)) api.select(null); else api.select(sel); emit({ type: "state" });
    },
    // a model that arrived late (an AI model) gets what you did to it
    model(id) { const ed = plan.edits[id]; if (ed) applyEdit(id, ed); },
    // look through a saved camera
    view(id) { const a = addedOf(id); if (!a || a.k !== "cam") return; player.setMode("cine"); const c = player.camera; c.position.set(a.p[0], a.p[1], a.p[2]); c.rotation.set(a.r[0], a.r[1], a.r[2]); c.fov = a.fov || 50; c.updateProjectionMatrix(); },
    // the scene's light and backdrop (Higgsfield's side panel): one level for the sun and the sky light, an optional plain colour
    setLook(k) { plan.look287 = Object.assign({ light: 1 }, plan.look287, k); sky.setLook && sky.setLook(plan.look287); emit({ type: "look" }); },
    // ---- the camera timeline ----
    shotAt(t, shot = plan.shot) { return camAt(T, shot, t); },
    drive(t, shot = plan.shot) { const k = camAt(T, shot, t); if (!k) return false; if (player.mode !== "cine") player.setMode("cine"); const c = player.camera; c.position.copy(k.p); c.quaternion.copy(k.q); if (Math.abs(c.fov - k.fov) > 0.01) { c.fov = k.fov; c.updateProjectionMatrix(); } return true; },
    keyHere() { const c = player.camera; return { p: [r3(c.position.x), r3(c.position.y), r3(c.position.z)], q: [c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w].map((v) => Math.round(v * 1e5) / 1e5), fov: Math.round(c.fov * 10) / 10 }; },
    preset(kind, dur) { return shotPreset(T, kind, dur, centre(), player.camera); },
    dispose() { if (tc) { tc.detach(); scene.remove(tcHelper); tc.dispose(); } outlineBox(null); scene.remove(helpers); for (const [id] of objs) dropAdded(id); listeners.clear(); }
  };
  // the middle of what matters: what is picked, else the world's main thing
  function centre() { const o = objOf(sel); if (o) { const b = new T.Box3().setFromObject(o); return { c: b.getCenter(new T.Vector3()), r: Math.max(1, b.getSize(new T.Vector3()).length() / 2) }; }
    const r = recs().find((x) => x.idx === 0) || recs().find((x) => x.idx >= 0); if (r && r.md) { const s = Math.max(...r.md.size) * r.s; return { c: new T.Vector3(r.x, r.y + r.md.size[1] * r.s * 0.45, r.z), r: Math.max(1, s / 2) }; }
    const h = plan._hero || [0, 0]; return { c: new T.Vector3(h[0], terrain.heightAt(h[0], h[1]) + 1.5, h[1]), r: 4 }; }
  // what was saved: apply it now (the AI models apply theirs when they arrive)
  for (const id of Object.keys(plan.edits)) if (id[0] !== "m") applyEdit(id, plan.edits[id]);
  buildAdded(); if (plan.look287 && sky.setLook) sky.setLook(plan.look287);
  return api;
}

// ---- the camera timeline: keyframes {t, p, q, fov}; a smooth curve through the positions, the turns eased between keys ----
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export function camAt(T, shot, t) {
  const keys = shot && shot.keys; if (!keys || !keys.length) return null;
  const dur = Math.max(0.5, shot.dur || 15); let tt = Math.max(0, Math.min(dur, t));
  if (shot.ease !== "linear" && keys.length > 1) { const a = keys[0].t, b = keys[keys.length - 1].t; if (b > a && tt > a && tt < b) tt = a + easeIO((tt - a) / (b - a)) * (b - a); }
  const V = (k) => new T.Vector3(k.p[0], k.p[1], k.p[2]), Q = (k) => new T.Quaternion(k.q[0], k.q[1], k.q[2], k.q[3]).normalize();
  if (keys.length === 1 || tt <= keys[0].t) return { p: V(keys[0]), q: Q(keys[0]), fov: keys[0].fov || 50 };
  const L = keys[keys.length - 1]; if (tt >= L.t) return { p: V(L), q: Q(L), fov: L.fov || 50 };
  let i = 0; while (i < keys.length - 2 && keys[i + 1].t <= tt) i++;
  const a = keys[i], b = keys[i + 1], u = (tt - a.t) / Math.max(1e-6, b.t - a.t);
  const p = keys.length > 2 ? new T.CatmullRomCurve3(keys.map(V), false, "centripetal").getPoint((i + u) / (keys.length - 1)) : V(a).lerp(V(b), u);
  return { p, q: Q(a).slerp(Q(b), u), fov: (a.fov || 50) + ((b.fov || 50) - (a.fov || 50)) * u };
}
// ready camera moves around what matters (Orbit · Dolly in · Crane up · Fly over · Pan · Reveal)
export const PRESETS287 = ["orbit", "dolly", "crane", "flyover", "pan", "reveal"];
export function shotPreset(T, kind, dur, ctr, cam) {
  dur = Math.max(1, Math.min(60, +dur || 15)); const { c, r } = ctr, o = new T.Object3D(), keys = [], fov = cam ? cam.fov : 50;
  const look = (x, y, z, tx = c.x, ty = c.y, tz = c.z) => { o.position.set(x, y, z); o.lookAt(tx, ty, tz); return { p: [x, y, z].map(r3), q: [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w], fov }; };
  const yaw0 = cam ? Math.atan2(cam.position.x - c.x, cam.position.z - c.z) : 0.6, D = r * 2.6 + 3;
  const at = (a, d, h) => [c.x + Math.sin(a) * d, c.y + h, c.z + Math.cos(a) * d];
  if (kind === "orbit") for (let i = 0; i <= 8; i++) { const [x, y, z] = at(yaw0 + (i / 8) * Math.PI * 2, D, r * 0.6 + 0.8); keys.push({ t: (i / 8) * dur, ...look(x, y, z) }); }
  else if (kind === "dolly") { const [x0, y0, z0] = at(yaw0, D * 1.5, r * 0.5 + 0.6), [x1, y1, z1] = at(yaw0, r * 1.3 + 1.2, r * 0.35 + 0.4); keys.push({ t: 0, ...look(x0, y0, z0) }, { t: dur, ...look(x1, y1, z1) }); }
  else if (kind === "crane") { const [x0, y0, z0] = at(yaw0, D, 0.4), [x1, y1, z1] = at(yaw0 + 0.35, D * 1.1, r * 2.2 + 4); keys.push({ t: 0, ...look(x0, y0, z0) }, { t: dur * 0.5, ...look(...at(yaw0 + 0.18, D * 1.05, r * 1.1 + 2)) }, { t: dur, ...look(x1, y1, z1) }); }
  else if (kind === "flyover") { const [x0, y0, z0] = at(yaw0, D * 1.8, r * 1.5 + 3), [x2, y2, z2] = at(yaw0 + Math.PI, D * 1.8, r * 1.5 + 3); keys.push({ t: 0, ...look(x0, y0, z0) }, { t: dur * 0.5, ...look(c.x + 0.01, c.y + r * 2.4 + 5, c.z + 0.01, c.x + Math.sin(yaw0 + Math.PI) * D, c.y, c.z + Math.cos(yaw0 + Math.PI) * D) }, { t: dur, ...look(x2, y2, z2) }); }
  else if (kind === "pan") { const [x, y, z] = at(yaw0, D * 1.2, r * 0.5 + 0.7), side = (s) => [c.x + Math.cos(yaw0) * r * 2.5 * s, c.y, c.z - Math.sin(yaw0) * r * 2.5 * s]; keys.push({ t: 0, ...look(x, y, z, ...side(-1)) }, { t: dur, ...look(x, y, z, ...side(1)) }); }
  else { const [x0, y0, z0] = at(yaw0 + 0.9, r * 0.9 + 0.8, 0.3), [x1, y1, z1] = at(yaw0, D * 1.3, r * 0.9 + 1.5); keys.push({ t: 0, ...look(x0, y0, z0, x0 + Math.sin(yaw0 + 0.9) * 2, y0 + 0.2, z0 + Math.cos(yaw0 + 0.9) * 2) }, { t: dur * 0.35, ...look(...at(yaw0 + 0.5, r * 1.6 + 1.5, r * 0.5 + 0.6)) }, { t: dur, ...look(x1, y1, z1) }); }
  for (const k of keys) { k.t = r3(k.t); k.q = k.q.map((v) => Math.round(v * 1e5) / 1e5); }
  return { dur, ease: "smooth", keys };
}
