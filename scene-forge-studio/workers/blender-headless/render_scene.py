#!/usr/bin/env python3
"""Renders a SceneGraph (scene_model.py) with Blender, headless.

    python render_scene.py --scene-json s.json --out-dir out [options]                          (the bpy module)
    blender --quiet --background --factory-startup --python-use-system-env --python render_scene.py -- --scene-json s.json …    (the program)

out-dir gets frames/frame_000000.png … (or video.mp4) and manifest.json, all at once: the work is done in a temporary folder beside it,
renamed when everything is there. It must not exist yet, or be empty.

stdout is JSON lines only — start · frame · encode · done · error · cancelled; Blender's own talk goes to stderr.
Exit codes: 0 done · 2 the request is wrong (arguments, scene, a file of it, out-dir) · 3 the render failed · 4 no GPU though --device gpu
· 143 cancelled (SIGTERM / SIGINT) · anything else: Blender itself stopped (a crash, out of memory, SIGKILL) — an error line still
comes. In none of these is anything left behind.

--cache-dir keeps every finished frame there under a hash of all that can change it, and takes the ones it finds: a second render draws
only what changed, one that died goes on where it stopped (frame events then say "reused").
"""
from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import math
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

VERSION = 1
OUT = None  # our own copy of stdout


def say(event: str, **more) -> None:
    os.write(OUT, (json.dumps({"event": event, **more}, ensure_ascii=False) + "\n").encode())


class Stop(Exception):
    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code


class Cancelled(Exception):
    pass


class Cancel:
    """SIGTERM / SIGINT. Python runs its handlers only between two of its own steps and a frame can take minutes inside Blender, so a
    thread hears the signal at once (the wake-up pipe) and, when the main thread can't stop by itself, cleans up and leaves."""

    def __init__(self):
        self.on = False
        self.tmp: Path | None = None
        self.child: subprocess.Popen | None = None
        self.left = threading.Event()

    def listen(self) -> None:
        r, w = os.pipe()
        os.set_blocking(w, False)
        signal.set_wakeup_fd(w, warn_on_full_buffer=False)
        for s in (signal.SIGTERM, signal.SIGINT):
            signal.signal(s, lambda *_: None)
        threading.Thread(target=self._wait, args=(r,), daemon=True).start()

    def _wait(self, r: int) -> None:
        while True:
            b = os.read(r, 1)
            if not b:
                return
            if b[0] in (signal.SIGTERM, signal.SIGINT):
                break
        self.on = True
        if self.child:
            self.child.kill()
        if self.left.wait(2):
            return
        self.clean()
        say("cancelled")
        self.clean()   # (a frame may have been written meanwhile)
        os._exit(143)

    def clean(self) -> None:
        if self.tmp:
            shutil.rmtree(self.tmp, ignore_errors=True)

    def check(self) -> None:
        if self.on:
            raise Cancelled


class Janitor:
    """A tiny process that waits for this one to end. Blender can stop the whole process at once (no graphics driver, out of memory);
    then no "finally" runs, so the temporary folder is removed from here, and the error said."""

    def __init__(self):
        r, self.w = os.pipe()
        if os.fork():
            os.close(r)
            return
        try:
            os.setsid()
            for x in (signal.SIGTERM, signal.SIGINT):
                signal.signal(x, signal.SIG_IGN)
            os.closerange(0, 3)
            os.close(self.w)
            data = b""
            while more := os.read(r, 4096):
                data += more
            tmp = os.fsdecode(data)
            if tmp and os.path.isdir(tmp):
                shutil.rmtree(tmp, ignore_errors=True)
                say("error", code=3, message="Blender itself stopped — a crash, not enough memory, or no graphics driver for EEVEE")
        finally:
            os._exit(0)

    def watch(self, tmp: Path) -> None:
        os.write(self.w, os.fsencode(tmp))


class Args(argparse.ArgumentParser):
    def error(self, message):
        raise Stop(2, message)


def arguments(argv: list[str]) -> argparse.Namespace:
    def res(v):
        try:
            w, h = (int(x) for x in v.lower().split("x"))
        except ValueError:
            raise argparse.ArgumentTypeError("WIDTHxHEIGHT") from None
        if not (16 <= w <= 8192 and 16 <= h <= 8192):
            raise argparse.ArgumentTypeError("16 to 8192 a side")
        return w, h

    def frames(v):
        a, _, b = v.partition("-")
        try:
            a = int(a)
            b = int(b) if b else a
        except ValueError:
            raise argparse.ArgumentTypeError("a-b") from None
        if a < 0 or b < a:
            raise argparse.ArgumentTypeError("a-b, from 0")
        return a, b

    def number(lo, hi, kind):
        def f(v):
            try:
                x = kind(v)
            except ValueError:
                raise argparse.ArgumentTypeError("a number") from None
            if not lo <= x <= hi:
                raise argparse.ArgumentTypeError(f"{lo} to {hi}")
            return x
        return f

    p = Args(prog="render_scene.py", allow_abbrev=False)
    p.add_argument("--scene-json", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--assets-dir")
    p.add_argument("--engine", choices=["cycles", "eevee"], default="cycles")
    p.add_argument("--samples", type=number(1, 4096, int), default=128)
    p.add_argument("--res", type=res, help="default: the scene's")
    p.add_argument("--fps", type=number(1, 240, float), help="default: the scene's; another rate shows the same movement in the same time")
    p.add_argument("--frames", type=frames, help="a-b, both included, counted from 0 at the output's fps; default: all")
    p.add_argument("--format", choices=["png", "mp4"], default="png")
    p.add_argument("--device", choices=["auto", "gpu", "cpu"], default="auto")
    p.add_argument("--threads", type=number(0, 1024, int), default=0)
    p.add_argument("--no-denoise", action="store_true")
    p.add_argument("--cache-dir", help="finished frames are kept here and used again; may be shared by several renders")
    p.add_argument("--cache-max-mb", type=number(1, 1e8, float), default=4096, help="the oldest kept frames go above this")
    return p.parse_args(argv)


# ---- movement: every value is worked out here for each frame, so a preview with the same rules shows exactly the same
EASE = {"easeIn": (0.42, 0.0, 1.0, 1.0), "easeOut": (0.0, 0.0, 0.58, 1.0), "easeInOut": (0.42, 0.0, 0.58, 1.0)}


def ease(kind, t: float) -> float:
    if kind == "linear":
        return t
    if kind == "hold":
        return 0.0
    x1, y1, x2, y2 = EASE.get(kind, kind) if isinstance(kind, str) else kind   # CSS cubic-bezier
    lo, hi = 0.0, 1.0
    for _ in range(50):
        u = (lo + hi) / 2
        if 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3 < t:
            lo = u
        else:
            hi = u
    u = (lo + hi) / 2
    return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3


def value_at(keys, f: float):
    if f <= keys[0].frame:
        return keys[0].value
    if f >= keys[-1].frame:
        return keys[-1].value
    lo, hi = 0, len(keys) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        lo, hi = (m, hi) if keys[m].frame <= f else (lo, m)
    a, b = keys[lo], keys[hi]
    e = ease(a.ease, (f - a.frame) / (b.frame - a.frame))
    if isinstance(a.value, tuple):
        return tuple(p + (q - p) * e for p, q in zip(a.value, b.value))
    return a.value + (b.value - a.value) * e


# ---- motion blur: Blender sees a shutter that is always open for one whole frame of its own, and what moves passes these five places in
# it; how far they are apart in the scene is the scene's shutter. (Blender takes keys closer than a hundredth of a frame for one.)
MOVES = {"position": "location", "rotation": "rotation_euler", "scale": "scale", "focalLength": "lens"}
OPEN = (-0.5, -0.25, 0.0, 0.25, 0.5)
STEPS = 3   # Cycles: 2^(3-1) + 1 = those five


class Frames:
    """What each frame of the output shows: the value of every track — with motion blur five of them for what moves — and its key."""

    def __init__(self, sg, fps: float):
        self.sg, self.rate, self.shutter, self.base = sg, sg.fps / fps, sg.motionBlur.shutter if sg.motionBlur.enabled else 0, None
        self.cuts = [[b.frame for a, b in zip(t.keys, t.keys[1:]) if a.ease == "hold"] for t in sg.tracks]

    def near(self, i: int, f: float, now: float):
        """The value at f for the frame around `now`. A jump (the end of a "hold") is a cut: nothing is smeared over it."""
        keys, cuts = self.sg.tracks[i].keys, self.cuts[i]
        k = bisect.bisect_right(cuts, now)
        if k and cuts[k - 1] > f:
            f = cuts[k - 1]
        elif k < len(cuts) and cuts[k] <= f:
            f = math.nextafter(cuts[k], 0)
        return value_at(keys, f)

    def at(self, n: int) -> tuple[bool, list]:
        """(does it need blur, the values). A frame in which nothing moves is drawn without it: the same picture, sooner."""
        now = n * self.rate
        still = [value_at(t.keys, now) for t in self.sg.tracks]
        if not self.shutter:
            return False, still
        out = [tuple(self.near(i, now + o * self.shutter * self.rate, now) for o in OPEN) if t.property in MOVES else v for i, (t, v) in enumerate(zip(self.sg.tracks, still))]
        if all(x == v for t, v, o in zip(self.sg.tracks, still, out) if t.property in MOVES for x in o):
            return False, still
        return True, out

    def describe(self, *how, words: dict, files: dict) -> None:
        """Everything a frame shows apart from its moment. Names, the length and the rate aren't in it; a value that a track moves isn't
        either (the frame's own values are): what is changed at the end of a scene leaves its beginning alone."""
        d = self.sg.model_dump(include={"transparent", "background", "nodes", "lights", "camera"})
        of = {"camera": d["camera"], **{x["id"]: x for x in [*d["nodes"], *d["lights"]]}}
        for n in d["nodes"]:
            del n["name"]
            if n["asset"]:
                n["asset"] = files[("glb", n["asset"])]
            if n["text"]:
                n["text"] = [words[n["id"]], n["text"]["extrude"], n["text"]["bevel"]]   # the drawn letters: they hold the size, the font and its version
        if d["background"]["hdri"]:
            d["background"]["hdri"] = files[("hdri", d["background"]["hdri"])]
        for t in self.sg.tracks:
            o = of[t.target]
            if t.property == "opacity":
                o["material"] = {**o["material"], "opacity": None} if o["material"] else None
            elif t.property in ("focalLength", "power"):
                o[t.property] = None
            else:
                o["transform"][t.property] = None
        self.base = hashlib.sha256(json.dumps([how, d, [[t.target, t.property] for t in self.sg.tracks]], sort_keys=True).encode()).hexdigest()

    def key(self, n: int) -> str:
        """Its moment is in it as the values it has then, so a scene that stands still for a while is drawn once."""
        return hashlib.sha256(json.dumps([self.base, *self.at(n)]).encode()).hexdigest()


# ---- the scene in Blender. Everything hangs under one empty turned 90° about X, so the scene's own Y-up numbers are used as they are.
def linear(c: str) -> tuple[float, float, float]:
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v)


class Builder:
    def __init__(self, bpy, sg, assets, letters: dict, engine: str):
        self.bpy, self.sg, self.assets, self.letters, self.eevee = bpy, sg, assets, letters, engine == "eevee"
        self.scene, self.objects, self.shaders = bpy.context.scene, {}, {}
        self.fades = {t.target for t in sg.tracks if t.property == "opacity"}
        self.root = self.empty("root")
        self.root.rotation_euler = (math.pi / 2, 0, 0)

    def add(self, name, data, parent=None):
        o = self.bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(o)
        o.parent = parent
        return o

    def empty(self, name, parent=None):
        return self.add(name, None, parent)

    def place(self, o, t) -> None:
        o.rotation_mode = "ZYX"   # Blender's name for three.js's "XYZ"
        o.location, o.scale = t.position, t.scale
        o.rotation_euler = [math.radians(v) for v in t.rotation]

    def material(self, n):
        m, mat = n.material, self.bpy.data.materials.new(n.id)
        if mat.node_tree is None:
            mat.use_nodes = True
        tree = mat.node_tree
        tree.nodes.clear()
        s, out = tree.nodes.new("ShaderNodeBsdfPrincipled"), tree.nodes.new("ShaderNodeOutputMaterial")
        tree.links.new(s.outputs[0], out.inputs["Surface"])
        s.inputs["Base Color"].default_value = (*linear(m.color), 1)
        s.inputs["Metallic"].default_value = m.metallic
        s.inputs["Roughness"].default_value = m.roughness
        s.inputs["Transmission Weight"].default_value = m.transmission
        s.inputs["Alpha"].default_value = m.opacity
        s.inputs["Emission Color"].default_value = (*linear(m.emission or "#000000"), 1)
        s.inputs["Emission Strength"].default_value = m.emissionStrength if m.emission else 0
        if self.eevee and (m.opacity < 1 or n.id in self.fades):
            mat.surface_render_method = "BLENDED"
        self.shaders[n.id] = s
        return mat

    def mesh(self, n):
        import bmesh
        from mathutils import Matrix
        p, bm = n.params, bmesh.new()

        def g(k, default):
            v = getattr(p, k) if p else None
            return default if v is None else v
        turn = Matrix.Rotation(-math.pi / 2, 4, "X")   # Blender's shapes stand on Z, three.js's on Y
        smooth = "none"
        if n.type == "box":
            bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((g("width", 1), g("height", 1), g("depth", 1), 1)))
        elif n.type == "sphere":
            k = g("segments", 48)
            bmesh.ops.create_uvsphere(bm, u_segments=k, v_segments=max(3, k // 2), radius=g("radius", 1), matrix=turn)
            smooth = "all"
        elif n.type in ("cylinder", "cone"):
            low, top = (g("radius", 1), 0) if n.type == "cone" else (g("radiusBottom", 1), g("radiusTop", 1))
            if not low and not top:
                raise Stop(2, f'"{n.id}": a cylinder needs a radius')
            bmesh.ops.create_cone(bm, cap_ends=True, segments=g("segments", 48), radius1=low, radius2=top, depth=g("height", 1), matrix=turn)
            smooth = "side"
        elif n.type == "plane":
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Diagonal((g("width", 1), g("height", 1), 1, 1)))
        else:   # torus: around Z, like three.js
            r, t, k = g("radius", 1), g("tube", 0.4), g("segments", 64)
            j = max(8, k // 2)
            v = [[bm.verts.new(((r + t * math.cos(b)) * math.cos(a), (r + t * math.cos(b)) * math.sin(a), t * math.sin(b)))
                  for b in (2 * math.pi * y / j for y in range(j))] for a in (2 * math.pi * x / k for x in range(k))]
            for x in range(k):
                for y in range(j):
                    bm.faces.new((v[x][y], v[(x + 1) % k][y], v[(x + 1) % k][(y + 1) % j], v[x][(y + 1) % j]))
            smooth = "all"
        bm.normal_update()
        for f in bm.faces:
            f.smooth = smooth == "all" or (smooth == "side" and abs(f.normal.y) < 0.999 and len(f.verts) <= 4)
        for e in bm.edges:
            if len({f.smooth for f in e.link_faces}) > 1:
                e.smooth = False
        me = self.bpy.data.meshes.new(n.id)
        bm.to_mesh(me)
        bm.free()
        return me

    def words(self, n):
        t, splines = n.text, self.letters[n.id]
        c = self.bpy.data.curves.new(n.id, "CURVE")
        c.dimensions, c.fill_mode, c.resolution_u = "2D", "BOTH", 12
        bevel = min(t.bevel, t.extrude / 2) if t.extrude else 0
        c.extrude, c.bevel_depth, c.bevel_resolution, c.offset = max(0, t.extrude / 2 - bevel), bevel, 3, -bevel
        for s in splines:
            b = c.splines.new("BEZIER")
            b.bezier_points.add(len(s) - 1)
            b.use_cyclic_u = True
            for q, (p, l, r) in zip(b.bezier_points, s):
                q.handle_left_type = q.handle_right_type = "FREE"
                q.co, q.handle_left, q.handle_right = (*p, 0), (*l, 0), (*r, 0)
        return c

    def glb(self, n, o) -> list:
        had = set(self.bpy.data.objects)
        try:
            self.bpy.ops.import_scene.gltf(filepath=str(self.assets[("glb", n.asset)]))
        except RuntimeError as e:
            raise Stop(2, f'"{n.asset}" could not be opened: {str(e)[:200]}') from None
        new = [x for x in self.bpy.data.objects if x not in had]
        for x in [x for x in new if x.type in ("LIGHT", "CAMERA")]:   # the scene's own lights and camera only
            new.remove(x)
            self.bpy.data.objects.remove(x)
        if not any(x.type == "MESH" for x in new):
            raise Stop(2, f'"{n.asset}" has no shape in it')
        # its own animation isn't played (the scene's tracks move things): it stands as in the first moment of it, like in the light view
        self.scene.frame_set(0)
        for x in list(self.bpy.data.actions):
            self.bpy.data.actions.remove(x)
        self.scene.frame_set(1)
        back = self.empty(n.id + ".up", o)      # the importer turned it Z-up
        back.rotation_euler = (-math.pi / 2, 0, 0)
        for x in new:
            if x.parent is None:
                x.parent = back
        return new

    def build(self) -> None:
        sg, nodes = self.sg, {n.id: n for n in self.sg.nodes}
        for n in sg.nodes:
            data = self.words(n) if n.type == "text" else None if n.type in ("glb", "empty") else self.mesh(n)
            o = self.objects[n.id] = self.add(n.id, data)
            parts = self.glb(n, o) if n.type == "glb" else [o]
            mat = None
            if n.type not in ("glb", "empty") or n.material:
                mat = self.material(n if n.material else n.model_copy(update={"material": Default()}))
            for x in parts:
                if mat and x.data is not None and hasattr(x.data, "materials"):
                    x.data.materials.clear()
                    x.data.materials.append(mat)
                    if x.type == "MESH":
                        x.data.polygons.foreach_set("material_index", [0] * len(x.data.polygons))
            up, seen = n, True
            while up is not None and seen:
                seen, up = up.visible, nodes.get(up.parent) if up.parent else None
            for x in parts:
                x.hide_render = not seen or (x is not o and x.hide_render)
        for n in sg.nodes:
            self.objects[n.id].parent = self.objects[n.parent] if n.parent else self.root
            self.place(self.objects[n.id], n.transform)
        for li in sg.lights:
            d = self.bpy.data.lights.new(li.id, li.type.upper())
            d.color, d.energy = linear(li.color), li.power
            if li.type == "sun":
                d.angle = math.radians(li.size if li.size is not None else 0.53)
            elif li.type == "area":
                d.shape, d.size = "SQUARE", li.size or 1
            else:
                d.shadow_soft_size = li.size if li.size is not None else 0.1
            if li.type == "spot":
                d.spot_size, d.spot_blend = math.radians(li.angle or 45), 0.15
            self.objects[li.id] = self.add(li.id, d, self.root)
            self.place(self.objects[li.id], li.transform)
        self.camera()
        self.world()
        if self.sg.motionBlur.enabled and not self.eevee:
            for o in self.scene.objects:   # a part moves with what it hangs on
                o.cycles.motion_steps, o.cycles.use_deform_motion = STEPS, False

    def camera(self) -> None:
        c, d = self.sg.camera, self.bpy.data.cameras.new("camera")
        d.sensor_fit, d.sensor_width, d.lens, d.clip_start, d.clip_end = "HORIZONTAL", 36, c.focalLength, 0.01, 1e5
        o = self.objects["camera"] = self.add("camera", d, self.root)
        self.place(o, c.transform)
        if c.target is not None:
            aim = self.objects[c.target] if isinstance(c.target, str) else self.empty("aim", self.root)
            if not isinstance(c.target, str):
                aim.location = c.target
            k = o.constraints.new("TRACK_TO")
            k.target, k.track_axis, k.up_axis = aim, "TRACK_NEGATIVE_Z", "UP_Y"
        if c.dof:
            d.dof.use_dof, d.dof.focus_distance, d.dof.aperture_fstop = True, c.dof.focusDistance, c.dof.fStop
        self.scene.camera = o

    def world(self) -> None:
        b, w = self.sg.background, self.bpy.data.worlds.new("world")
        self.scene.world = w
        if w.node_tree is None:
            w.use_nodes = True
        t = w.node_tree
        t.nodes.clear()
        out, light = t.nodes.new("ShaderNodeOutputWorld"), t.nodes.new("ShaderNodeBackground")
        light.inputs["Color"].default_value = (0, 0, 0, 1)
        if b.hdri:
            env = t.nodes.new("ShaderNodeTexEnvironment")
            try:
                env.image = self.bpy.data.images.load(str(self.assets[("hdri", b.hdri)]))
            except RuntimeError:
                raise Stop(2, f'"{b.hdri}" could not be opened') from None
            if not env.image.size[0]:
                raise Stop(2, f'"{b.hdri}" could not be read')
            t.links.new(env.outputs["Color"], light.inputs["Color"])
        last = light
        if b.color:   # seen by the camera, not lighting anything
            seen, mix, path = t.nodes.new("ShaderNodeBackground"), t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeLightPath")
            seen.inputs["Color"].default_value = (*linear(b.color), 1)
            t.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
            t.links.new(light.outputs[0], mix.inputs[1])
            t.links.new(seen.outputs[0], mix.inputs[2])
            last = mix
        t.links.new(last.outputs[0], out.inputs["Surface"])

    def at(self, blur: bool, values: list) -> None:
        self.scene.render.use_motion_blur = blur
        for t, v in zip(self.sg.tracks, values):
            o = self.objects[t.target]
            if t.property in MOVES:
                who, what = o.data if t.property == "focalLength" else o, MOVES[t.property]
                if who.animation_data and not blur:
                    who.animation_data_clear()   # left by a blurred frame
                for when, x in zip(OPEN, v) if blur else [(0, v)]:
                    setattr(who, what, [math.radians(q) for q in x] if t.property == "rotation" else x)
                    if blur:
                        who.keyframe_insert(what, frame=1 + when)
            elif t.property == "power":
                o.data.energy = max(0, v)
            else:
                self.shaders[t.target].inputs["Alpha"].default_value = min(1, max(0, v))
        if blur:
            self.scene.frame_set(1)


def Default():
    from scene_model import Material
    return Material()


def pick_device(bpy, scene, want: str) -> str:
    """The fastest thing Cycles can use here: a GPU with ray-tracing cores first, else the processor."""
    if want != "cpu":
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
            try:
                prefs.compute_device_type = kind
                prefs.refresh_devices()
            except (TypeError, AttributeError, RuntimeError):
                continue
            gpus = [d for d in prefs.devices if d.type == kind]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = "GPU"
                return f"{kind}: {', '.join(d.name for d in gpus)}"
        if want == "gpu":
            raise Stop(4, "no GPU that Cycles can use was found")
    scene.cycles.device = "CPU"
    return "CPU"


def settings(bpy, scene, a, sg) -> tuple[str, str]:
    r = scene.render
    if a.engine == "eevee":
        for name in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
            try:
                r.engine = name
                break
            except TypeError:
                continue
        scene.eevee.taa_render_samples = a.samples
        device = "OpenGL/Vulkan"
    else:
        r.engine = "CYCLES"
        device = pick_device(bpy, scene, a.device)
        c = scene.cycles
        c.samples, c.seed, c.use_animated_seed = a.samples, 0, False
        c.use_denoising = not a.no_denoise
        r.use_persistent_data = True
    r.resolution_x, r.resolution_y = a.res
    r.resolution_percentage, r.film_transparent, r.use_file_extension, r.use_overwrite = 100, sg.transparent, True, True
    r.use_motion_blur, r.motion_blur_shutter = False, 1   # (Builder.at turns it on for the frames that need it)
    if hasattr(r, "motion_blur_position"):
        r.motion_blur_position = "CENTER"
    if a.engine == "eevee":
        scene.eevee.motion_blur_steps = len(OPEN) - 1
    if a.threads:
        r.threads_mode, r.threads = "FIXED", a.threads
    i = r.image_settings
    i.file_format = "PNG"
    i.color_mode, i.color_depth, i.compression = "RGBA" if sg.transparent else "RGB", "8", 30
    v = scene.view_settings
    scene.display_settings.display_device = "sRGB"
    for name in ("AgX", "Filmic", "Standard"):
        try:
            v.view_transform = name
            break
        except TypeError:
            continue
    v.look, v.exposure, v.gamma = "None", 0, 1
    return device, v.view_transform


def video(cancel: Cancel, frames: Path, first: int, fps: float, out: Path) -> None:
    cmd = [os.environ.get("FFMPEG_PATH", "ffmpeg"), "-v", "error", "-nostdin", "-framerate", f"{fps:g}", "-start_number", str(first), "-i", str(frames / "frame_%06d.png"),
           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1",
           "-movflags", "+faststart", str(out)]
    try:
        cancel.child = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except OSError:
        raise Stop(3, "ffmpeg isn't installed") from None
    cancel.check()
    e = cancel.child.communicate()[1]
    cancel.check()
    if cancel.child.returncode:
        raise Stop(3, "the video couldn't be made: " + e.decode(errors="replace")[-300:])


def sha(p: Path) -> str:
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def run(argv: list[str], cancel: Cancel, janitor: Janitor) -> None:
    t0 = time.monotonic()
    a = arguments(argv)
    from pydantic import ValidationError

    from scene_model import asset_path, load_scene
    try:
        sg, raw = load_scene(a.scene_json)
    except OSError as e:
        raise Stop(2, f"the scene can't be read: {e.strerror}") from None
    except ValidationError as e:
        raise Stop(2, "the scene isn't valid: " + "; ".join(f"{'.'.join(map(str, x['loc'])) or 'scene'}: {x['msg']}" for x in e.errors(include_url=False, include_input=False)[:8])) from None
    except ValueError as e:
        raise Stop(2, str(e)) from None
    assets, wanted = {}, [("glb", n.asset) for n in sg.nodes if n.asset] + [("font", n.text.font) for n in sg.nodes if n.text and n.text.font] + ([("hdri", sg.background.hdri)] if sg.background.hdri else [])
    try:
        for w in wanted:
            assets[w] = asset_path(a.assets_dir, w[1], w[0])
    except (ValueError, OSError) as e:
        raise Stop(2, str(e)) from None
    a.res, a.fps = a.res or (sg.resolution.width, sg.resolution.height), a.fps or sg.fps
    total = max(1, round(sg.durationFrames * a.fps / sg.fps))
    first, last = a.frames or (0, total - 1)
    if last >= total:
        raise Stop(2, f"--frames goes past the end: this scene has {total} frames at {a.fps:g} fps (0-{total - 1})")
    if a.format == "mp4":
        if sg.transparent:
            raise Stop(2, "an mp4 can't be transparent — use --format png")
        if a.res[0] % 2 or a.res[1] % 2:
            raise Stop(2, "an mp4 needs an even width and height")
    out = Path(os.path.abspath(a.out_dir))
    if out.is_symlink() or (out.exists() and (not out.is_dir() or any(out.iterdir()))):
        raise Stop(2, "--out-dir exists already and isn't an empty folder")
    try:
        out.parent.mkdir(parents=True, exist_ok=True)
        cancel.tmp = tmp = Path(tempfile.mkdtemp(prefix=f".{out.name}.tmp-", dir=out.parent))
        janitor.watch(tmp)
    except OSError as e:
        raise Stop(2, f"--out-dir can't be written: {e.strerror}") from None
    cancel.check()

    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.use_scripts_auto_execute = False
    if "io_scene_gltf2" not in bpy.context.preferences.addons and any(k == "glb" for k, _ in assets):
        import addon_utils
        addon_utils.enable("io_scene_gltf2")
    if "cycles" not in bpy.context.preferences.addons and a.engine == "cycles":
        import addon_utils
        addon_utils.enable("cycles")
    scene = bpy.context.scene
    letters, notes = {}, []
    for n in sg.nodes:
        if n.text:
            from text_shape import outline
            letters[n.id], more = outline(n.text.value, n.text.size, assets.get(("font", n.text.font)) if n.text.font else None)
            notes += [f"{n.id}: {x}" for x in more]
    device, look = settings(bpy, scene, a, sg)
    show, cache, keys, b = Frames(sg, a.fps), None, {}, None
    if a.cache_dir:
        from frame_cache import FrameCache
        cache = FrameCache(a.cache_dir, int(a.cache_max_mb * 1048576))
        own = [sha(Path(__file__).resolve().parent / x) for x in ("render_scene.py", "scene_model.py")]   # (another version of this program may draw otherwise)
        show.describe(own, bpy.app.version_string, bpy.app.build_hash.decode(), a.engine, device, look, a.res, a.samples, not a.no_denoise, words=letters, files={k: sha(p) for k, p in assets.items()})
        keys = {f: show.key(f) for f in range(first, last + 1)}
        cancel.check()

    def build() -> Builder:
        x = Builder(bpy, sg, assets, letters, a.engine)
        x.build()
        return x
    if cache is None or not all(cache.has(k) for k in set(keys.values())):   # (nothing to draw: nothing to build)
        b = build()
    count, setup, reused = last - first + 1, time.monotonic() - t0, 0
    say("start", engine=a.engine, device=device, frames=count, res=f"{a.res[0]}x{a.res[1]}", samples=a.samples, notes=notes)
    frames = tmp / "frames"
    frames.mkdir()
    t1 = time.monotonic()
    for n, f in enumerate(range(first, last + 1), 1):
        cancel.check()
        t = time.monotonic()
        p = frames / f"frame_{f:06d}.png"
        if cache and cache.get(keys[f], p):
            reused += 1
            say("frame", frame=f, done=n, total=count, seconds=round(time.monotonic() - t, 3), reused=True)
            continue
        b = b or build()             # (they were all there, and one was cleared meanwhile)
        b.at(*show.at(f))
        scene.render.filepath = str(p)
        done = bpy.ops.render.render(write_still=True)
        cancel.check()
        if "FINISHED" not in done or not p.is_file():
            raise Stop(3, f"frame {f} wasn't made")
        if cache:
            cache.put(keys[f], p)
        say("frame", frame=f, done=n, total=count, seconds=round(time.monotonic() - t, 3))
    render, t2 = time.monotonic() - t1, time.monotonic()
    if cache and cache.problem:
        notes.append(cache.problem)
    if a.format == "mp4":
        say("encode")
        video(cancel, frames, first, a.fps, tmp / "video.mp4")
        shutil.rmtree(frames)
    encode = time.monotonic() - t2
    files = [{"path": p.relative_to(tmp).as_posix(), "bytes": p.stat().st_size, "sha256": sha(p)} for p in sorted(tmp.rglob("*")) if p.is_file()]
    manifest = {
        "version": VERSION, "scene_id": sg.id, "scene_sha256": hashlib.sha256(raw).hexdigest(), "blender": bpy.app.version_string,
        "engine": a.engine, "device": device, "samples": a.samples, "res": {"width": a.res[0], "height": a.res[1]}, "fps": a.fps,
        "frames": {"first": first, "last": last, "count": count, "of": total}, "reused": reused, "motion_blur": show.shutter, "format": a.format, "alpha": "straight" if sg.transparent else "none", "view_transform": look,
        "notes": notes, "timings": {"setup": round(setup, 3), "render": round(render, 3), "encode": round(encode, 3), "total": round(time.monotonic() - t0, 3)}, "files": files,
    }
    (tmp / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf-8")
    cancel.check()
    os.chmod(tmp, 0o755)
    if out.exists():
        out.rmdir()
    os.rename(tmp, out)
    cancel.tmp = None
    say("done", out=str(out), files=len(files), reused=reused, seconds=manifest["timings"]["total"])


def main(argv: list[str]) -> int:
    global OUT
    OUT = os.dup(1)
    os.dup2(2, 1)    # Blender writes on stdout as it likes
    janitor, cancel = Janitor(), Cancel()
    cancel.listen()
    try:
        run(argv, cancel, janitor)
        return 0
    except Cancelled:
        code, last = 143, ("cancelled", {})
    except Stop as e:
        code, last = e.code, ("error", {"code": e.code, "message": str(e)})
    except Exception as e:   # noqa: BLE001 — anything unforeseen is a failed render, told in one line
        import traceback
        traceback.print_exc()
        code, last = (143, ("cancelled", {})) if cancel.on else (3, ("error", {"code": 3, "message": f"{type(e).__name__}: {e}"[:400]}))
    finally:
        cancel.left.set()
        cancel.clean()
    say(last[0], **last[1])
    return code


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    code = main(args)
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)   # (Blender's own ending would turn the code into its own)
