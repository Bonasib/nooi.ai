/*
 * build_pipeline.jsx — After Effects 2023 (23.0) and later.
 * Reads a project spec (schemas/project_spec.schema.json) and builds: one master comp, one precomp per scene, camera rigs, impacts, markers, sound.
 *
 * Running it again is safe. Every item and layer it makes carries a tag in its comment ("forge:<project>:<key>"). On the next run tagged layers
 * are replaced, layers YOU added stay where they are, and nothing is made twice. FORGE.mode = "version" keeps the old build and makes a new one.
 *
 * Settings (all optional), set before the file is run:
 *   var FORGE = { spec: "/path/to/project.json", dryRun: false, mode: "update", silent: false };
 * Without `spec` it asks for the file. ExtendScript is ECMAScript 3: no let, no arrow functions, no JSON object.
 */
(function forgeBuild(global) {
  "use strict";
  var OPT = global.FORGE || {}, TAG = "forge:", MIN_AE = 23;
  var report = { made: [], updated: [], missing: [], notes: [], kept: 0 };
  var HERE = new File($.fileName).parent, ROOT = HERE.parent;

  // ---------------------------------------------------------------- small helpers
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function or(v, d) { return v === undefined || v === null ? d : v; }
  function each(a, f) { var i; for (i = 0; a && i < a.length; i++) { f(a[i], i); } }
  function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
  function fail(s) { throw new Error("FORGE: " + s); }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  /** The same numbers on every run and every computer. */
  function Random(seed) { var s = (seed * 2654435761) % 4294967296; if (s < 0) { s += 4294967296; } this.next = function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

  /** A strict JSON reader: a spec is data and is never run as code. */
  function readJson(src) {
    var i = 0, n = src.length;
    function stop(m) { var line = src.slice(0, i).split("\n").length; fail("the spec isn't valid JSON (line " + line + "): " + m); }
    function white() { while (i < n && " \t\r\n\uFEFF".indexOf(src.charAt(i)) >= 0) { i++; } }
    function text() {
      var o = "", c, u; i++;
      while (i < n) {
        c = src.charAt(i++);
        if (c === "\"") { return o; }
        if (c !== "\\") { o += c; continue; }
        c = src.charAt(i++);
        if (c === "u") { u = src.substr(i, 4); if (!/^[0-9a-fA-F]{4}$/.test(u)) { stop("a wrong \\u"); } o += String.fromCharCode(parseInt(u, 16)); i += 4; }
        else if (c === "n") { o += "\n"; } else if (c === "t") { o += "\t"; } else if (c === "r") { o += "\r"; } else if (c === "b") { o += "\b"; } else if (c === "f") { o += "\f"; }
        else if (c === "\"" || c === "\\" || c === "/") { o += c; } else { stop("a wrong escape"); }
      }
      stop("text without an end"); return "";
    }
    function value() {
      var c, o, k, m; white(); c = src.charAt(i);
      if (c === "{") {
        o = {}; i++; white(); if (src.charAt(i) === "}") { i++; return o; }
        while (true) { white(); if (src.charAt(i) !== "\"") { stop("a name in quotes is expected"); } k = text(); white(); if (src.charAt(i++) !== ":") { stop("':' is expected"); } o[k] = value(); white(); c = src.charAt(i++); if (c === "}") { return o; } if (c !== ",") { stop("',' or '}' is expected"); } }
      }
      if (c === "[") { o = []; i++; white(); if (src.charAt(i) === "]") { i++; return o; } while (true) { o.push(value()); white(); c = src.charAt(i++); if (c === "]") { return o; } if (c !== ",") { stop("',' or ']' is expected"); } } }
      if (c === "\"") { return text(); }
      m = /^(true|false|null|-?\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(src.substr(i, 40)); if (!m) { stop("nothing readable"); }
      i += m[0].length; return m[0] === "true" ? true : (m[0] === "false" ? false : (m[0] === "null" ? null : Number(m[0])));
    }
    var v = value(); white(); if (i < n) { stop("something after the end"); } return v;
  }
  function readText(f) { var s; f.encoding = "UTF-8"; if (!f.open("r")) { fail("can't open " + f.fsName + " (" + f.error + ")"); } s = f.read(); f.close(); return s; }

  // ---------------------------------------------------------------- expressions from the library, with their settings
  var EXPR = {};
  function loadExpressions() {
    var src = readText(new File(HERE.fsName + "/expressions_library.js")).split("\r\n").join("\n"), re = /\/\/ @expr (\w+)\n([\s\S]*?)\n\/\/ @end/g, m;
    while ((m = re.exec(src)) !== null) { EXPR[m[1]] = m[2]; }
  }
  function expression(name, settings) {
    var s = EXPR[name], k, re; if (!s) { fail("no expression called " + name); }
    for (k in settings) { if (has(settings, k)) { re = new RegExp("var " + k + " = [^;]*;(\\s*// @param)"); if (!re.test(s)) { fail(name + " has no setting " + k); } s = s.replace(re, "var " + k + " = " + (typeof settings[k] === "string" ? "\"" + settings[k].replace(/["\\\n]/g, "") + "\"" : settings[k]) + ";$1"); } }
    return s;
  }
  function express(prop, name, settings) { if (!prop || !prop.canSetExpression) { report.notes.push("the expression " + name + " couldn't be set"); return; } prop.expression = expression(name, settings || {}); if (prop.expressionError) { report.notes.push(name + ": " + prop.expressionError); } }

  // ---------------------------------------------------------------- what is checked before anything is touched (tools/validate_spec.py checks more)
  function check(S) {
    var ids = {}, end;
    if (S.version !== 1) { fail("spec version 1 is expected"); } if (!/^[A-Za-z0-9_-]{1,48}$/.test(S.id || "")) { fail("the spec needs a plain id"); }
    each(["fps", "width", "height", "duration_frames"], function (k) { if (typeof S[k] !== "number" || !(S[k] > 0)) { fail("the spec needs " + k); } });
    if (!S.scenes || !S.scenes.length) { fail("the spec has no scenes"); }
    each(S.scenes, function (q) { if (!q.id || ids["#" + q.id]) { fail("scene ids are missing or used twice: " + q.id); } ids["#" + q.id] = 1; if (!(q.duration_frames > 0)) { fail("scene " + q.id + " has no length"); } end = q.start_frame + q.duration_frames; if (end > S.duration_frames) { fail("scene " + q.id + " runs past the end of the film"); } });
  }
  function assetFile(path) { if (!/^assets\/[A-Za-z0-9_.\/ -]+$/.test(path) || path.indexOf("..") >= 0) { fail("an asset has to be inside assets/: " + path); } return new File(ROOT.fsName + "/" + path); }
  var SOUND = [".wav", ".aif", ".aiff", ".mp3"];
  /** The cue's own file, else assets/<kind>/<name>.<any sound type>. */
  function soundFile(c, kind, name) { var f, i; if (c.file) { f = assetFile(c.file); return f.exists ? f : null; } for (i = 0; i < SOUND.length; i++) { f = new File(ROOT.fsName + "/assets/" + kind + "/" + name + SOUND[i]); if (f.exists) { return f; } } return null; }
  function wanted(c, kind, name) { return c.file || "assets/" + kind + "/" + name + ".wav"; }

  // ---------------------------------------------------------------- the project: found by tag, never by name
  var S, FPS, W, H, PID, suffix = "";
  function key(k) { return TAG + PID + ":" + k; }
  function findItem(k) { var i, it; for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it.comment === key(k)) { return it; } } return null; }
  function folder(k, name, parent) { var f = findItem(k); if (!f) { f = app.project.items.addFolder(name); f.comment = key(k); } if (parent) { f.parentFolder = parent; } return f; }
  /** Takes away the layers this script made, and the solids nobody uses any more. What was added by hand stays. */
  function clear(comp) {
    var i, l, src; for (i = comp.numLayers; i >= 1; i--) { l = comp.layer(i); if (String(l.comment).indexOf(TAG) !== 0) { report.kept++; continue; } src = l.source || null; l.locked = false; l.remove(); if (src && src.mainSource && src.mainSource instanceof SolidSource && src.usedIn.length === 0) { src.remove(); } }
    var m = comp.markerProperty, j; for (j = m.numKeys; j >= 1; j--) { if (isOurs(m.keyValue(j))) { m.removeKey(j); } }
  }
  function isOurs(v) { var p = v.getParameters(); return !!p && p.forge === PID; }
  function compFor(k, name, frames, parent) {
    var c = findItem(k), sec = frames / FPS;
    if (c && !(c instanceof CompItem)) { fail("the item tagged " + k + " isn't a comp"); }
    if (c) { clear(c); c.width = W; c.height = H; c.frameRate = FPS; c.duration = sec; c.workAreaStart = 0; c.workAreaDuration = sec; report.updated.push(name); } else { c = app.project.items.addComp(name, W, H, 1, sec, FPS); c.comment = key(k); report.made.push(name); }
    c.name = name; c.parentFolder = parent; c.motionBlur = or(S.settings && S.settings.motion_blur, true); c.shutterAngle = 180; return c;
  }
  function footage(f, k, parent) { var it = findItem(k); if (it && it.file && it.file.fsName === f.fsName) { return it; } if (it) { it.replace(f); return it; } it = app.project.importFile(new ImportOptions(f)); it.comment = key(k); it.parentFolder = parent; return it; }
  function marker(comp, frame, text, params, label) { var v = new MarkerValue(text), p = params || {}; p.forge = PID; v.setParameters(p); if (label) { v.label = label; } var m = comp.markerProperty, t = frame / FPS, n = 0;
    /* two markers can't stand at one time: the next goes a sixth of a frame on */ while (n < 5 && m.numKeys && Math.abs(m.keyTime(m.nearestKeyIndex(t)) - t) < 0.1 / FPS) { t += 1 / 6 / FPS; n++; }
    m.setValueAtTime(t, v); }

  // ---------------------------------------------------------------- layers
  function mine(l, name, k) { l.name = name; l.comment = key(k || "layer"); return l; }
  function tr(l, n) { return l.property("ADBE Transform Group").property(n); }
  function pos(l) { return tr(l, "ADBE Position"); } function scl(l) { return tr(l, "ADBE Scale"); } function rot(l) { return tr(l, "ADBE Rotate Z"); } function opa(l) { return tr(l, "ADBE Opacity"); }
  function px(x, y) { return [x * W, y * H]; }
  function span(l, e, sc) { var a = or(e.start, 0), b = or(e.end, sc.duration_frames); l.startTime = 0; l.inPoint = a / FPS; l.outPoint = Math.max(a + 1, b) / FPS; return a; }
  /** keys: [[frame, value], …]; they ease out of speed (never flat): `snap` 0 to 100 is how hard. */
  function keys(p, list, snap) {
    var i, n, e, d; for (i = 0; i < list.length; i++) { p.setValueAtTime(list[i][0] / FPS, list[i][1]); }
    for (i = 1; i <= p.numKeys; i++) { n = []; d = p.propertyValueType === PropertyValueType.TwoD ? 2 : (p.propertyValueType === PropertyValueType.ThreeD ? 3 : 1); for (e = 0; e < d; e++) { n.push(new KeyframeEase(0, i === 1 ? 20 : or(snap, 82))); } p.setInterpolationTypeAtKey(i, KeyframeInterpolationType.BEZIER); p.setTemporalEaseAtKey(i, n); }
  }
  /** An effect by its match name; one that this After Effects lacks is reported, not fatal. */
  function effect(l, match, name, values) { var g = l.property("ADBE Effect Parade"), f, k; if (!g || !g.canAddProperty(match)) { report.notes.push("the effect " + match + " isn't here: " + l.name + " goes without it"); return null; } f = g.addProperty(match); f.name = name; for (k in values) { if (has(values, k)) { try { f.property(k).setValue(values[k]); } catch (err) { report.notes.push(name + " · " + k + ": " + err.message); } } } return f; }
  function solid(comp, name, color) { return mine(comp.layers.addSolid(color, name, W, H, 1, comp.duration), name); }
  function nul(comp, name) { var l = mine(comp.layers.addNull(comp.duration), name); pos(l).setValue([W / 2, H / 2]); tr(l, "ADBE Anchor Point").setValue([0, 0]); return l; }
  function path(points, closed, tin, tout) { var s = new Shape(), i, z = []; for (i = 0; i < points.length; i++) { z.push([0, 0]); } s.vertices = points; s.inTangents = tin || z; s.outTangents = tout || z; s.closed = closed; return s; }
  /** A shape layer holding paths. o: {fill, stroke, width, dash} */
  function drawn(comp, name, shapes, o) {
    var l = mine(comp.layers.addShape(), name), g = l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"), v, s;
    g.name = name; v = g.property("ADBE Vectors Group"); each(shapes, function (q) { v.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(q); });
    if (o.stroke) { s = v.addProperty("ADBE Vector Graphic - Stroke"); s.property("ADBE Vector Stroke Color").setValue(o.stroke); s.property("ADBE Vector Stroke Width").setValue(o.width); s.property("ADBE Vector Stroke Line Cap").setValue(2); s.property("ADBE Vector Stroke Line Join").setValue(2); if (o.dash) { s.property("ADBE Vector Stroke Dashes").addProperty("ADBE Vector Stroke Dash 1").setValue(o.dash); } }
    if (o.fill) { v.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(o.fill); }
    pos(l).setValue([0, 0]); return l;
  }
  function trimmed(l, from, to) { var v = l.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group"), t = v.addProperty("ADBE Vector Filter - Trim"); keys(t.property("ADBE Vector Trim End"), [[from, 0], [to, 100]], 70); }
  function depth(l, e) { express(pos(l), "parallax", { depth: or(e.depth, 0.4) }); }
  function shadow(l, k) { effect(l, "ADBE Drop Shadow", "Contact shadow", { "ADBE Drop Shadow-0002": 90, "ADBE Drop Shadow-0003": 150, "ADBE Drop Shadow-0004": H * 0.012 * k, "ADBE Drop Shadow-0005": H * 0.03 * k }); }
  function boil(l, much) { if (S.settings && S.settings.paper_boil) { express(rot(l), "paper_boil", { degrees: much }); } }
  /** A torn outline round 0,0. */
  function torn(w, h, R) { var p = [], j = Math.min(w, h) * 0.022; function side(x0, y0, x1, y1) { var n = Math.max(8, Math.round(Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / (H * 0.02))), i, q; for (i = 0; i < n; i++) { q = i / n; p.push([x0 + (x1 - x0) * q + (R.next() - 0.5) * j, y0 + (y1 - y0) * q + (R.next() - 0.5) * j]); } } side(-w / 2, -h / 2, w / 2, -h / 2); side(w / 2, -h / 2, w / 2, h / 2); side(w / 2, h / 2, -w / 2, h / 2); side(-w / 2, h / 2, -w / 2, -h / 2); return path(p, true); }

  // ---------------------------------------------------------------- the elements
  function text(comp, e, P, style) {
    var l = mine(comp.layers.addText(e.text), e.id), p = l.property("ADBE Text Properties").property("ADBE Text Document"), d = p.value, role = or(e.role, "headline"), F = S.fonts || {}, r, al = or(e.align, "center"), ap;
    d.resetCharStyle(); d.fontSize = or(e.size, 0.1) * H; d.fillColor = rgb(or(e.color, P.ink)); d.applyFill = true; d.applyStroke = role === "callout"; if (d.applyStroke) { d.strokeColor = rgb(P.background); d.strokeWidth = d.fontSize * 0.14; d.strokeOverFill = false; }
    d.font = role === "serif" ? or(F.serif, "PlayfairDisplay-Black") : (role === "note" ? or(F.hand, "Caveat-Bold") : or(F.sans, "Oswald-Bold")); d.justification = al === "left" ? ParagraphJustification.LEFT_JUSTIFY : (al === "right" ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.CENTER_JUSTIFY); p.setValue(d);
    if (p.value.font !== d.font) { report.notes.push("the font " + d.font + " isn't installed: " + e.id + " uses " + p.value.font); }
    r = l.sourceRectAtTime(0, false); ap = [al === "left" ? r.left : (al === "right" ? r.left + r.width : r.left + r.width / 2), r.top + r.height / 2]; tr(l, "ADBE Anchor Point").setValue(ap); pos(l).setValue(px(or(e.x, 0.5), or(e.y, 0.5))); rot(l).setValue(or(e.rotation, role === "note" ? -2 : 0));
    var a = span(l, e, this.scene); if (role === "callout" || style === "painterly_action_fx") { express(scl(l), "elastic_in", { squash: 0.3 }); l.motionBlur = true; } else { keys(scl(l), [[a, [86, 86]], [a + 9, [100, 100]]], 88); express(scl(l), "overshoot", {}); keys(opa(l), [[a, 0], [a + 5, 100]], 60); } depth(l, e); return l;
  }
  function highlighter(comp, e, P) {
    var w = or(e.w, 0.4) * W, h = or(e.h, 0.12) * H, R = new Random(S.seed + 11), j = h * 0.06, pts = [[-w / 2, -h / 2 + R.next() * j], [0, -h / 2 - R.next() * j], [w / 2, -h / 2 + R.next() * j], [w / 2 - h * 0.1, 0], [w / 2 + R.next() * j, h / 2], [0, h / 2 + R.next() * j], [-w / 2 + h * 0.08, h / 2]];
    var l = drawn(comp, e.id, [path(pts, true)], { fill: rgb(or(e.color, P.accent)) }), a; l.blendingMode = BlendingMode.MULTIPLY; tr(l, "ADBE Anchor Point").setValue([-w / 2, 0]); pos(l).setValue([or(e.x, 0.5) * W - w / 2, or(e.y, 0.5) * H]); rot(l).setValue(or(e.rotation, -0.6)); a = span(l, e, this.scene); keys(scl(l), [[a, [0, 100]], [a + 11, [100, 100]]], 85); return l;
  }
  function arrow(comp, e, P) {
    var q = e.points || [[0.3, 0.7], [0.5, 0.8], [0.7, 0.5]], A = px(q[0][0], q[0][1]), B = px(q[1][0], q[1][1]), C = px(q[2][0], q[2][1]), w = H * 0.007, k = 2 / 3, l, a, head, an, z = H * 0.035, c = rgb(or(e.color, P.support));
    l = drawn(comp, e.id, [path([A, C], false, [[0, 0], [(B[0] - C[0]) * k, (B[1] - C[1]) * k]], [[(B[0] - A[0]) * k, (B[1] - A[1]) * k], [0, 0]])], { stroke: c, width: w }); a = span(l, e, this.scene); trimmed(l, a, a + 14); effect(l, "ADBE Turbulent Displace", "By hand", { "ADBE Turbulent Displace-0002": 8, "ADBE Turbulent Displace-0003": 40 });
    an = Math.atan2(C[1] - B[1], C[0] - B[0]); head = drawn(comp, e.id + " head", [path([[-z, -z * 0.6], [0, 0], [-z, z * 0.6]], false)], { stroke: c, width: w }); pos(head).setValue(C); rot(head).setValue(an * 180 / Math.PI); span(head, { start: a + 11, end: e.end }, this.scene); keys(scl(head), [[a + 11, [0, 0]], [a + 17, [100, 100]]], 88); express(scl(head), "overshoot", {}); return l;
  }
  function cutout(comp, e, P, style) {
    var f = e.asset ? assetFile(e.asset) : null, l, h = or(e.h, 0.6) * H, w, a, s, m; if (f && f.exists) { l = mine(comp.layers.add(footage(f, "file:" + e.asset, this.assets)), e.id); s = h / l.source.height * 100; w = l.source.width * s / 100; }
    else { if (e.asset) { missing(e.asset, "the cutout " + e.id); } w = or(e.w, 0.3) * W; l = drawn(comp, e.id + " (placeholder)", [torn(w, h, new Random(S.seed + 3))], { fill: rgb(P.support), stroke: rgb(P.accent), width: H * 0.008 }); s = 100; }
    pos(l).setValue(px(or(e.x, 0.5), or(e.y, 0.5))); rot(l).setValue(or(e.rotation, 0)); a = span(l, e, this.scene);
    if (style === "painterly_action_fx") { scl(l).setValue([s, s]); express(scl(l), "elastic_in", { squash: 0.55 }); l.motionBlur = true; } else { keys(scl(l), [[a, [s * 0.8, s * 0.8]], [a + 11, [s, s]]], 88); express(scl(l), "overshoot", {}); keys(opa(l), [[a, 0], [a + 4, 100]], 60); boil(l, 0.5); }
    shadow(l, 1 + or(e.depth, 0.5)); depth(l, e);
    if (e.matte) { m = drawn(comp, e.id + " matte", [torn(or(e.w, 0.3) * W, h, new Random(S.seed + 29))], { fill: [1, 1, 1] }); pos(m).setValue(px(or(e.x, 0.5), or(e.y, 0.5))); depth(m, e); span(m, e, this.scene); m.moveBefore(l); if (l.setTrackMatte) { l.setTrackMatte(m, TrackMatteType.ALPHA); } else { l.trackMatteType = TrackMatteType.ALPHA; } } return l;
  }
  function tornPaper(comp, e, P) { var w = or(e.w, 0.4) * W, h = or(e.h, 0.6) * H, l = drawn(comp, e.id, [torn(w, h, new Random(S.seed + 17))], { fill: rgb(or(e.color, "#FFFFFF")) }), a; pos(l).setValue(px(or(e.x, 0.5), or(e.y, 0.5))); rot(l).setValue(or(e.rotation, -2)); a = span(l, e, this.scene); keys(scl(l), [[a, [70, 70]], [a + 10, [100, 100]]], 88); express(scl(l), "overshoot", {}); keys(opa(l), [[a, 0], [a + 3, 100]], 50); shadow(l, 1); boil(l, 0.4); depth(l, e); effect(l, "ADBE Roughen Edges", "Torn edge", { "ADBE Roughen Edges-0003": 6, "ADBE Roughen Edges-0004": 2 }); return l; }
  function card(comp, e, P) { var w = or(e.w, 0.2) * W, h = or(e.h, 0.4) * H, x = or(e.x, 0.5), y = or(e.y, 0.5), me = this, l = drawn(comp, e.id, [path([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], true)], { fill: rgb(or(e.color, P.accent)) }), a; pos(l).setValue(px(x, y)); a = span(l, e, this.scene); keys(scl(l), [[a, [0, 100]], [a + 10, [100, 100]]], 88); express(scl(l), "overshoot", {}); shadow(l, 1); depth(l, e); each([[e.number, -0.34, 0.16, "headline", -0.32], [e.symbol, -0.03, 0.5, "serif", 0], [e.name, 0.35, 0.13, "headline", 0]], function (q, i) { if (q[0]) { text.call(me, comp, { id: e.id + " " + ["number", "symbol", "name"][i], text: q[0], role: q[3], color: P.ink, size: h * q[2] / H, x: x + q[4] * w / W, y: y + q[1] * h / H, start: a + 5 + i * 2, end: e.end, depth: e.depth }, P, "vox_editorial"); } }); return l; }
  function speedLines(comp, e, P) { var R = new Random(S.seed + 41), p = [], i, y, x, len, l, a; for (i = 0; i < 46; i++) { y = R.next() * H; x = R.next() * W * 1.4 - W * 0.2; len = W * (0.12 + R.next() * 0.4); p.push(path([[x, y], [x + len, y - H * 0.004], [x + len, y + H * 0.004]], true)); } l = drawn(comp, e.id, p, { fill: rgb(or(e.color, P.ink)) }); a = span(l, e, this.scene); keys(pos(l), [[a, [-W * 0.9, 0]], [or(e.end, a + 24), [W * 0.9, 0]]], 30); opa(l).setValue(70); effect(l, "ADBE Motion Blur", "Smear", { "ADBE Motion Blur-0001": 90, "ADBE Motion Blur-0002": 60 }); return l; }
  function slash(comp, e, P) { var q = e.points || [[0.1, 0.2], [0.5, 0.4], [0.9, 0.8]], A = px(q[0][0], q[0][1]), B = px(q[1][0], q[1][1]), C = px(q[2][0], q[2][1]), k = 2 / 3, n = H * 0.05, l, a, v, t; /* two curves that meet at both ends: thick in the middle */ l = drawn(comp, e.id, [path([A, C], true, [[(B[0] + n - A[0]) * k, (B[1] + n - A[1]) * k], [(B[0] - C[0]) * k, (B[1] - C[1]) * k]], [[(B[0] - A[0]) * k, (B[1] - A[1]) * k], [(B[0] + n - C[0]) * k, (B[1] + n - C[1]) * k]])], { fill: rgb(or(e.color, P.accent)), stroke: [1, 1, 1], width: H * 0.004 }); l.blendingMode = BlendingMode.SCREEN; a = span(l, { start: e.start, end: or(e.end, or(e.start, 0) + 20) }, this.scene); v = l.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group"); t = v.addProperty("ADBE Vector Filter - Trim"); keys(t.property("ADBE Vector Trim End"), [[a, 0], [a + 5, 100]], 40); keys(t.property("ADBE Vector Trim Start"), [[a + 5, 0], [a + 16, 100]], 75); effect(l, "ADBE Glo2", "Glow", { "ADBE Glo2-0003": H * 0.04, "ADBE Glo2-0004": 1.4 }); return l; }
  function embers(comp, e, P) { var R = new Random(S.seed + 53), i, l, a, b, x, y, z, last; for (i = 0; i < 18; i++) { z = H * (0.004 + R.next() * 0.008); l = drawn(comp, e.id + " " + (i + 1), [path([[0, -z * 1.6], [z, 0], [0, z * 1.6], [-z, 0]], true)], { fill: rgb(or(e.color, i % 3 ? P.accent2 : P.support)) }); a = span(l, e, this.scene); b = or(e.end, this.scene.duration_frames); x = R.next() * W; y = H * (0.6 + R.next() * 0.5); keys(pos(l), [[a, [x, y]], [b, [x + (R.next() - 0.3) * W * 0.3, y - H * (0.5 + R.next() * 0.7)]]], 20); keys(rot(l), [[a, 0], [b, 720 * (R.next() - 0.5)]], 20); l.blendingMode = BlendingMode.ADD; l.motionBlur = true; last = l; } return last; }
  function smoke(comp, e, P) { var l = solid(comp, e.id, rgb(P.ink)), a = span(l, e, this.scene), b = Math.min(a + 24, this.scene.duration_frames), fx = effect(l, "ADBE Fractal Noise", "Smoke", { "ADBE Fractal Noise-0004": 180, "ADBE Fractal Noise-0005": -10 }); if (fx) { l.blendingMode = BlendingMode.SCREEN; } keys(opa(l), [[a, 0], [Math.round((a + b) / 2), 100], [b, 100]], 60); keys(scl(l), [[a, [140, 140]], [b, [240, 240]]], 40); return l; }
  var ELEMENT = { text: text, highlighter: highlighter, arrow: arrow, cutout: cutout, torn_paper: tornPaper, card: card, speed_lines: speedLines, slash_arc: slash, embers: embers, smoke_wipe: smoke };

  // ---------------------------------------------------------------- impacts: shards, cracks, debris, a flash, a split of the colours
  function impact(comp, q, P, sc) {
    var R = new Random(S.seed * 7 + q.frame), c = px(or(q.x, 0.5), or(q.y, 0.5)), k = or(q.strength, 0.7), n = { glass_shatter: 22, ground_crack: 16, ice_shards: 18, clash: 14, hit: 10 }[q.type], col = { glass_shatter: P.accent, ground_crack: P.support, ice_shards: P.accent, clash: P.accent2, hit: P.ink }[q.type], i, l, an, r, z, pts, len = Math.round(FPS * 0.9), end = Math.min(sc.duration_frames, q.frame + len), cracks, x, y, s;
    for (i = 0; i < n; i++) {
      an = (i + R.next()) / n * Math.PI * 2; if (q.type === "ground_crack") { an = -Math.PI * (0.08 + 0.84 * R.next()); } r = H * (0.35 + R.next() * 0.75) * (0.5 + k); z = H * (0.014 + R.next() * 0.05) * (0.6 + k);
      pts = q.type === "ice_shards" ? [[0, -z * 2.2], [z * 0.5, 0], [0, z * 0.8], [-z * 0.5, 0]] : [[-z * R.next(), -z * 0.8], [z * (0.5 + R.next() * 0.6), -z * 0.2], [z * 0.2, z * (0.4 + R.next() * 0.6)]];
      l = drawn(comp, q.id + " shard " + (i + 1), [path(pts, true)], { fill: rgb(i % 4 === 0 ? P.ink : col) }); l.inPoint = q.frame / FPS; l.outPoint = Math.max(q.frame + 1, end) / FPS; l.motionBlur = true;
      keys(pos(l), [[q.frame, c], [end, [c[0] + Math.cos(an) * r, c[1] + Math.sin(an) * r + H * 0.25 * (q.type === "ice_shards" ? 0.4 : 1)]]], 92); keys(rot(l), [[q.frame, an * 180 / Math.PI + 90], [end, an * 180 / Math.PI + 90 + (R.next() - 0.5) * 540]], 60); keys(opa(l), [[q.frame, 100], [q.frame + Math.round(len * 0.6), 100], [end, 0]], 30); if (q.type !== "ground_crack") { opa(l).setValueAtTime(q.frame / FPS, 92); }
    }
    if (q.type === "ground_crack" || q.type === "glass_shatter") { cracks = []; for (i = 0; i < 9; i++) { an = q.type === "ground_crack" ? -0.35 + i / 8 * (Math.PI + 0.7) + Math.PI * 0 : i / 9 * Math.PI * 2; x = c[0]; y = c[1]; pts = [[x, y]]; for (s = 0; s < 5; s++) { x += Math.cos(an + (R.next() - 0.5) * 0.9) * H * 0.09 * (0.5 + k); y += Math.sin(an + (R.next() - 0.5) * 0.9) * H * (q.type === "ground_crack" ? 0.03 : 0.09) * (0.5 + k); pts.push([x, y]); } cracks.push(path(pts, false)); } l = drawn(comp, q.id + " cracks", cracks, { stroke: rgb(q.type === "ground_crack" ? P.background : P.ink), width: H * 0.006 }); l.inPoint = q.frame / FPS; trimmed(l, q.frame, q.frame + 5); }
    if (q.flash) { l = solid(comp, q.id + " flash", [1, 1, 1]); l.blendingMode = BlendingMode.SCREEN; l.inPoint = q.frame / FPS; l.outPoint = Math.min(sc.duration_frames, q.frame + 7) / FPS; keys(opa(l), [[q.frame, 90 * k], [q.frame + 6, 0]], 70); }
    if (q.chromatic) { l = solid(comp, q.id + " colour split", [0.5, 0.5, 0.5]); l.adjustmentLayer = true; l.inPoint = q.frame / FPS; l.outPoint = Math.min(sc.duration_frames, q.frame + 9) / FPS; var v = effect(l, "ADBE VR Chromatic Aberrations", "Colour split", {}); if (!v) { report.notes.push("put a colour-split effect on \"" + l.name + "\": its time is already right"); } keys(opa(l), [[q.frame, 100], [q.frame + 8, 0]], 50); }
  }
  function dots(comp, P) { var l = drawn(comp, "Dotted grid", [path([[-1.6, 0], [0, -1.6], [1.6, 0], [0, 1.6]], true)], { fill: rgb(P.ink) }), root = l.property("ADBE Root Vectors Group"), g = H / 27, i, r, t, n = [Math.ceil(W / g) + 1, Math.ceil(H / g) + 1]; for (i = 0; i < 2; i++) { r = root.addProperty("ADBE Vector Filter - Repeater"); r.property("ADBE Vector Repeater Copies").setValue(n[i]); t = r.property("ADBE Vector Repeater Transform"); t.property("ADBE Vector Repeater Position").setValue(i ? [0, g] : [g, 0]); } opa(l).setValue(22); return l; }
  var PALETTE = { vox_editorial: { background: "#FAF7EE", ink: "#16140F", accent: "#F7D534", accent2: "#F5B800", support: "#1F4D3A" }, painterly_action_fx: { background: "#0E2A33", ink: "#FFF4D6", accent: "#36D6E7", accent2: "#FF6A2B", support: "#F2C14E" } };
  function palette(style) { var d = PALETTE[style], m = (S.palettes || {})[style] || {}, o = {}, k; for (k in d) { if (has(d, k)) { o[k] = or(m[k], d[k]); } } return o; }

  function buildScene(sc, folders) {
    var style = or(sc.style, S.style_profile), P = palette(style), comp = compFor("scene:" + sc.id, S.id + "_" + sc.id + suffix, sc.duration_frames, folders.scenes), ctx = { scene: sc, assets: folders.assets }, par, l, made = {};
    l = solid(comp, "Ground", rgb(P.background)); if (sc.grid) { dots(comp, P); }
    par = nul(comp, "PARALLAX"); par.enabled = false; keys(pos(par), [[0, [W * 0.47, H / 2]], [sc.duration_frames - 1, [W * 0.53, H * 0.49]]], 15);
    each(sc.elements, function (e) { var f = ELEMENT[e.type]; if (!f) { fail("scene " + sc.id + ": no element type " + e.type); } made[e.id] = f.call(ctx, comp, e, P, style); });
    each(sc.impacts, function (q) { impact(comp, q, P, sc); marker(comp, q.frame, "IMPACT " + q.id, { strength: String(or(q.strength, 0.7)), type: q.type }, 1); });
    if (S.settings && S.settings.grain) { l = solid(comp, "Grain", [0.5, 0.5, 0.5]); l.adjustmentLayer = true; effect(l, "ADBE Noise2", "Grain", { "ADBE Noise2-0001": S.settings.grain * 22 }); if (S.settings.paper_boil && style === "vox_editorial") { effect(l, "ADBE Posterize Time", "On twelves (switch off for smooth grain)", { "ADBE Posterize Time-0001": 12 }).enabled = false; } }
    return comp;
  }
  /** How long the scene before is still seen while this one comes in. */
  function lead(sc) { var c = sc && sc.camera; return c && (c.move === "whip_in" || c.move === "drop_in") ? or(c.frames, 9) : 0; }
  var WAY = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
  /** The scene's camera: a null that the scene hangs from. Keys move it, IMPACT markers of the master shake it. */
  function camera(master, layer, sc, next) {
    var c = sc.camera || { move: "static" }, n = nul(master, "CAM " + sc.id), a = sc.start_frame, b = a + sc.duration_frames, f = or(c.frames, 9), m = or(c.amount, 0.4), d = WAY[or(c.direction, "left")], mid = [W / 2, H / 2], far = [mid[0] + d[0] * W * 1.05, mid[1] + d[1] * H * 1.05], extra = lead(next), e, o, t, l;
    n.inPoint = a / FPS; n.outPoint = (b + extra) / FPS; layer.parent = n; layer.motionBlur = true;
    if (c.move === "push" || c.move === "drift") { keys(scl(n), [[a, [100, 100]], [b, [100 + 14 * m, 100 + 14 * m]]], 15); } if (c.move === "pull") { keys(scl(n), [[a, [100 + 16 * m, 100 + 16 * m]], [b, [100, 100]]], 15); }
    if (c.move === "drift") { keys(pos(n), [[a, [mid[0] - W * 0.02 * m, mid[1]]], [b, [mid[0] + W * 0.02 * m, mid[1]]]], 15); }
    if (c.move === "whip_in") { keys(pos(n), [[a, far], [a + f, mid]], 92); } if (c.move === "whip_out") { keys(pos(n), [[b - f, mid], [b, [mid[0] * 2 - far[0], mid[1] * 2 - far[1]]]], 20); } if (c.move === "drop_in") { keys(pos(n), [[a, [mid[0], mid[1] - H * 1.05]], [a + f, mid]], 40); }
    if (extra && c.move !== "whip_out") { /* pushed out by the scene that comes */ e = next.camera; o = e.move === "drop_in" ? [0, -1] : WAY[or(e.direction, "left")]; keys(pos(n), [[b, pos(n).valueAtTime(b / FPS, true)], [b + extra, [mid[0] - o[0] * W * 1.05, mid[1] - o[1] * H * 1.05]]], e.move === "drop_in" ? 40 : 92); }
    if (or(c.shake, 0) > 0 || (sc.impacts && sc.impacts.length)) { express(pos(n), "decay_shake", { amount: or(c.shake, 0.6) }); }
    t = effect(layer, "ADBE Tile", "Edges go on (shake, whip)", { "ADBE Tile-0004": 130, "ADBE Tile-0005": 130, "ADBE Tile-0006": 1 });
    if (c.move === "whip_in" || c.move === "whip_out" || c.move === "drop_in") { l = effect(layer, "ADBE Motion Blur", "Whip blur", { "ADBE Motion Blur-0001": d[0] && c.move !== "drop_in" ? 90 : 0 }); if (l) { express(l.property("ADBE Motion Blur-0002"), "velocity_blur", { who: "CAM " + sc.id }); } } return n;
  }
  /** The picture stands still for some frames at an impact, then goes on and is in time again at the scene's end. */
  function freeze(layer, sc, extra) { var list = [], p, a = sc.start_frame, D = sc.duration_frames, last = (D - 1) / FPS; each(sc.impacts, function (q) { if (q.freeze_frames) { list.push(q); } }); if (!list.length && !extra) { return; } list.sort(function (x, y) { return x.frame - y.frame; }); layer.timeRemapEnabled = true; p = layer.property("ADBE Time Remapping"); each(list, function (q) { p.setValueAtTime((a + q.frame + 1) / FPS, (q.frame + 1) / FPS); p.setValueAtTime((a + q.frame + 1 + q.freeze_frames) / FPS, (q.frame + 1) / FPS); }); /* its last picture stays under the next scene while that one comes in */ p.setValueAtTime((a + D - 1) / FPS, last); p.setValueAtTime((a + D) / FPS, last); layer.outPoint = (a + D + extra) / FPS; }

  function missing(path, what) { var i; for (i = 0; i < report.missing.length; i++) { if (report.missing[i].path === path) { return; } } report.missing.push({ path: path, what: what }); }
  function db(g) { return [g, g]; }
  function soundLayer(master, c, f, k, name, g, folders) { var l = mine(master.layers.add(footage(f, "file:" + k, folders.audio)), name); l.startTime = c.frame / FPS; l.property("ADBE Audio Group").property("ADBE Audio Levels").setValue(db(g)); l.moveToEnd(); return l; }
  function sounds(master, folders) {
    each(S.sfx_cues, function (c) { var f = soundFile(c, "sfx", c.tag), l; marker(master, c.frame, "SFX " + c.tag, { id: c.id, gain_db: String(or(c.gain_db, 0)) }, 9); if (!f) { missing(wanted(c, "sfx", c.tag), "the sound " + c.tag); return; } l = soundLayer(master, c, f, f.name, "SFX " + c.id + " " + c.tag, or(c.gain_db, 0), folders); if (c.pan !== undefined || c.pan_to !== undefined) { var s = effect(l, "ADBE Aud Stereo Mixer", "Pan", {}), p0 = or(c.pan, 0), p1 = or(c.pan_to, p0), len = Math.round(FPS * 0.5); if (s) { keys(s.property("ADBE Aud Stereo Mixer-0001"), [[c.frame, 100 * Math.min(1, 1 - p0)], [c.frame + len, 100 * Math.min(1, 1 - p1)]], 30); keys(s.property("ADBE Aud Stereo Mixer-0002"), [[c.frame, 100 * Math.min(1, 1 + p0)], [c.frame + len, 100 * Math.min(1, 1 + p1)]], 30); } } });
    each(S.vo_cues, function (c) { var f = soundFile(c, "vo", c.id); marker(master, c.frame, "VO " + c.text, { id: c.id }, 3); if (!f) { missing(wanted(c, "vo", c.id), "the line \"" + c.text + "\""); return; } soundLayer(master, c, f, f.name, "VO " + c.id, or(c.gain_db, 0), folders); });
    if (S.music) { var f = assetFile(S.music.file); if (f.exists) { soundLayer(master, { frame: 0 }, f, f.name, "MUSIC", or(S.music.gain_db, -14), folders); } else { missing(S.music.file, "the music"); } }
  }

  function dryRun() {
    each(S.scenes, function (sc) { var n = 0; each(sc.elements, function (e) { n++; if (!ELEMENT[e.type]) { fail("scene " + sc.id + ": no element type " + e.type); } if (e.asset && !assetFile(e.asset).exists) { missing(e.asset, "the cutout " + e.id); } }); report.notes.push("would build " + S.id + "_" + sc.id + ": " + n + " elements, " + (sc.impacts ? sc.impacts.length : 0) + " impacts, " + sc.duration_frames + " frames"); });
    each(S.sfx_cues, function (c) { if (!soundFile(c, "sfx", c.tag)) { missing(wanted(c, "sfx", c.tag), "the sound " + c.tag); } }); each(S.vo_cues, function (c) { if (!soundFile(c, "vo", c.id)) { missing(wanted(c, "vo", c.id), "the line \"" + c.text + "\""); } });
  }
  function nextVersion() { var v = 1, base = S.id; while (true) { PID = base + "_v" + (v < 10 ? "00" : (v < 100 ? "0" : "")) + v; if (!findItem("master")) { suffix = PID.slice(base.length); return; } v++; } }
  function build() {
    var folders = {}, master, tops = [];
    folders.root = folder("folder", "FORGE " + S.id + suffix); folders.scenes = folder("folder:scenes", "Scenes", folders.root); folders.assets = folder("folder:assets", "Pictures", folders.root); folders.audio = folder("folder:audio", "Audio", folders.root);
    master = compFor("master", S.id + "_MASTER" + suffix, S.duration_frames, folders.root);
    each(S.scenes, function (sc, i) { var next = S.scenes[i + 1] && S.scenes[i + 1].start_frame === sc.start_frame + sc.duration_frames ? S.scenes[i + 1] : null, c = buildScene(sc, folders), l = mine(master.layers.add(c), "SCENE " + sc.id); l.startTime = sc.start_frame / FPS; l.inPoint = sc.start_frame / FPS; l.outPoint = (sc.start_frame + sc.duration_frames) / FPS; freeze(l, sc, lead(next)); camera(master, l, sc, next); tops.push(l); each(sc.impacts, function (q) { marker(master, sc.start_frame + q.frame, "IMPACT " + sc.id + "/" + q.id, { strength: String(or(q.strength, 0.7)) }, 1); }); });
    sounds(master, folders); return master;
  }
  function told(dry) {
    var o = [(dry ? "DRY RUN, nothing was changed" : "BUILT") + " · " + S.title, ""]; if (!dry) { o.push("new comps: " + report.made.length + " · updated: " + report.updated.length + " · layers of yours that were kept: " + report.kept); }
    if (report.missing.length) { o.push("", "MISSING FILES (" + report.missing.length + "), everything else is in place:"); each(report.missing, function (m) { o.push("  " + m.path + "  ·  " + m.what); }); } if (report.notes.length) { o.push("", "NOTES:"); each(report.notes, function (n) { o.push("  " + n); }); } return o.join("\n");
  }
  function keep(s) { var f = new File(HERE.fsName + "/build_report.txt"); f.encoding = "UTF-8"; try { if (f.open("w")) { f.write(s); f.close(); } } catch (err) { /* writing files is switched off in the preferences: the report is shown instead */ } }

  // ---------------------------------------------------------------- run
  var group = false, out;
  try {
    if (parseFloat(app.version) < MIN_AE) { fail("After Effects 2023 (23.0) or later is needed; this is " + app.version); }
    var file = OPT.spec ? new File(OPT.spec) : File.openDialog("Choose the project spec", "JSON:*.json"); if (!file) { return; } if (!file.exists) { fail("there is no file " + file.fsName); }
    S = readJson(readText(file)); check(S); S.scenes.sort(function (x, y) { return x.start_frame - y.start_frame; }); S.seed = or(S.seed, 1); S.sfx_cues = S.sfx_cues || []; S.vo_cues = S.vo_cues || []; FPS = S.fps; W = S.width; H = S.height; PID = S.id; loadExpressions();
    if (OPT.dryRun) { dryRun(); out = told(true); }
    else { if (!app.project) { app.newProject(); } app.beginUndoGroup("Forge: " + S.title); group = true; if (OPT.mode === "version") { nextVersion(); } var M = build(); if (!OPT.silent) { M.openInViewer(); } out = told(false); }
    keep(out); global.FORGE_REPORT = { ok: true, text: out, missing: report.missing, notes: report.notes, made: report.made, updated: report.updated, kept: report.kept }; if (!OPT.silent) { alert(out); }
  } catch (err) {
    out = trim(err.message || err) + (err.line ? " (line " + err.line + ")" : ""); global.FORGE_REPORT = { ok: false, text: out }; keep("FAILED · " + out); if (!OPT.silent) { alert(out + (group ? "\n\nUndo once to go back to how the project was." : "")); }
  } finally { if (group) { app.endUndoGroup(); } }
}($.global));
