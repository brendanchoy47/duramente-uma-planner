"""Access to the fresh, politely fetched BWIKI raw snapshot (2026-12-23)."""

from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
from typing import Any

from .lua_tables import LuaParseError, LuaTable, parse_lua_tables

ROOT = Path(__file__).resolve().parents[2]
FRESH_DIR = ROOT / "raw" / "bwiki" / "2026-12-23"

# Raw-data modules only. The other fetched .lua files are wrapper/display code
# kept for provenance of code meanings (effect types, interpolation, etc.).
DATA_MODULES: dict[str, str] = {
    "skills_jp": "module_技能数据库内容.lua",
    "skills_jp2": "module_技能数据库内容2.lua",
    "skills_cn": "module_技能简中数据库内容.lua",
    "skills_jp_text": "module_技能组数据库内容文本.lua",
    "db_base": "module_数据库内容.lua",
    "skill_sets": "module_技能组数据库内容.lua",
    "support_cn": "module_简中支援卡效果数据库内容.lua",
    "support_jp": "module_支援卡效果数据库内容.lua",
    "text_cn": "module_简中数据库内容.lua",
    "events1": "module_事件数据库.lua",
    "events2": "module_事件数据库2.lua",
    "events_cn_text": "module_事件简中数据库内容.lua",
    "evolution_cn": "module_简中进化数据库.lua",
    "training_cn": "module_简中剧本数据库内容.lua",
}

CODE_MODULES: dict[str, str] = {
    "effect_labels": "module_支援卡突破属性.lua",
    "support_wrapper": "module_支援卡效果数据库.lua",
    "event_wrapper": "module_事件查询.lua",
}


@lru_cache(maxsize=None)
def load_raw_module(filename: str, directory: str | None = None) -> str:
    base = Path(directory) if directory else FRESH_DIR
    return (base / filename).read_text(encoding="utf-8-sig")


@lru_cache(maxsize=None)
def load_data(key: str, directory: str | None = None) -> dict[str, LuaTable]:
    return parse_lua_tables(load_raw_module(DATA_MODULES[key], directory))


def table_rows(tables: dict[str, LuaTable], name: str) -> list[LuaTable]:
    table = tables[name]
    if not table.is_array():
        raise ValueError(f"{name} is not an array table")
    rows = table.array()
    if not all(isinstance(r, LuaTable) for r in rows):
        raise ValueError(f"{name} has non-table rows")
    return rows


def rows_by_id(rows: list[LuaTable], field: str = "id") -> dict[str, LuaTable]:
    out: dict[str, LuaTable] = {}
    for r in rows:
        value = r.get(field)
        if value is None:
            raise ValueError(f"row lacks {field}: {r}")
        key = str(value)
        if key in out:
            raise ValueError(f"duplicate {field}={key}")
        out[key] = r
    return out


def fetch_metadata(directory: str | None = None) -> dict[str, Any]:
    base = Path(directory) if directory else FRESH_DIR
    return json.loads((base / "fetch_log.json").read_text(encoding="utf-8"))

