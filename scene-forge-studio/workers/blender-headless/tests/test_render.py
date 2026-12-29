"""Real renders on the processor, small. `python -m pytest tests` with bpy installed; with the Blender program instead:
BLENDER=/path/to/blender PYTHONPATH=<site-packages with requirements.txt> python -m pytest tests"""
import hashlib
import json
import math
import os
import shutil
import signal
import struct
import subprocess
import sys
import time
from pathlib import Path

import pytest
from PIL import Image, ImageChops, ImageStat

HERE = Path(__file__).resolve().parent
WORKER = HERE.parent
sys.path.insert(0, str(WORKER))
GOLDEN = HERE / "golden" / "still.png"
BLENDER = os.environ.get("BLENDER")
CMD = [BLENDER, "--quiet", "--background", "--factory-startup", "--python-use-system-env", "--python", str(WORKER / "render_scene.py"), "--"] if BLENDER else [sys.executable, str(WORKER / "render_scene.py")]


def scene(**more):
    s = {"schemaVersion": 1, "id": "t", "fps": 10, "durationFrames": 10, "resolution": {"width": 96, "height": 54}, "transparent": True, "background": {}, "nodes": [], "lights": [],
         "camera": {"transform": {"position": [0, 0, 5]}, "focalLength": 36}, "tracks": []}
    s.update(more)
    return s


def glow(id="a", type="box", x=0.0, y=0.0, opacity=1.0, **more):
    return {"id": id, "type": type, "transform": {"position": [x, y, 0]}, "material": {"color": "#000000", "roughness": 1, "emission": "#40a0ff", "emissionStrength": 1, "opacity": opacity}, **more}


def start(tmp, s, *args, name="out"):
    (tmp / "s.json").write_text(s if isinstance(s, str) else json.dumps(s), "utf-8")
    return subprocess.Popen([*CMD, "--scene-json", str(tmp / "s.json"), "--out-dir", str(tmp / name), "--samples", "8", "--device", "cpu", *args], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def render(tmp, s, *args, name="out", code=0):
    p = start(tmp, s, *args, name=name)
    out, err = p.communicate(timeout=240)
    events = [json.loads(x) for x in out.splitlines()]          # nothing but JSON lines on stdout
    assert p.returncode == code, (events[-1:], err[-1500:])
    assert not list(tmp.glob(".*.tmp-*")), "a temporary folder was left"
    if code:
        assert not (tmp / name).exists() and events[-1]["event"] in ("error", "cancelled")
        return events
    m = json.loads((tmp / name / "manifest.json").read_text("utf-8"))
    for f in m["files"]:
        assert hashlib.sha256((tmp / name / f["path"]).read_bytes()).hexdigest() == f["sha256"]
    return events, m, [Image.open(tmp / name / f["path"]) for f in m["files"] if f["path"].endswith(".png")]


def middle(im):
    """where the ink is, 0…1 across and down, and how much of it"""
    a = im.getchannel("A")
    d, w, h = list(a.get_flattened_data() if hasattr(a, "get_flattened_data") else a.getdata()), *im.size
    t = sum(d)
    return sum(v * (i % w + 0.5) for i, v in enumerate(d)) / t / w, sum(v * (i // w + 0.5) for i, v in enumerate(d)) / t / h, t / 255 / w / h


def test_alpha_is_transparent_and_straight(tmp_path):
    _, m, [im] = render(tmp_path, scene(nodes=[glow("a", x=-1), glow("b", x=1, opacity=0.5)]), "--frames", "0-0", "--no-denoise", "--samples", "256")
    assert m["alpha"] == "straight" and im.mode == "RGBA" and im.size == (96, 54)
    full, half = im.getpixel((28, 27)), im.getpixel((67, 27))
    assert im.getpixel((2, 2))[3] == 0 and im.getpixel((48, 27))[3] == 0
    assert full[3] == 255 and 150 < half[3] < 225               # two half-clear faces one behind the other: 75 %
    assert max(abs(a - b) for a, b in zip(full[:3], half[:3])) < 25, (full, half)   # the color isn't darkened by its alpha
    assert m["frames"] == {"first": 0, "last": 0, "count": 1, "of": 10} and m["view_transform"] == "AgX"


def test_keyframes_move_it_with_the_right_easing(tmp_path):
    keys = [{"frame": 0, "value": [-1.5, 0, 0], "ease": [0.9, 0, 0.1, 1]}, {"frame": 8, "value": [1.5, 0, 0]}]
    s = scene(nodes=[glow(type="plane")], tracks=[{"target": "a", "property": "position", "keys": keys}])
    _, m, ims = render(tmp_path, s, "--no-denoise")
    assert len(ims) == 10 and [Path(f["path"]).name for f in m["files"]][:2] == ["frame_000000.png", "frame_000001.png"]
    from render_scene import ease
    for f, im in enumerate(ims):                                # focal 36 on a 36 mm frame at 5 m: 5 m across
        want = 0.5 + (-1.5 + 3 * ease((0.9, 0, 0.1, 1), min(1, f / 8))) / 5
        assert abs(middle(im)[0] - want) < 0.012, (f, middle(im), want)
    # the same movement at twice the frame rate: every other frame is the same
    _, m2, twice = render(tmp_path, s, "--no-denoise", "--fps", "20", "--frames", "6-8", name="out2")
    assert m2["frames"]["of"] == 20 and [abs(middle(twice[i])[0] - middle(ims[j])[0]) < 0.004 for i, j in ((0, 3), (2, 4))] == [True, True]


def test_opacity_scale_rotation_parents_and_hidden(tmp_path):
    k = lambda a, b: [{"frame": 0, "value": a, "ease": "hold"}, {"frame": 1, "value": b}]
    s = scene(nodes=[{"id": "p", "type": "empty", "transform": {"position": [0, 0.35, 0]}}, glow(type="plane", parent="p"), {"id": "h", "type": "empty", "visible": False}, glow("x", x=-2, parent="h")],
              tracks=[{"target": "a", "property": "opacity", "keys": k(1, 0.25)}, {"target": "a", "property": "scale", "keys": k([1, 1, 1], [2, 1, 1])}, {"target": "p", "property": "rotation", "keys": k([0, 0, 0], [0, 0, 90])}])
    _, _, [a, b] = render(tmp_path, s, "--frames", "0-1", "--samples", "64", "--no-denoise")
    (xa, ya, na), (xb, yb, nb) = middle(a), middle(b)
    assert abs(xa - 0.5) < 0.01 and ya < 0.45                    # up is up; the hidden parent's child isn't there
    assert abs(nb / na - 2 * 0.25) < 0.06                        # twice the size, a quarter as opaque
    assert b.getchannel("A").getbbox()[3] - b.getchannel("A").getbbox()[1] > 36  # turned: tall now


def test_turns_like_three_js(tmp_path):
    code = "import bpy,math,json;from mathutils import Euler;print('M'+json.dumps([list(r) for r in Euler([math.radians(v) for v in (20,35,50)],'ZYX').to_matrix()]))"
    r = subprocess.run([BLENDER, "--background", "--python-expr", code] if BLENDER else [sys.executable, "-c", code], capture_output=True, text=True, timeout=120).stdout
    got = json.loads(next(x for x in r.splitlines() if x.startswith("M"))[1:])
    a, b, c, d, e, f = (g(math.radians(v)) for v in (20, 35, 50) for g in (math.cos, math.sin))
    want = [[c * e, -c * f, d], [a * f + b * e * d, a * e - b * f * d, -b * c], [b * f - a * e * d, b * e + a * f * d, a * c]]   # THREE.Matrix4.makeRotationFromEuler, 'XYZ'
    assert all(abs(x - y) < 1e-6 for p, q in zip(got, want) for x, y in zip(p, q))


def test_arabic_is_joined_right_to_left_and_seen(tmp_path):
    from text_shape import outline, runs
    assert len(outline("ببب", 1)[0]) == 4                        # one joined body and three dots (apart: three bodies)
    assert runs("سعر 3.5 ريال (nooi) الآن") == [(") الآن", True), ("nooi", False), (" ريال (", True), ("3.5", False), ("سعر ", True)]
    s = scene(nodes=[glow(type="text", text={"value": "اب", "size": 3, "extrude": 0.2, "bevel": 0.02}), glow("b", type="text", y=-1.5, text={"value": "مرحبا nooi", "size": 0.6})])
    e, _, [im] = render(tmp_path, s, "--frames", "0-0")
    assert e[0]["notes"] == [] and middle(im)[2] > 0.04
    assert middle(im.crop((0, 0, 96, 16)))[0] > 0.52             # the tall alef, the first letter, stands on the right


def quad(uri=None, moves=False):
    """a .glb: one square from 0,0 to 1,1 facing the camera, Y up; with `moves` an animation of its own, from one to the left to three to the right"""
    pos, idx = struct.pack("<12f", 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0), struct.pack("<6H", 0, 1, 2, 0, 2, 3)
    b = pos + idx
    d = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}], "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "indices": 1}]}],
         "accessors": [{"bufferView": 0, "componentType": 5126, "count": 4, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 0]}, {"bufferView": 1, "componentType": 5123, "count": 6, "type": "SCALAR"}],
         "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 48}, {"buffer": 0, "byteOffset": 48, "byteLength": 12}], "buffers": [{"byteLength": len(b), **({"uri": uri} if uri else {})}]}
    if moves:
        b += struct.pack("<2f6f", 0, 1, -1, 0, 0, 3, 0, 0)
        d["buffers"][0]["byteLength"] = len(b)
        d["bufferViews"] += [{"buffer": 0, "byteOffset": 60, "byteLength": 32}]
        d["accessors"] += [{"bufferView": 2, "componentType": 5126, "count": 2, "type": "SCALAR", "min": [0], "max": [1]}, {"bufferView": 2, "byteOffset": 8, "componentType": 5126, "count": 2, "type": "VEC3"}]
        d["animations"] = [{"channels": [{"sampler": 0, "target": {"node": 0, "path": "translation"}}], "samplers": [{"input": 2, "output": 3}]}]
    j = json.dumps(d).encode()
    j += b" " * (-len(j) % 4)
    body = struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(b), b"BIN\0") + b
    return struct.pack("<4sII", b"glTF", 2, 12 + len(body)) + body


def test_a_glb_stands_up_and_an_hdri_lights(tmp_path):
    a = tmp_path / "assets"
    (a / "models").mkdir(parents=True)
    (a / "models" / "q.glb").write_bytes(quad())
    (a / "sky.hdr").write_bytes(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 8\n" + bytes([128, 128, 128, 130]) * 32)
    n = {"id": "g", "type": "glb", "asset": "models/q.glb", "transform": {}}
    _, _, [im] = render(tmp_path, scene(nodes=[n], background={"hdri": "sky.hdr"}), "--frames", "0-0", "--assets-dir", str(a))
    x, y, area = middle(im)
    assert abs(x - 0.6) < 0.02 and y < 0.35 and abs(area - 1 / 25 * 96 / 54) < 0.01, (x, y, area)
    assert min(im.getpixel((57, 17))[:3]) > 90                   # lit by the sky alone


# ---- frames made before
def go(a, b, frames=9, **more):
    """a plane that goes across, from a to b"""
    return [{"target": "a", "property": "position", "keys": [{"frame": 0, "value": [a, 0, 0]}, {"frame": frames, "value": [b, 0, 0]}, *more.get("then", [])]}]


def reused(events):
    return [e["frame"] for e in events if e["event"] == "frame" and e.get("reused")]


def test_frames_are_used_again_only_when_nothing_of_them_changed(tmp_path):
    c = ("--cache-dir", str(tmp_path / "kept"), "--no-denoise")
    s = scene(durationFrames=6, nodes=[glow(type="plane", name="first")], tracks=go(-1, 1, 2, then=[{"frame": 4, "value": [0, 1, 0]}]))
    e, m, one = render(tmp_path, s, *c, name="o1")
    assert reused(e) == [5] and m["reused"] == 1                 # it stands still at the end: that picture is drawn once
    want = [im.tobytes() for im in one]
    # nothing that is seen: a name, the length, the scene's id
    s2 = {**s, "id": "another", "durationFrames": 8, "nodes": [glow(type="plane", name="second")]}
    e, m, two = render(tmp_path, s2, *c, name="o2")
    assert reused(e) == list(range(8)) and m["reused"] == 8 and [im.tobytes() for im in two] == want + want[-1:] * 2
    # the end of the movement: only the end
    e, _, three = render(tmp_path, {**s, "tracks": go(-1, 1, 2, then=[{"frame": 4, "value": [0, -1, 0]}])}, *c, name="o3")
    assert reused(e) == [0, 1, 2, 5] and [im.tobytes() for im in three][:3] == want[:3] and three[4].tobytes() != want[4]
    # what every frame shows, and how it is drawn
    look = glow(type="plane")
    look["material"]["emission"] = "#ff0000"
    for i, (x, how) in enumerate([({**s, "nodes": [look]}, ()), ({**s, "camera": {**s["camera"], "focalLength": 30}}, ()), ({**s, "lights": [{"id": "l", "type": "sun", "power": 1}]}, ()), (s, ("--samples", "9")), (s, ("--res", "80x46"))]):
        e, _, _ = render(tmp_path, x, *c, *how, "--frames", "0-1", name=f"p{i}")
        assert reused(e) == [], i
    # as an mp4 or as pictures: the same frames; without the folder nothing is kept or found
    assert reused(render(tmp_path, s, *c, "--fps", "20", "--frames", "2-3", name="o5")[0]) == [2]
    e, m, _ = render(tmp_path, s, "--no-denoise", "--frames", "0-0", name="o6")
    assert reused(e) == [] and m["reused"] == 0


def test_another_file_of_the_same_name_is_another_picture(tmp_path):
    a = tmp_path / "assets"
    a.mkdir()
    n = {**glow("g", "glb"), "asset": "q.glb"}
    c = ("--cache-dir", str(tmp_path / "kept"), "--assets-dir", str(a), "--frames", "0-0")
    (a / "q.glb").write_bytes(quad())
    assert reused(render(tmp_path, scene(nodes=[n]), *c, name="o1")[0]) == []
    assert reused(render(tmp_path, scene(nodes=[n]), *c, name="o2")[0]) == [0]
    b = bytearray(quad())
    b[-12 - 48 + 12:-12 - 48 + 16] = struct.pack("<f", 3)        # the second corner further right
    (a / "q.glb").write_bytes(bytes(b))
    e, _, [wide] = render(tmp_path, scene(nodes=[n]), *c, name="o3")
    assert reused(e) == [] and wide.getchannel("A").getbbox()[2] == 96


def test_a_render_that_died_goes_on_where_it_stopped(tmp_path):
    kept = tmp_path / "kept"
    s = scene(nodes=[glow(type="plane")], tracks=go(-1, 1))
    c = ("--cache-dir", str(kept), "--no-denoise")
    p = start(tmp_path, s, *c)
    for x in p.stdout:
        if json.loads(x).get("done") == 4:
            break
    p.kill()
    p.wait()
    p.stdout.close()
    p.stderr.close()
    for _ in range(40):                                         # the janitor clears its folder
        if not list(tmp_path.glob(".out.tmp-*")):
            break
        time.sleep(0.1)
    # one that was only half written (the power went) isn't taken
    from frame_cache import whole
    good = sorted(kept.glob("??/*.png"), key=lambda f: f.stat().st_mtime_ns)
    assert len(good) >= 3 and all(whole(f) for f in good)
    good[0].write_bytes(good[0].read_bytes()[:-20])
    e, m, ims = render(tmp_path, s, *c, name="o2")
    assert reused(e)[:2] == [1, 2] and 0 not in reused(e) and m["reused"] == len(good) - 1 and len(ims) == 10
    fresh = render(tmp_path, s, "--no-denoise", name="o3")[2]
    assert [i.tobytes() for i in ims] == [i.tobytes() for i in fresh]


def test_the_folder_of_frames_keeps_its_size(tmp_path):
    from frame_cache import HEAD, TAIL, FrameCache
    f = tmp_path / "f.png"
    f.write_bytes(HEAD + b"x" * 980 + TAIL)                      # 1000 bytes
    c, names = FrameCache(str(tmp_path / "k"), 5000), [f"{i:064x}"[::-1] for i in range(7)]
    for i, n in enumerate(names[:5]):
        c.put(n, f)
        os.utime(c.path(n), (1000 + i, 1000 + i))
    assert all(c.has(n) for n in names[:5])
    assert c.get(names[0], tmp_path / "to.png") and (tmp_path / "to.png").read_bytes() == f.read_bytes()
    dead, alive = c.path(names[1]).parent / ".tmp-dead", c.path(names[1]).parent / ".tmp-alive"
    dead.write_bytes(b"half")
    alive.write_bytes(b"half")
    os.utime(dead, (1000, 1000))
    c.put(names[5], f)
    assert [c.has(n) for n in names[:6]] == [True, False, False, True, True, True]   # the first was used a moment ago
    assert not dead.exists() and alive.exists() and c.size == 4000
    f.write_bytes(HEAD + b"x" * 6000 + TAIL)                     # larger than the whole folder may be; and one that isn't whole
    c.put(names[6], f)
    f.write_bytes(HEAD + b"x")
    c.put(names[6], f)
    assert not c.has(names[6]) and not c.get(names[6], tmp_path / "to2.png") and not (tmp_path / "to2.png").exists()
    (tmp_path / "file").write_text("")
    assert "can't be kept" in FrameCache(str(tmp_path / "file" / "k"), 1).problem


# ---- motion blur
def ink(im, y=27):
    return [im.getpixel((x, y))[3] / 255 for x in range(im.size[0])]


def test_motion_blur_smears_what_moves_by_its_shutter(tmp_path):
    # 5 m across 96 pixels; 1 m a frame: 19.2 pixels
    s = scene(nodes=[glow("a", "plane", x=-2), glow("b", "plane", x=0, y=-1)], tracks=go(-2, 2, 4), motionBlur={"enabled": True, "shutter": 0.5})
    how = ("--frames", "2-2", "--no-denoise", "--samples", "256")
    _, m, [im] = render(tmp_path, s, *how)
    assert m["motion_blur"] == 0.5
    row = ink(im)
    for x in range(96):                                         # the middle of the plane is at 48; it is as opaque as the time it was there
        at = (x + 0.5 - 48) / 19.2
        want = max(0, min(1, (0.5 + 0.25 - abs(at)) / 0.5))
        assert abs(row[x] - want) < 0.09, (x, row[x], want)
    still = ink(im, 46)                                         # its neighbour that doesn't move stays sharp
    assert sum(0.05 < v < 0.95 for v in still) <= 2 and sum(still) > 17
    off = ink(render(tmp_path, {**s, "motionBlur": {"enabled": False, "shutter": 0.5}}, *how, name="o2")[2][0])
    assert sum(0.05 < v < 0.95 for v in off) <= 2


def test_motion_blur_of_a_turning_parent_the_camera_and_a_cut(tmp_path):
    blur, how = {"enabled": True, "shutter": 1}, ("--frames", "0-3", "--no-denoise", "--samples", "64")
    soft = lambda im: sum(0.1 < v / 255 < 0.9 for v in im.getchannel("A").tobytes())
    turn = scene(nodes=[{"id": "p", "type": "empty"}, glow("a", "plane", x=1.2, parent="p")], motionBlur=blur,
                 tracks=[{"target": "p", "property": "rotation", "keys": [{"frame": 1, "value": [0, 0, 0]}, {"frame": 3, "value": [0, 0, 80]}]}])
    ims = render(tmp_path, turn, *how, name="o1")[2]
    assert soft(ims[0]) < 80 and soft(ims[2]) > 400              # it hasn't begun to turn · it turns
    # the camera goes and its lens opens
    cam = scene(nodes=[glow(type="plane")], motionBlur=blur, tracks=[{"target": "camera", "property": "position", "keys": [{"frame": 0, "value": [-1, 0, 5]}, {"frame": 3, "value": [1, 0, 5]}]}])
    assert soft(render(tmp_path, cam, *how, name="o2")[2][1]) > 150
    lens = scene(nodes=[glow(type="plane")], motionBlur=blur, tracks=[{"target": "camera", "property": "focalLength", "keys": [{"frame": 0, "value": 30}, {"frame": 3, "value": 90}]}])
    assert soft(render(tmp_path, lens, *how, name="o3")[2][1]) > 150
    # a jump is a cut: it stands on one side, then on the other, and nothing is seen between — then it goes on moving
    cut = scene(nodes=[glow(type="plane")], motionBlur=blur, tracks=[{"target": "a", "property": "position", "keys": [
        {"frame": 0, "value": [-1.5, 0, 0], "ease": "hold"}, {"frame": 1.5, "value": [1, 0, 0]}, {"frame": 9, "value": [1, 9, 0]}]}])
    ims = render(tmp_path, cut, *how, name="o4")[2]
    assert [soft(im) < 80 for im in ims] == [True, True, False, False]
    assert ims[0].tobytes() == ims[1].tobytes() and max(ink(ims[1])[50:]) < 0.05 and max(ink(ims[2])[:50]) < 0.05


def test_blur_is_part_of_the_key_only_where_something_moves(tmp_path):
    c = ("--cache-dir", str(tmp_path / "kept"), "--no-denoise")
    s = scene(durationFrames=5, nodes=[glow(type="plane")], tracks=go(-1, 1, 2))
    render(tmp_path, s, *c, name="o1")
    e, _, blurred = render(tmp_path, {**s, "motionBlur": {"enabled": True, "shutter": 0.5}}, *c, name="o2")
    assert reused(e) == [3, 4]                                   # the frames where it stands
    e, _, _ = render(tmp_path, {**s, "motionBlur": {"enabled": True, "shutter": 0.6}}, *c, name="o3")
    assert reused(e) == [3, 4]
    e, _, again = render(tmp_path, {**s, "motionBlur": {"enabled": True, "shutter": 0.5}}, *c, name="o4")
    assert reused(e) == [0, 1, 2, 3, 4] and [i.tobytes() for i in again] == [i.tobytes() for i in blurred]


def test_a_glb_with_an_animation_of_its_own_stands_still(tmp_path):
    a = tmp_path / "assets"
    a.mkdir()
    (a / "q.glb").write_bytes(quad(moves=True))
    s = scene(nodes=[{**glow("g", "glb"), "asset": "q.glb"}], tracks=[{"target": "g", "property": "position", "keys": [{"frame": 0, "value": [0, 0, 0]}, {"frame": 2, "value": [0, 0.001, 0]}]}], motionBlur={"enabled": True, "shutter": 1})
    ims = render(tmp_path, s, "--assets-dir", str(a), "--frames", "0-3", "--no-denoise", "--samples", "64")[2]
    for im in ims:                                               # one to the left, as in its first moment: from -1 to 0
        l, _, r, _ = im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
        assert abs(l - 28.8) < 1.5 and abs(r - 48) < 1.5, (l, r)


def test_files_outside_are_refused(tmp_path):
    a = tmp_path / "assets"
    a.mkdir()
    (tmp_path / "secret.glb").write_bytes(quad())
    (a / "ok.glb").write_bytes(quad())
    (a / "link.glb").symlink_to(tmp_path / "secret.glb")
    (a / "dir").symlink_to(tmp_path)
    (a / "far.glb").write_bytes(quad("../secret.bin"))
    (a / "fake.glb").write_bytes(b"not a model at all, really")
    from scene_model import AssetError, asset_path
    assert asset_path(str(a), "ok.glb", "glb").name == "ok.glb"
    for bad in ("../secret.glb", "x/../../secret.glb", str(tmp_path / "secret.glb"), "link.glb", "dir/secret.glb", "file:///etc/passwd.glb", "https://x.test/a.glb", "..\\secret.glb", "C:/a.glb", "~/a.glb", "./ok.glb", "a//ok.glb", "ok.glb\0.glb", "missing.glb", "far.glb", "fake.glb"):
        with pytest.raises(AssetError):
            asset_path(str(a), bad, "glb")
    for bad in ("/etc/passwd", "ok.glb"):
        with pytest.raises(AssetError):
            asset_path(str(a), bad, "hdri")
    n = {"id": "g", "type": "glb", "asset": "../secret.glb"}
    e = render(tmp_path, scene(nodes=[n]), "--assets-dir", str(a), code=2)
    assert "plain relative path" in e[-1]["message"] and str(tmp_path) not in e[-1]["message"]
    assert "no --assets-dir" in render(tmp_path, scene(nodes=[n]), code=2)[-1]["message"]


@pytest.mark.parametrize("change", [
    {"extra": 1}, {"schemaVersion": 2}, {"fps": 0}, {"durationFrames": 36001}, {"durationFrames": 1.5}, {"resolution": {"width": 9000, "height": 54}}, {"transparent": "yes"}, {"id": "../x"},
    {"nodes": [glow(), glow()]}, {"nodes": [glow(parent="zz")]}, {"nodes": [glow("a", parent="b"), glow("b", parent="a")]}, {"nodes": [glow("camera")]}, {"nodes": [glow(type="text")]}, {"nodes": [glow(params={"tube": 1})]},
    {"nodes": [glow(script="import os")]}, {"nodes": [glow(type="python")]}, {"nodes": [glow(f"n{i}") for i in range(2001)]}, {"nodes": [{"id": "a", "type": "box", "material": {"color": "red"}}]}, {"nodes": [glow(x=1e9)]},
    {"tracks": [{"target": "zz", "property": "position", "keys": [{"frame": 0, "value": [0, 0, 0]}]}]}, {"tracks": [{"target": "camera", "property": "power", "keys": [{"frame": 0, "value": 1}]}]},
    {"tracks": [{"target": "camera", "property": "position", "keys": [{"frame": 0, "value": 1}]}]}, {"tracks": [{"target": "camera", "property": "focalLength", "keys": [{"frame": 1, "value": 20}, {"frame": 1, "value": 30}]}]},
    {"motionBlur": {"enabled": True, "shutter": 1.01}}, {"motionBlur": {"shutter": -1}}, {"motionBlur": True}, {"motionBlur": {"angle": 180}}, {"camera": {"transform": {}, "target": "zz"}}, {"lights": [{"id": "l", "type": "point", "power": -1}]}])
def test_a_wrong_scene_is_refused(change):
    from pydantic import ValidationError
    from scene_model import SceneGraph
    SceneGraph.model_validate_json(json.dumps(scene(nodes=[glow()])))
    with pytest.raises(ValidationError):
        SceneGraph.model_validate_json(json.dumps(scene(**change)))


def test_requests_that_cannot_be_done_say_why(tmp_path):
    ok = scene(nodes=[glow()])
    assert "extra" in render(tmp_path, scene(extra=1), code=2)[-1]["message"].lower()
    assert "isn't valid" in render(tmp_path, '{"fps": NaN', code=2)[-1]["message"]
    assert "transparent" in render(tmp_path, ok, "--format", "mp4", code=2)[-1]["message"]
    assert "10 frames" in render(tmp_path, ok, "--frames", "5-10", code=2)[-1]["message"]
    assert render(tmp_path, ok, "--res", "10x10", code=2)[-1]["event"] == "error"
    (tmp_path / "full").mkdir()
    (tmp_path / "full" / "mine.txt").write_text("keep")
    p = start(tmp_path, ok, name="full")
    assert "empty folder" in p.communicate(timeout=60)[0] and p.returncode == 2 and (tmp_path / "full" / "mine.txt").read_text() == "keep"


def test_cancel_leaves_nothing(tmp_path):
    p = start(tmp_path, scene(transparent=False, nodes=[glow()], resolution={"width": 1920, "height": 1080}), "--samples", "4096", "--no-denoise")
    assert json.loads(p.stdout.readline())["event"] == "start"
    time.sleep(1.5)
    assert list(tmp_path.glob(".out.tmp-*"))
    t = time.monotonic()
    p.send_signal(signal.SIGTERM)
    out, _ = p.communicate(timeout=20)
    assert p.returncode == 143 and json.loads(out.splitlines()[-1])["event"] == "cancelled" and time.monotonic() - t < 6
    assert sorted(x.name for x in tmp_path.iterdir()) == ["s.json"]


def test_killed_leaves_nothing_either(tmp_path):
    p = start(tmp_path, scene(nodes=[glow()], resolution={"width": 1280, "height": 720}), "--samples", "4096", "--no-denoise")
    p.stdout.readline()
    time.sleep(1)
    p.kill()
    out, _ = p.communicate(timeout=20)
    assert json.loads(out.splitlines()[-1])["message"].startswith("Blender itself stopped") and sorted(x.name for x in tmp_path.iterdir()) == ["s.json"]


@pytest.mark.skipif(not shutil.which("ffprobe"), reason="ffmpeg isn't installed")
def test_a_video(tmp_path):
    _, m, _ = render(tmp_path, scene(transparent=False, background={"color": "#204060"}, nodes=[glow()], fps=29.97), "--format", "mp4", "--frames", "0-5")
    assert [f["path"] for f in m["files"]] == ["video.mp4"] and m["alpha"] == "none"
    r = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", str(tmp_path / "out" / "video.mp4")], capture_output=True, text=True).stdout)["streams"][0]
    assert (r["width"], r["height"], r["nb_read_frames"], r["pix_fmt"], r["codec_name"]) == (96, 54, "6", "yuv420p", "h264")


STILL = scene(transparent=False, background={"color": "#203040"}, resolution={"width": 160, "height": 90},
              nodes=[{"id": "floor", "type": "plane", "transform": {"rotation": [-90, 0, 0], "scale": [20, 20, 1]}, "material": {"color": "#999999"}},
                     {"id": "ball", "type": "sphere", "params": {"radius": 0.6}, "transform": {"position": [-1.6, 0.6, 0]}, "material": {"color": "#ff3030", "roughness": 0.3}},
                     {"id": "box", "type": "box", "transform": {"position": [0, 0.5, 0], "rotation": [0, 35, 0]}, "material": {"color": "#30c060"}},
                     {"id": "ring", "type": "torus", "params": {"radius": 0.5, "tube": 0.18}, "transform": {"position": [1.6, 0.7, 0]}, "material": {"color": "#ffd060", "metallic": 1, "roughness": 0.35}}],
              lights=[{"id": "key", "type": "area", "power": 500, "size": 3, "transform": {"position": [3, 5, 5], "rotation": [-40, 30, 0]}}, {"id": "sun", "type": "sun", "power": 1, "transform": {"rotation": [-60, -30, 0]}}],
              camera={"transform": {"position": [0, 1.8, 6]}, "focalLength": 40, "target": "box", "dof": {"focusDistance": 6, "fStop": 8}})


def test_golden_still(tmp_path):
    _, _, [im] = render(tmp_path, STILL, "--frames", "0-0", "--samples", "32")
    if os.environ.get("UPDATE_GOLDEN"):
        GOLDEN.parent.mkdir(exist_ok=True)
        shutil.copy(tmp_path / "out" / "frames" / "frame_000000.png", GOLDEN)
    d = ImageChops.difference(im, Image.open(GOLDEN).convert("RGB"))
    assert max(ImageStat.Stat(d).mean) < 3 and max(ImageStat.Stat(d).rms) < 8


def test_eevee(tmp_path):
    p = start(tmp_path, STILL, "--engine", "eevee", "--frames", "0-0")
    out, err = p.communicate(timeout=240)
    assert not list(tmp_path.glob(".*.tmp-*"))
    if p.returncode:
        assert json.loads(out.splitlines()[-1])["event"] == "error"
        pytest.skip("no graphics driver here for EEVEE: " + (out + err)[-200:])
    d = ImageChops.difference(Image.open(tmp_path / "out" / "frames" / "frame_000000.png"), Image.open(GOLDEN).convert("RGB"))
    assert max(ImageStat.Stat(d).mean) < 25                      # the same scene, another engine
