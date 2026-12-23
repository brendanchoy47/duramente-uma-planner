"""Load the raw Lua-wrapped-in-JSON module snapshots."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
from typing import Any, Iterator

from .lua_tables import LuaParseError, LuaTable, parse_lua_tables


DEFAULT_RAW_DIR = Path(__file__).resolve().parents[2] / "raw" / "legacy-import" / "modules"


@dataclass(frozen=True)
class LuaSource:
    filename: str
    key: str
    lua: str
    file_sha256: str


@dataclass
class ParsedSource:
    filename: str
    key: str
    file_sha256: str
    tables: dict[str, LuaTable]
    error: str | None = None


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_lua_sources(raw_dir: Path = DEFAULT_RAW_DIR) -> Iterator[LuaSource]:
    """Yield every Lua string inside the imported module JSON files.

    Image maps are plain JSON URL dictionaries (not Lua) and the logic module is
    not plain data, so both are intentionally skipped here.
    """
    raw_dir = Path(raw_dir)
    for path in sorted(raw_dir.glob("*.json")):
        if path.name == "modules_meta.json" or path.name.endswith("_images.json"):
            continue
        envelope = json.loads(path.read_text(encoding="utf-8"))
        sha = file_sha256(path)
        if not isinstance(envelope, dict):
            continue
        for key, value in envelope.items():
            if isinstance(value, str):
                lua = value
            elif isinstance(value, list) and all(isinstance(x, str) for x in value):
                lua = "\n".join(value)
            else:
                continue
            yield LuaSource(path.name, key, lua, sha)


def load_parsed(raw_dir: Path = DEFAULT_RAW_DIR) -> list[ParsedSource]:
    """Parse all sources; failures are recorded, never silently discarded."""
    out: list[ParsedSource] = []
    for src in iter_lua_sources(raw_dir):
        try:
            tables = parse_lua_tables(src.lua)
            out.append(ParsedSource(src.filename, src.key, src.file_sha256, tables))
        except LuaParseError as e:
            out.append(ParsedSource(src.filename, src.key, src.file_sha256, {}, str(e)))
    return out


def source(parsed: list[ParsedSource], filename: str, key: str) -> dict[str, LuaTable]:
    for p in parsed:
        if p.filename == filename and p.key == key:
            if p.error:
                raise ValueError(f"{filename}::{key} failed to parse: {p.error}")
            return p.tables
    raise KeyError(f"source {filename}::{key} not found")


def array(t: LuaTable, key: str) -> list[LuaTable]:
    value = t[key]
    if not isinstance(value, LuaTable):
        raise TypeError(f"{key} is not a table")
    rows = value.array()
    if not all(isinstance(r, LuaTable) for r in rows):
        raise TypeError(f"{key} array contains non-table values")
    return rows

