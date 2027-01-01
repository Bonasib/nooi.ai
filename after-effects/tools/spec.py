"""What the tools share: the folder, the spec, and a reader for the part of JSON Schema that our schema uses. Standard library only."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "schemas" / "project_spec.schema.json"
SOUND_TYPES = (".wav", ".aif", ".aiff", ".mp3")
TYPES = {"object": dict, "array": list, "string": str, "boolean": bool}


def against(schema: dict, value, at: str = "spec", root: dict | None = None) -> list[str]:
    """Everything that is wrong with `value`, in sentences: an empty list when it holds."""
    root = root or schema
    if "$ref" in schema:
        node = root
        for part in schema["$ref"].lstrip("#/").split("/"):
            node = node[part]
        return against(node, value, at, root)
    if "enum" in schema and value not in schema["enum"]:
        return [f"{at}: {value!r} isn't one of {', '.join(map(str, schema['enum']))}"]
    kind = schema.get("type")
    number = isinstance(value, (int, float)) and not isinstance(value, bool)
    if kind in ("number", "integer"):
        if not number or (kind == "integer" and value != int(value)):
            return [f"{at}: {'a whole number' if kind == 'integer' else 'a number'} is expected"]
    elif kind and not isinstance(value, TYPES[kind]):
        return [f"{at}: {kind} is expected"]
    bad: list[str] = []
    if number:
        if "minimum" in schema and value < schema["minimum"]: bad.append(f"{at}: {value} is under {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]: bad.append(f"{at}: {value} is over {schema['maximum']}")
    if isinstance(value, str):
        if len(value) < schema.get("minLength", 0): bad.append(f"{at}: too short")
        if len(value) > schema.get("maxLength", 10**9): bad.append(f"{at}: over {schema['maxLength']} letters")
        if "pattern" in schema and not re.search(schema["pattern"], value): bad.append(f"{at}: {value!r} doesn't fit {schema['pattern']}")
    if isinstance(value, list):
        if len(value) < schema.get("minItems", 0): bad.append(f"{at}: at least {schema['minItems']} are needed")
        if len(value) > schema.get("maxItems", 10**9): bad.append(f"{at}: {schema['maxItems']} at most")
        for i, v in enumerate(value): bad += against(schema.get("items", {}), v, f"{at}[{i}]", root)
    if isinstance(value, dict):
        props = schema.get("properties", {})
        bad += [f"{at}: \"{k}\" is missing" for k in schema.get("required", []) if k not in value]
        for k, v in value.items():
            if k in props: bad += against(props[k], v, f"{at}.{k}", root)
            elif schema.get("additionalProperties") is False: bad.append(f"{at}: \"{k}\" isn't known")
    return bad


def load(path: str | Path) -> tuple[dict, list[str]]:
    """The spec and what is wrong with its shape."""
    try: spec = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError: return {}, [f"there is no file {path}"]
    except (json.JSONDecodeError, UnicodeDecodeError) as e: return {}, [f"{path} isn't valid JSON: {e}"]
    return spec, against(json.loads(SCHEMA.read_text(encoding="utf-8")), spec)


def asset(path: str, root: Path = ROOT) -> Path | None:
    """A file of this folder; None when the path leads out of it."""
    p = (root / path).resolve()
    return p if p.is_relative_to((root / "assets").resolve()) else None


def sound_of(cue: dict, kind: str, root: Path = ROOT) -> Path | None:
    """The cue's own file, else assets/sfx/<tag>.* or assets/vo/<id>.*"""
    if cue.get("file"):
        p = asset(cue["file"], root)
        return p if p and p.is_file() else None
    name = cue["tag"] if kind == "sfx" else cue["id"]
    return next((p for e in SOUND_TYPES if (p := root / "assets" / kind / (name + e)).is_file()), None)


def clock(frame: int, fps: int) -> str:
    """Timecode, hours:minutes:seconds:frames."""
    s, f = divmod(int(frame), fps)
    return f"{s // 3600:02d}:{s // 60 % 60:02d}:{s % 60:02d}:{f:02d}"
