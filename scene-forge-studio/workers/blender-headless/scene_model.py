"""The SceneGraph contract (schemaVersion 1): what a scene may say, and nothing else.

Plain data only — nothing in a scene is ever executed. Unknown keys are refused, every number is finite and bounded, and files are
named by a relative path under the assets folder. The TypeScript/Zod twin lives in packages/contracts; keep the two equal.

Space: Y up, right-handed, camera and lights look along their own -Z (three.js / glTF). Rotations are Euler XYZ in degrees, the same
matrix as three.js (R = Rx * Ry * Rz). One unit is a metre. Frames are counted from 0 at the scene's fps.
"""
from __future__ import annotations

import json
import os
import re
import struct
from pathlib import Path
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

MAX_JSON = 20 * 1024 * 1024
MAX_ASSET = 512 * 1024 * 1024
MAX_FRAMES = 36_000
MAX_KEYS = 50_000
ASSET_EXT = {"glb": {".glb"}, "hdri": {".hdr", ".exr"}, "font": {".ttf", ".otf", ".ttc"}}

Num = Annotated[float, Field(ge=-1e5, le=1e5, allow_inf_nan=False)]
Pos = Annotated[float, Field(gt=0, le=1e4, allow_inf_nan=False)]
Unit = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Vec3 = tuple[Num, Num, Num]
Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$")]
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
RelPath = Annotated[str, StringConstraints(min_length=1, max_length=300)]
Segments = Annotated[int, Field(ge=3, le=256)]


class M(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class Resolution(M):
    width: Annotated[int, Field(ge=16, le=8192)]
    height: Annotated[int, Field(ge=16, le=8192)]


class Background(M):
    color: Optional[Color] = None   # what the camera sees behind everything; it doesn't light the scene (as in three.js)
    hdri: Optional[RelPath] = None  # .hdr / .exr: lights the scene, and is seen unless a color is given or the scene is transparent


class Transform(M):
    position: Vec3 = (0.0, 0.0, 0.0)
    rotation: Vec3 = (0.0, 0.0, 0.0)
    scale: Vec3 = (1.0, 1.0, 1.0)


class Material(M):
    color: Color = "#cccccc"
    metallic: Unit = 0.0
    roughness: Unit = 0.5
    emission: Optional[Color] = None
    emissionStrength: Annotated[float, Field(ge=0, le=1000, allow_inf_nan=False)] = 1.0
    opacity: Unit = 1.0
    transmission: Unit = 0.0


class Text(M):
    value: Annotated[str, StringConstraints(min_length=1, max_length=500)]  # \n starts a new line
    size: Pos = 1.0                                                          # the em, in units
    extrude: Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)] = 0.0  # full depth
    bevel: Annotated[float, Field(ge=0, le=10, allow_inf_nan=False)] = 0.0
    font: Optional[RelPath] = None


class Params(M):
    """Sizes of a primitive; what is left out is three.js's default for that geometry."""
    width: Optional[Pos] = None
    height: Optional[Pos] = None
    depth: Optional[Pos] = None
    radius: Optional[Pos] = None
    radiusTop: Optional[Annotated[float, Field(ge=0, le=1e4, allow_inf_nan=False)]] = None
    radiusBottom: Optional[Annotated[float, Field(ge=0, le=1e4, allow_inf_nan=False)]] = None
    tube: Optional[Pos] = None
    segments: Optional[Segments] = None


PARAMS_OF = {
    "box": {"width", "height", "depth"},
    "sphere": {"radius", "segments"},
    "cylinder": {"radiusTop", "radiusBottom", "height", "segments"},
    "cone": {"radius", "height", "segments"},
    "torus": {"radius", "tube", "segments"},
    "plane": {"width", "height"},
    "text": set(), "glb": set(), "empty": set(),
}


class Node(M):
    id: Id
    name: Optional[Annotated[str, StringConstraints(max_length=200)]] = None
    type: Literal["box", "sphere", "cylinder", "cone", "torus", "plane", "text", "glb", "empty"]
    parent: Optional[Id] = None
    transform: Transform = Transform()
    material: Optional[Material] = None  # on a glb: replaces all its materials
    text: Optional[Text] = None
    asset: Optional[RelPath] = None
    params: Optional[Params] = None
    visible: bool = True                 # false hides its children too

    @model_validator(mode="after")
    def _kind(self):
        if (self.type == "text") != (self.text is not None):
            raise ValueError('"text" belongs to a node of type text, and such a node needs it')
        if (self.type == "glb") != (self.asset is not None):
            raise ValueError('"asset" belongs to a node of type glb, and such a node needs it')
        if self.type == "empty" and self.material is not None:
            raise ValueError("an empty has no material")
        extra = (self.params.model_fields_set if self.params else set()) - PARAMS_OF[self.type]
        if extra:
            raise ValueError(f"params not for a {self.type}: {', '.join(sorted(extra))}")
        return self


class Light(M):
    id: Id
    type: Literal["sun", "point", "area", "spot"]
    color: Color = "#ffffff"
    power: Annotated[float, Field(ge=0, le=1e7, allow_inf_nan=False)]  # sun: W/m²; the others: W
    transform: Transform = Transform()
    size: Optional[Annotated[float, Field(ge=0, le=1000, allow_inf_nan=False)]] = None    # softness: point/spot radius, area side, sun degrees
    angle: Optional[Annotated[float, Field(ge=1, le=170, allow_inf_nan=False)]] = None    # spot only: the cone, degrees (45)

    @model_validator(mode="after")
    def _kind(self):
        if self.angle is not None and self.type != "spot":
            raise ValueError("angle is for a spot")
        if self.type == "area" and self.size == 0:
            raise ValueError("an area light needs a size")
        if self.type == "sun" and self.size is not None and self.size > 180:
            raise ValueError("a sun's size is an angle up to 180 degrees")
        return self


class Dof(M):
    focusDistance: Pos
    fStop: Annotated[float, Field(ge=0.1, le=128, allow_inf_nan=False)]


class Camera(M):
    transform: Transform
    focalLength: Annotated[float, Field(ge=1, le=2000, allow_inf_nan=False)] = 50.0  # mm on a frame 36 mm wide
    target: Optional[Union[Id, Vec3]] = None  # looks at it all the time (its own rotation is then ignored)
    dof: Optional[Dof] = None


Bezier = tuple[Unit, Num, Unit, Num]


class Key(M):
    frame: Annotated[float, Field(ge=0, le=MAX_FRAMES, allow_inf_nan=False)]
    value: Union[Num, Vec3]
    ease: Union[Literal["linear", "hold", "easeIn", "easeOut", "easeInOut"], Bezier] = "linear"  # from this key to the next


class Track(M):
    target: Id  # a node, a light, or "camera"
    property: Literal["position", "rotation", "scale", "focalLength", "opacity", "power"]
    keys: Annotated[list[Key], Field(min_length=1, max_length=5000)]

    @model_validator(mode="after")
    def _keys(self):
        vec = self.property in ("position", "rotation", "scale")
        for a, b in zip(self.keys, self.keys[1:]):
            if b.frame <= a.frame:
                raise ValueError("keys go forward in time, one a frame")
        for k in self.keys:
            if isinstance(k.value, tuple) != vec:
                raise ValueError(f"{self.property} takes {'three numbers' if vec else 'one number'}")
            if self.property == "opacity" and not 0 <= k.value <= 1:
                raise ValueError("opacity is 0 to 1")
            if self.property == "power" and not 0 <= k.value:
                raise ValueError("power is 0 or more")
            if self.property == "focalLength" and not 1 <= k.value <= 2000:
                raise ValueError("focalLength is 1 to 2000")
        return self


class MotionBlur(M):
    enabled: bool = False
    shutter: Unit = 0.5  # the part of a frame the shutter stays open, around the frame's moment (0.5 = film's 180°)


class SceneGraph(M):
    schemaVersion: Literal[1]
    id: Id
    fps: Annotated[float, Field(ge=1, le=240, allow_inf_nan=False)]
    durationFrames: Annotated[int, Field(ge=1, le=MAX_FRAMES)]
    resolution: Resolution
    transparent: bool = False
    background: Background = Background()
    nodes: Annotated[list[Node], Field(max_length=2000)]
    lights: Annotated[list[Light], Field(max_length=64)] = []
    camera: Camera
    tracks: Annotated[list[Track], Field(max_length=1000)] = []
    motionBlur: MotionBlur = MotionBlur()

    @model_validator(mode="after")
    def _graph(self):
        ids: dict[str, object] = {}
        for x in [*self.nodes, *self.lights]:
            if x.id == "camera" or x.id in ids:
                raise ValueError(f'the id "{x.id}" is used twice' if x.id in ids else '"camera" is the camera\'s own id')
            ids[x.id] = x
        nodes = {n.id: n for n in self.nodes}
        done: set[str] = set()
        for n in self.nodes:
            seen: list[str] = []
            cur: Optional[Node] = n
            while cur is not None and cur.id not in done:
                if cur.id in seen:
                    raise ValueError(f'"{n.id}" is its own ancestor')
                seen.append(cur.id)
                if cur.parent is not None and cur.parent not in nodes:
                    raise ValueError(f'"{cur.id}" has an unknown parent "{cur.parent}"')
                cur = nodes[cur.parent] if cur.parent is not None else None
            done.update(seen)
        if isinstance(self.camera.target, str) and self.camera.target not in nodes:
            raise ValueError(f'the camera looks at an unknown node "{self.camera.target}"')
        used: set[tuple[str, str]] = set()
        keys = 0
        for t in self.tracks:
            what = "camera" if t.target == "camera" else ids.get(t.target)
            if what is None:
                raise ValueError(f'a track moves an unknown "{t.target}"')
            fits = {"position": True, "rotation": True, "scale": isinstance(what, Node), "focalLength": what == "camera",
                    "opacity": isinstance(what, Node) and what.type != "empty" and (what.type != "glb" or what.material is not None),
                    "power": isinstance(what, Light)}[t.property]
            if not fits:
                raise ValueError(f'"{t.target}" has no {t.property} to animate')
            if (t.target, t.property) in used:
                raise ValueError(f'two tracks for {t.target}.{t.property}')
            used.add((t.target, t.property))
            keys += len(t.keys)
        if keys > MAX_KEYS:
            raise ValueError(f"too many keys ({keys}, up to {MAX_KEYS})")
        return self


class AssetError(ValueError):
    pass


def asset_path(root: Optional[str], rel: str, kind: str) -> Path:
    """A file named in the scene → its real path, only when it really is inside the assets folder (links followed)."""
    if not root:
        raise AssetError(f'the scene uses the file "{rel}" but no --assets-dir was given')
    if (re.search(r"[\x00-\x1f\\]|^[A-Za-z][A-Za-z0-9+.-]*:", rel) or rel.startswith(("/", "~"))
            or any(p in ("", ".", "..") for p in rel.split("/"))):
        raise AssetError(f'"{rel}" is not a plain relative path inside the assets folder')
    if Path(rel).suffix.lower() not in ASSET_EXT[kind]:
        raise AssetError(f'"{rel}": a {kind} is one of {", ".join(sorted(ASSET_EXT[kind]))}')
    base = Path(os.path.realpath(root))
    real = Path(os.path.realpath(base / rel))
    if not real.is_relative_to(base) or real == base:
        raise AssetError(f'"{rel}" leads outside the assets folder')
    if not real.is_file():
        raise AssetError(f'"{rel}" is not in the assets folder')
    if real.stat().st_size > MAX_ASSET:
        raise AssetError(f'"{rel}" is larger than {MAX_ASSET // 1048576} MB')
    if kind == "glb":
        check_glb(real, rel)
    return real


def check_glb(path: Path, rel: str) -> None:
    """A .glb must hold everything itself: a buffer or picture elsewhere ("uri") would be read from the disk by the importer."""
    with path.open("rb") as f:
        head = f.read(20)
        if len(head) < 20 or head[:4] != b"glTF" or struct.unpack("<I", head[4:8])[0] != 2 or head[16:20] != b"JSON":
            raise AssetError(f'"{rel}" is not a glTF 2 binary file')
        n = struct.unpack("<I", head[12:16])[0]
        if n > 64 * 1024 * 1024:
            raise AssetError(f'"{rel}" has too long a description')
        try:
            doc = json.loads(f.read(n))
        except (ValueError, RecursionError):
            raise AssetError(f'"{rel}" is broken') from None
    for part in ("buffers", "images"):
        for x in doc.get(part) or []:
            if isinstance(x, dict) and x.get("uri") is not None and not str(x["uri"]).startswith("data:"):
                raise AssetError(f'"{rel}" points to another file — export it with everything embedded')


def load_scene(path: str) -> tuple[SceneGraph, bytes]:
    p = Path(path)
    if p.stat().st_size > MAX_JSON:
        raise ValueError(f"the scene is larger than {MAX_JSON // 1048576} MB")
    raw = p.read_bytes()
    return SceneGraph.model_validate_json(raw), raw
