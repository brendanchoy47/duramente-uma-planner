"""Build the validated, app-ready Simplified Chinese canonical database."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from collections import defaultdict
from typing import Any, Mapping

from . import __version__
from .fresh_snapshot import (
    DATA_MODULES, FRESH_DIR, ROOT, fetch_metadata, load_data, load_raw_module,
    rows_by_id, table_rows,
)
from .lua_tables import LuaParseError, LuaTable
from .raw_loader import file_sha256
from .support_effects import (
    CARD_KIND_LABELS, EFFECT_TYPE_LABELS, LIMIT_BREAK_GRADES, RARITY_LABELS,
    TRAINING_TYPE_LABELS, card_level_for_break, card_training_effects,
)

SCHEMA_VERSION = "0.7.0"
DATA_DIR = ROOT / "data"


def _plain(value: Any) -> Any:
    if isinstance(value, LuaTable):
        return value.to_plain()
    return value


def _int(value: Any) -> int:
    return int(str(value))


def _num(value: Any) -> int | float:
    text = str(value)
    if re.fullmatch(r"[+-]?\d+", text):
        return int(text)
    return float(text)


def _sorted_ids(rows: list[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    return sorted(rows, key=lambda r: (len(str(r["id"])), str(r["id"])))


def _text_map(tables: dict[str, LuaTable], name: str) -> dict[str, str]:
    return {str(r["index"]): str(r["text"]) for r in table_rows(tables, name)}


def _skill_properties(effects: list[dict[str, Any]]) -> dict[str, list[str]]:
    """Derive verified filter properties from raw activation-condition codes.

    Only direction/equality conditions explicitly present in the skill data are
    tagged; a generic skill with no style/distance restriction is not assigned
    to every bucket.
    """
    text = " & ".join(((e.get("precondition") or "") + " & " + (e.get("condition") or "")) for e in effects)

    def equal_values(key: str) -> set[int]:
        return {int(v) for v in re.findall(r"(?<![A-Za-z0-9_])" + re.escape(key) + r"\s*==\s*(-?\d+)", text)}

    style_map = {1: "领跑", 2: "跟前", 3: "居中", 4: "后追"}
    distance_map = {1: "短距离", 2: "英里", 3: "中距离", 4: "长距离"}
    ground_map = {1: "草地", 2: "泥地"}
    styles = equal_values("running_style")
    distances = equal_values("distance_type")
    grounds = equal_values("ground_type")
    phases: list[str] = []
    phase_exact = equal_values("phase")
    phase_random = equal_values("phase_random")
    if 0 in phase_exact or 0 in phase_random:
        phases.append("前期")
    if 1 in phase_exact or 1 in phase_random:
        phases.append("中期")
    if 2 in phase_exact or 2 in phase_random or re.search(r"(?<![A-Za-z0-9_])phase\s*>=\s*2(?:\D|$)", text):
        phases.append("后期")
    lastspurt = equal_values("is_lastspurt")
    lastspurt_token = any(int(v) != 0 for v in re.findall(r"(?<![A-Za-z0-9_])lastspurt\s*==\s*(-?\d+)", text))
    if 1 in lastspurt or 3 in phase_exact or 3 in phase_random or lastspurt_token:
        phases.append("冲刺")
    if any(re.search(r"(?<![A-Za-z0-9_])" + key + r"\s*==\s*1(?:\D|$)", text) for key in ("is_finalcorner", "is_finalcorner_random", "is_finalcorner_laterhalf")):
        phases.append("最终弯道")
    if any(re.search(r"(?<![A-Za-z0-9_])" + key + r"\s*==\s*1(?:\D|$)", text) for key in ("is_last_straight", "is_last_straight_onetime")):
        phases.append("最终直线")
    return {
        "running_styles": [style_map[v] for v in sorted(styles) if v in style_map],
        "distances": [distance_map[v] for v in sorted(distances) if v in distance_map],
        "grounds": [ground_map[v] for v in sorted(grounds) if v in ground_map],
        "phases": phases,
    }


def _rarity_class(rarity: int, category: int) -> str:
    if rarity == 1 and category <= 4:
        return "white"
    if rarity == 2:
        return "gold"
    if rarity == 6:
        return "evolved"
    if rarity in (3, 4, 5) and category == 5:
        return "unique"
    if rarity == 1 and category == 5:
        return "inherited"
    return "special"


def build_skills() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    cn = load_data("skills_cn")
    raw_rows = table_rows(cn, "skill_data")
    ids = rows_by_id(raw_rows)
    names = _text_map(cn, "text_data_47")
    descriptions = _text_map(cn, "text_data_48")
    if set(names) != set(ids) or set(descriptions) != set(ids):
        raise ValueError("SC skill text tables do not exactly cover sk_cn.skill_data")
    db = load_data("db_base")
    costs = {str(r["id"]): r for r in table_rows(db, "single_mode_skill_need_point")}

    skills: list[dict[str, Any]] = []
    for sid in sorted(ids, key=lambda x: (len(x), x)):
        r = ids[sid]
        effects: list[dict[str, Any]] = []
        for i in (1, 2, 3):
            abilities = []
            for j in (1, 2, 3):
                if f"ability_type_{i}_{j}" not in r.items:
                    continue
                code = _int(r[f"ability_type_{i}_{j}"])
                if code == 0:
                    continue
                abilities.append({
                    "type": code,
                    "value": _num(r[f"float_ability_value_{i}_{j}"]),
                    "value_usage": _int(r[f"ability_value_usage_{i}_{j}"]),
                    "target_type": _int(r[f"target_type_{i}_{j}"]),
                    "target_value": _num(r[f"target_value_{i}_{j}"]),
                })
            if not abilities and not str(r.get(f"condition_{i}", "")):
                continue
            effects.append({
                "slot": i,
                "precondition": str(r.get(f"precondition_{i}", "")),
                "condition": str(r.get(f"condition_{i}", "")),
                "duration": _num(r[f"float_ability_time_{i}"]),
                "duration_usage": _int(r[f"ability_time_usage_{i}"]),
                "cooldown": _num(r[f"float_cooldown_time_{i}"]),
                "abilities": abilities,
            })
        cost = costs.get(sid)
        unique = str(r.get("unique_skill_id_1", "0"))
        skills.append({
            "id": sid,
            "name": names[sid],
            "description": descriptions[sid],
            "rarity": _int(r["rarity"]),
            "category": _int(r["skill_category"]),
            "rarity_class": _rarity_class(_int(r["rarity"]), _int(r["skill_category"])),
            "group_id": str(r["group_id"]),
            "group_rate": _int(r["group_rate"]),
            "grade_value": _int(r["grade_value"]),
            "exp_type": _int(r["exp_type"]),
            "unique_skill_id": None if unique in ("0", "") else unique,
            "icon_id": str(r.get("icon_id", "")),
            "pt": None if cost is None else _int(cost["need_skill_point"]),
            "pt_status_type": None if cost is None else _int(cost["status_type"]),
            "pt_solvable_type": None if cost is None else _int(cost["solvable_type"]),
            "effects": effects,
            "properties": _skill_properties(effects),
        })
    summary = {
        "rows": len(skills),
        "named": sum(1 for s in skills if s["name"].strip()),
        "with_pt_cost": sum(1 for s in skills if s["pt"] is not None),
        "without_pt_cost": sum(1 for s in skills if s["pt"] is None),
    }
    # Human-readable page facts from the same BWIKI SMW snapshot. Canonical SC
    # names/descriptions/costs remain from sk_cn + PT table; these facts only
    # populate the user-facing skill table.
    facts: dict[str, dict[str, list[str]]] = {}
    jp_name_to_id: dict[str, str] = {}
    for filename in ("smw_skill_pages_raw.json", "smw_skill_pages_details_raw.json"):
        raw = json.loads((FRESH_DIR / filename).read_text(encoding="utf-8"))
        for item in raw["query"]["results"].values():
            p = item.get("printouts", {})
            ids = _pv(p.get("ID"))
            if not ids:
                continue
            sid = str(ids[0])
            rec = facts.setdefault(sid, {})
            for key, values in p.items():
                vals = [str(x) for x in _pv(values) if str(x) != ""]
                if vals and not rec.get(key):
                    rec[key] = vals
            jp_names = _pv(p.get("技能名"))
            if jp_names:
                jp_name_to_id[str(jp_names[0])] = sid
    canonical_by_id = {s["id"]: s for s in skills}
    sc_terms = {"逃马": "领跑", "先行": "跟前", "差行": "居中", "追马": "后追"}

    def localize_terms(text: str) -> str:
        for old, new in sc_terms.items():
            text = text.replace(old, new)
        return text

    def first(rec: dict[str, list[str]], key: str) -> str | None:
        values = rec.get(key)
        return localize_terms(values[0]) if values else None

    def resolve_names(names: list[str]) -> list[dict[str, str | None]]:
        out = []
        for name in names:
            rid = jp_name_to_id.get(name)
            out.append({"id": rid, "name": canonical_by_id[rid]["name"] if rid in canonical_by_id else localize_terms(name)})
        return out

    for s in skills:
        rec = facts.get(s["id"], {})
        s["display"] = {
            "rarity_label": first(rec, "稀有度"),
            "condition_limit": first(rec, "条件限制"),
            "icon_color": first(rec, "图标颜色"),
            "trigger_condition": first(rec, "触发条件"),
            "effect_type_text": first(rec, "技能类型"),
            "effect_value_text": first(rec, "技能数值"),
            "duration_text": first(rec, "持续时间"),
            "cooldown_text": first(rec, "冷却时间"),
            "total_pt_text": first(rec, "共需技能PT"),
            "prerequisites": resolve_names(rec.get("前置技能", [])),
            "unlocks": resolve_names(rec.get("可解锁技能", [])),
        }
    return skills, summary


def build_trainees(skills: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    db = load_data("db_base")
    text = load_data("text_cn")
    base_rows = table_rows(db, "card_data")
    rarity_rows = table_rows(db, "card_rarity_data")
    available_rows = table_rows(db, "available_skill_set")
    skill_sets = {str(r["id"]): r for r in table_rows(load_data("skill_sets"), "skill_set")}
    skill_by_id = {s["id"]: s for s in skills}
    wiki_skill_names: dict[str, str] = {}
    wiki_skill_icons: dict[str, str] = {}
    for filename in ("smw_skill_pages_raw.json",):
        raw = json.loads((FRESH_DIR / filename).read_text(encoding="utf-8"))
        for item in raw["query"]["results"].values():
            p = item.get("printouts", {})
            ids, cn = _pv(p.get("ID")), _pv(p.get("中文名"))
            if ids and cn and str(ids[0]) not in wiki_skill_names:
                wiki_skill_names[str(ids[0])] = str(cn[0]).replace("<br>", " ").strip()
            icons = _pv(p.get("图标icon"))
            if ids and icons and str(ids[0]) not in wiki_skill_icons:
                wiki_skill_icons[str(ids[0])] = str(icons[0])
    raw_skill_by_id: dict[str, Mapping[str, Any]] = {}
    for raw_key in ("skills_jp", "skills_jp2"):
        for r in table_rows(load_data(raw_key), "skill_data"):
            raw_skill_by_id.setdefault(str(r["id"]), r)
    evolutions_by_card: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in table_rows(load_data("evolution_cn"), "skill_upgrade_description"):
        sid = str(r["skill_id"])
        target = skill_by_id.get(sid)
        if target is None:
            continue
        evolutions_by_card[str(r["card_id"])].append({
            "skill_id": sid,
            "rank": _int(r["rank"]),
            "name": target["name"],
            "icon_id": target["icon_id"],
            "rarity_class": "evolved",
        })
    for items in evolutions_by_card.values():
        items.sort(key=lambda x: (x["rank"], x["skill_id"]))

    chara_names = _text_map(text, "text_data_6")
    costume_names = _text_map(text, "text_data_5")
    va = _text_map(text, "text_data_7")
    birthdays = _text_map(text, "text_data_157")
    heights = _text_map(text, "text_data_158")
    taglines = _text_map(text, "text_data_144")
    intros = _text_map(text, "text_data_163")  # character intros; text_data_88 is support cards

    avail_by_set: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in available_rows:
        sid = str(r["skill_id"])
        raw = raw_skill_by_id.get(sid)
        rc = _rarity_class(_int(raw["rarity"]), _int(raw["skill_category"])) if raw is not None else None
        avail_by_set[str(r["available_skill_set_id"])].append({
            "skill_id": sid,
            "name": skill_by_id[sid]["name"] if sid in skill_by_id else wiki_skill_names.get(sid),
            "in_sc_skill_table": sid in skill_by_id,
            "rarity_class": rc,
            "icon_id": skill_by_id[sid]["icon_id"] if sid in skill_by_id else wiki_skill_icons.get(sid, str(raw.get("icon_id", "")) if raw is not None and str(raw.get("icon_id", "0")) != "0" else ""),
            "need_rank": _int(r["need_rank"]),
        })
    for vals in avail_by_set.values():
        vals.sort(key=lambda x: (x["need_rank"], len(x["skill_id"]), x["skill_id"]))

    rarity_by_card: dict[str, list[LuaTable]] = defaultdict(list)
    for r in rarity_rows:
        rarity_by_card[str(r["card_id"])].append(r)

    trainees: list[dict[str, Any]] = []
    for c in _sorted_ids(base_rows):
        cid = str(c["id"])
        chara_id = str(c["chara_id"])
        variants: list[dict[str, Any]] = []
        for rr in sorted(rarity_by_card.get(cid, []), key=lambda r: _int(r["rarity"])):
            set_id = str(rr["skill_set"])
            skill_set = skill_sets.get(set_id)
            skill_id = skill_name = skill_level = None
            if skill_set is not None:
                for n in range(1, 21):
                    v = str(skill_set.get(f"skill_id{n}", "0"))
                    if v not in ("0", ""):
                        skill_id = v
                        skill_name = skill_by_id[v]["name"] if v in skill_by_id else None
                        skill_level = _int(skill_set.get(f"skill_level{n}", "0"))
                        break
            variants.append({
                "id": str(rr["id"]),
                "rarity": _int(rr["rarity"]),
                "base_stats": {k: _int(rr[k]) for k in ("speed", "stamina", "pow", "guts", "wiz")},
                "max_stats": {k: _int(rr[k]) for k in ("max_speed", "max_stamina", "max_pow", "max_guts", "max_wiz")},
                "aptitudes": {k: _int(rr[k]) for k in (
                    "proper_distance_short", "proper_distance_mile", "proper_distance_middle", "proper_distance_long",
                    "proper_running_style_nige", "proper_running_style_senko", "proper_running_style_sashi", "proper_running_style_oikomi",
                    "proper_ground_turf", "proper_ground_dirt",
                )},
                "skill_set_id": set_id,
                "skill_set_skill_id": skill_id,
                "skill_set_skill_name": skill_name,
                "skill_set_skill_level": skill_level,
                "dress_ids": {"get_dress_id_1": str(rr.get("get_dress_id_1", "0")), "get_dress_id_2": str(rr.get("get_dress_id_2", "0"))},
            })
        available_id = str(c.get("available_skill_set_id", "0"))
        trainees.append({
            "id": cid,
            "chara_id": chara_id,
            "chara_name": chara_names.get(chara_id),
            "costume_name": costume_names.get(cid),
            "display_name": ((chara_names.get(chara_id) or "") + (costume_names.get(cid) or "")).strip() or None,
            "has_cn_costume_name": cid in costume_names,
            "default_rarity": _int(c["default_rarity"]),
            "limited_chara": str(c.get("limited_chara", "0")) not in ("0", ""),
            "running_style": _int(c["running_style"]),
            "growth": {k: _int(c[f"talent_{k}"]) for k in ("speed", "stamina", "pow", "guts", "wiz")},
            "available_skill_set_id": available_id,
            "learnable_skills": avail_by_set.get(available_id, []),
            "evolution_skills": evolutions_by_card.get(cid, []),
            "rarity_variants": variants,
        })

    characters: list[dict[str, Any]] = []
    for chara_id in sorted({t["chara_id"] for t in trainees}, key=lambda x: (len(x), x)):
        characters.append({
            "chara_id": chara_id,
            "name": chara_names.get(chara_id),
            "va": va.get(chara_id),
            "birthday": birthdays.get(chara_id),
            "height": heights.get(chara_id),
            "tagline": taglines.get(chara_id),
            "intro": intros.get(chara_id),
            "trainee_ids": [t["id"] for t in trainees if t["chara_id"] == chara_id],
        })
    summary = {
        "characters": len(characters),
        "characters_named_cn": sum(1 for c in characters if c["name"]),
        "trainees_raw": len(trainees),
        "trainees_with_cn_costume_name": sum(1 for t in trainees if t["has_cn_costume_name"]),
        "trainees_without_cn_costume_name": sum(1 for t in trainees if not t["has_cn_costume_name"]),
        "rarity_variants": sum(len(t["rarity_variants"]) for t in trainees),
        "trainees_with_evolution_skills": sum(1 for t in trainees if t["evolution_skills"]),
        "evolution_skill_references": sum(len(t["evolution_skills"]) for t in trainees),
        "trainees_with_learnable_skills": sum(1 for t in trainees if t["learnable_skills"]),
        "learnable_refs_without_cn_name": sum(1 for t in trainees for x in t["learnable_skills"] if x["name"] is None),
        "learnable_refs_not_in_sc_table": sum(1 for t in trainees for x in t["learnable_skills"] if not x["in_sc_skill_table"]),
        "rarity_variants_without_cn_featured_skill_name": sum(1 for t in trainees for v in t["rarity_variants"] if v["skill_set_skill_id"] and v["skill_set_skill_name"] is None),
    }
    return trainees, characters, summary


def load_jp_skill_page_map() -> tuple[dict[str, dict[str, Any]], list[str]]:
    """Japanese skill-page title/name -> ``{skill_id, name_jp, wiki_name_cn}``."""
    mapping: dict[str, dict[str, Any]] = {}
    page_files: list[str] = []
    for path in sorted(FRESH_DIR.glob("skill_pages_raw_batch*.json")):
        page_files.append(path.name)
        page_data = json.loads(path.read_text(encoding="utf-8"))
        for page in page_data.get("query", {}).get("pages", []):
            if page.get("missing"):
                continue
            text = page["revisions"][0]["slots"]["main"]["content"]
            idm = re.search(r"\|\s*ID\s*=\s*(\d+)", text)
            jp = re.search(r"\|\s*技能名\s*=\s*([^\n|]+)", text)
            cn = re.search(r"\|\s*中文名\s*=\s*([^\n|]+)", text)
            if not idm:
                continue
            rec = {"skill_id": idm.group(1), "name_jp": jp.group(1).strip() if jp else page["title"], "wiki_name_cn": cn.group(1).strip() if cn else None}
            mapping[page["title"]] = rec
            mapping.setdefault(rec["name_jp"], rec)
    return mapping, page_files


def _pv(value: Any) -> list[Any]:
    if value is None or value == "":
        return []
    return value if isinstance(value, list) else [value]


def build_support_cards() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    data = load_data("support_cn")
    card_rows = table_rows(data, "support_card_data")
    effect_rows = table_rows(data, "support_card_effect_table")
    unique_rows = rows_by_id(table_rows(data, "support_card_unique_effect"))
    text = load_data("text_cn")
    names = _text_map(text, "text_data_75")
    chara_names = _text_map(text, "text_data_6")
    effects_by_card: dict[str, list[LuaTable]] = defaultdict(list)
    for r in effect_rows:
        effects_by_card[str(r["id"])].append(r)
    missing = sorted(set(str(r["id"]) for r in card_rows) - set(names))
    if missing:
        raise ValueError(f"support cards without CN names: {missing[:10]}")
    skills_list, _ = build_skills()
    skill_by_id = {s["id"]: s for s in skills_list}
    raw_skill_by_id: dict[str, Mapping[str, Any]] = {}
    for raw_key in ("skills_jp", "skills_jp2"):
        for row in table_rows(load_data(raw_key), "skill_data"):
            raw_skill_by_id.setdefault(str(row["id"]), row)
    jp_map, _ = load_jp_skill_page_map()
    jp_by_id = {rec["skill_id"]: rec for rec in jp_map.values()}
    raw_smw = json.loads((FRESH_DIR / "smw_support_cards_raw.json").read_text(encoding="utf-8"))
    smw_facts: dict[str, dict[str, Any]] = {}
    for page_title, item in raw_smw["query"]["results"].items():
        p = item.get("printouts", {})
        ids = _pv(p.get("ID"))
        if not ids:
            continue
        sid = str(ids[0])
        if sid in smw_facts:
            raise ValueError(f"duplicate support-card fact ID {sid}")
        smw_facts[sid] = {
            "page_title": str(page_title),
            "name_jp": str(_pv(p.get("卡名"))[0]) if _pv(p.get("卡名")) else None,
            "event_skill_ids": [str(x) for x in _pv(p.get("事件技能id"))],
            "training_skill_ids": [str(x) for x in _pv(p.get("所持技能id"))],
            "rarity": [str(x) for x in _pv(p.get("稀有度"))],
            "type": [str(x) for x in _pv(p.get("类型"))],
            "chara_id": [str(x) for x in _pv(p.get("关联角色id"))],
        }

    def resolve_skill(skill_id: str) -> dict[str, Any]:
        canon = skill_by_id.get(skill_id)
        jp = jp_by_id.get(skill_id)
        raw = raw_skill_by_id.get(skill_id)
        return {
            "skill_id": skill_id,
            "name": canon["name"] if canon else (jp or {}).get("wiki_name_cn"),
            "name_jp": (jp or {}).get("name_jp"),
            "in_sc_skill_table": canon is not None,
            "rarity_class": canon["rarity_class"] if canon else (_rarity_class(_int(raw["rarity"]), _int(raw["skill_category"])) if raw is not None else None),
            "icon_id": canon["icon_id"] if canon else (str(raw.get("icon_id", "")) if raw is not None and str(raw.get("icon_id", "0")) != "0" else None),
        }

    cards: list[dict[str, Any]] = []
    for r in _sorted_ids(card_rows):
        cid = str(r["id"])
        rarity = _int(r["rarity"])
        unique_id = str(r["unique_effect_id"])
        unique_row = unique_rows.get(unique_id) if unique_id not in ("0", "") else None
        if unique_id not in ("0", "") and unique_row is None:
            raise ValueError(f"support card {cid} references missing unique effect {unique_id}")
        effects = card_training_effects(r, effects_by_card.get(cid, []), unique_row)
        command_id = str(r.get("command_id", "0"))
        kind = str(r.get("support_card_type", "0"))
        rarity_label = RARITY_LABELS[rarity]
        type_label = TRAINING_TYPE_LABELS.get(command_id) or CARD_KIND_LABELS.get(kind)
        fact = smw_facts.get(cid)
        if fact is None:
            raise ValueError(f"no SMW support-card fact for CN card {cid}")
        if fact["rarity"] and fact["rarity"][0] != rarity_label:
            raise ValueError(f"support card {cid}: raw rarity {rarity_label} != SMW {fact['rarity']}")
        if fact["type"] and fact["type"][0] != type_label:
            raise ValueError(f"support card {cid}: raw type {type_label} != SMW {fact['type']}")
        event_skills = [resolve_skill(sid) for sid in fact["event_skill_ids"]]
        training_skills = [resolve_skill(sid) for sid in fact["training_skill_ids"]]
        combined: dict[str, dict[str, Any]] = {}
        for source_name, refs in (("event", event_skills), ("training", training_skills)):
            for ref in refs:
                entry = combined.setdefault(ref["skill_id"], {**ref, "sources": []})
                if source_name not in entry["sources"]:
                    entry["sources"].append(source_name)
        unresolved = [s for s in combined.values() if not s["in_sc_skill_table"]]
        card = {
            "id": cid,
            "name": names[cid],
            "name_jp": fact["name_jp"],
            "chara_id": str(r["chara_id"]),
            "chara_name": chara_names.get(str(r["chara_id"])),
            "rarity": rarity,
            "rarity_label": rarity_label,
            "support_card_type": _int(kind),
            "card_kind_label": CARD_KIND_LABELS.get(kind),
            "command_id": _int(command_id),
            "training_type_label": TRAINING_TYPE_LABELS.get(command_id),
            "command_type": _int(r.get("command_type", "0")),
            "skill_set_id_raw": str(r.get("skill_set_id", "0")),
            "event_skills": event_skills,
            "training_skills": training_skills,
            "granted_skills": sorted(combined.values(), key=lambda x: (len(x["skill_id"]), x["skill_id"])),
            "granted_skills_status": "mapped_from_support_card_properties" if fact["event_skill_ids"] or fact["training_skill_ids"] else "none_listed_by_source",
            "skill_evidence": {
                "source": "BWIKI SMW support-card page properties 事件技能id / 所持技能id",
                "source_page_title_jp": fact["page_title"],
                "event_skill_ids": fact["event_skill_ids"],
                "training_skill_ids": fact["training_skill_ids"],
                "unresolved_skill_ids": [s["skill_id"] for s in unresolved],
            },
            "start_date_raw": _int(r.get("start_date", "0")),
            "unique_effect_id": None if unique_id == "0" else unique_id,
            "training_effects": effects,
        }
        cards.append(card)
    all_types = sorted({int(r["type"]) for r in effect_rows})
    event_refs = [s for c in cards for s in c["event_skills"]]
    training_refs = [s for c in cards for s in c["training_skills"]]
    summary = {
        "cards": len(cards),
        "rarity_counts": dict(sorted(Counter(c["rarity_label"] for c in cards).items())),
        "training_type_counts": dict(sorted(Counter(c["training_type_label"] or "non-training" for c in cards).items())),
        "with_unique_effect": sum(1 for c in cards if c["unique_effect_id"]),
        "effect_types_in_regular_rows": all_types,
        "unknown_regular_effect_types": [t for t in all_types if t not in EFFECT_TYPE_LABELS],
        "cards_with_special_unique_raw": sum(1 for c in cards if c["training_effects"]["unique_effect"] and c["training_effects"]["unique_effect"]["special_raw"]),
        "cards_with_smw_skill_properties": len(cards),
        "cards_with_event_skills": sum(1 for c in cards if c["event_skills"]),
        "cards_with_training_skills": sum(1 for c in cards if c["training_skills"]),
        "cards_with_any_skills": sum(1 for c in cards if c["granted_skills"]),
        "cards_with_no_listed_skills": [c["id"] for c in cards if not c["granted_skills"]],
        "event_skill_references": len(event_refs),
        "event_skill_distinct_ids": len({s["skill_id"] for s in event_refs}),
        "training_skill_references": len(training_refs),
        "training_skill_distinct_ids": len({s["skill_id"] for s in training_refs}),
        "distinct_skills_known_on_cards": len({s["skill_id"] for c in cards for s in c["granted_skills"]}),
        "unresolved_skill_ids": sorted({s["skill_id"] for s in event_refs + training_refs if not s["in_sc_skill_table"]}),
        "references_without_sc_definition": sum(1 for s in event_refs + training_refs if not s["in_sc_skill_table"]),
        "smw_cards_available_including_jp": len(smw_facts),
    }
    return cards, summary


def build_event_facts(skills_for_facts: list[dict[str, Any]] | None = None) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Normalise public SMW event facts and resolve Japanese skill labels to IDs.

    Resolution comes from raw wikitext of Japanese skill pages fetched from the
    same wiki snapshot. ``无`` is a sentinel for "none", not a skill.
    """
    if skills_for_facts is None:
        # Local import avoids a circular dependency with build_database's order.
        skills_for_facts, _ = build_skills()
    by_id = {s["id"]: s for s in skills_for_facts}
    raw = json.loads((FRESH_DIR / "smw_events_raw.json").read_text(encoding="utf-8"))
    results = raw["query"]["results"]
    mapping, page_files = load_jp_skill_page_map()

    facts: list[dict[str, Any]] = []
    unidentified: list[dict[str, Any]] = []
    for page_title, item in results.items():
        p = item.get("printouts", {})
        ids = _pv(p.get("ID"))
        owner_labels = [str(x) for x in _pv(p.get("所属"))]
        related_raw = [str(x) for x in _pv(p.get("关联技能"))]
        options = []
        for n in range(1, 9):
            effects = [str(x) for x in _pv(p.get(f"选项{n}效果中文"))]
            if effects:
                options.append({"option": n, "effects": effects})
        related = []
        for name in related_raw:
            if name in ("无", "無", ""):
                continue
            rec = mapping.get(name)
            if rec:
                sid = rec["skill_id"]
                related.append({
                    "name_jp": name, "skill_id": sid,
                    "name_cn": by_id[sid]["name"] if sid in by_id else rec.get("wiki_name_cn"),
                    "in_sc_skill_table": sid in by_id,
                })
            else:
                related.append({"name_jp": name, "skill_id": None, "name_cn": None, "in_sc_skill_table": False})
        fact = {
            "event_id": str(ids[0]) if ids else None,
            "page_title": str(page_title),
            "page_url": item.get("fullurl"),
            "name_jp": str(_pv(p.get("事件名"))[0]) if _pv(p.get("事件名")) else None,
            "owner_labels_raw": owner_labels,
            "related_skills": related,
            "options": options,
        }
        if fact["event_id"]:
            facts.append(fact)
        else:
            unidentified.append(fact)
    facts.sort(key=lambda f: (len(f["event_id"]), f["event_id"]))
    stats = {
        "raw_smw_records": len(results),
        "facts_with_event_id": len(facts),
        "unidentified_raw_records": len(unidentified),
        "facts_with_options": sum(1 for f in facts if f["options"]),
        "facts_with_related_skills": sum(1 for f in facts if f["related_skills"]),
        "distinct_related_skill_names": len({r["name_jp"] for f in facts for r in f["related_skills"]}),
        "related_skill_references": sum(len(f["related_skills"]) for f in facts),
        "related_skill_references_resolved_to_id": sum(1 for f in facts for r in f["related_skills"] if r["skill_id"]),
        "resolved_ids_in_sc_skills": len({r["skill_id"] for f in facts for r in f["related_skills"] if r["in_sc_skill_table"]}),
        "unresolved_names": sorted({r["name_jp"] for f in facts for r in f["related_skills"] if r["skill_id"] is None}),
        "unidentified_page_titles": [f["page_title"] for f in unidentified],
        "jp_skill_page_mapping": {"pages_parsed": len(mapping), "files": page_files},
    }
    return facts, stats


def build_events() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    ev1 = table_rows(load_data("events1"), "single_mode_story_data")
    ev2 = table_rows(load_data("events2"), "single_mode_story_data")
    texts = _text_map(load_data("events_cn_text"), "text_data_181")
    grouped: dict[str, dict[str, Any]] = {}
    raw_rows = 0
    associations: set[tuple[str, ...]] = set()
    for r in ev1 + ev2:
        raw_rows += 1
        sid = str(r["story_id"])
        short = str(r.get("short_story_id", "0"))
        card_id = str(r.get("card_id", "0"))
        chara_id = str(r.get("card_chara_id", "0"))
        support_id = str(r.get("support_card_id", "0"))
        support_chara = str(r.get("support_chara_id", "0"))
        if chara_id != "0":
            owner_type = "trainee_specific" if card_id != "0" else "character_common"
        elif support_id != "0":
            owner_type = "support_card_specific"
        elif support_chara != "0":
            owner_type = "support_character_common"
        else:
            owner_type = "common"
        g = grouped.setdefault(sid, {"short_ids": set(), "owners": set()})
        if short != "0":
            g["short_ids"].add(short)
        assoc = (owner_type, card_id, chara_id, support_id, support_chara)
        g["owners"].add(assoc)
        associations.add((sid,) + assoc)
    events: list[dict[str, Any]] = []
    for sid, g in grouped.items():
        shorts = sorted(g["short_ids"], key=lambda x: (len(x), x))
        name = texts.get(sid)
        if not name:
            for short in shorts:
                if texts.get(short):
                    name = texts[short]
                    break
        owners = []
        for owner_type, card_id, chara_id, support_id, support_chara in sorted(g["owners"]):
            owners.append({
                "owner_type": owner_type,
                "card_id": None if card_id == "0" else card_id,
                "card_chara_id": None if chara_id == "0" else chara_id,
                "support_card_id": None if support_id == "0" else support_id,
                "support_chara_id": None if support_chara == "0" else support_chara,
            })
        events.append({
            "story_id": sid,
            "short_story_ids": shorts,
            "name": name,
            "owners": owners,
            "choices": None,
            "choices_status": "missing_source",
        })
    events.sort(key=lambda e: (len(e["story_id"]), e["story_id"]))
    summary = {
        "events": len(events),
        "raw_source_rows": raw_rows,
        "duplicate_raw_rows_consolidated": raw_rows - len(events),
        "distinct_story_owner_associations": len(associations),
        "with_cn_name": sum(1 for e in events if e["name"]),
        "without_cn_name": sum(1 for e in events if not e["name"]),
        "owner_associations_by_type": dict(sorted(Counter(a[1] for a in associations).items())),
        "events_with_multiple_owners": sum(1 for e in events if len(e["owners"]) > 1),
        "support_card_specific_associations": sum(1 for a in associations if a[1] == "support_card_specific"),
        "distinct_support_cards_with_specific_events": len({a[4] for a in associations if a[1] == "support_card_specific" and a[4] != "0"}),
        "with_choice_data": 0,
    }
    return events, summary


def build_relations(skills: list[dict[str, Any]], support_cards: list[dict[str, Any]], trainees: list[dict[str, Any]]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Materialise both directions of skill relations for search and recommendations."""
    skill_ids = [s["id"] for s in skills]
    to_cards: dict[str, list[dict[str, Any]]] = {sid: [] for sid in skill_ids}
    for card in support_cards:
        for ref in card["granted_skills"]:
            sid = ref["skill_id"]
            to_cards.setdefault(sid, []).append({"card_id": card["id"], "sources": list(ref["sources"])})
    to_trainees: dict[str, dict[str, list[dict[str, Any]]]] = {sid: {"learnable_by": [], "featured_on": []} for sid in set(skill_ids) | set(to_cards)}
    for trainee in trainees:
        for entry in trainee["learnable_skills"]:
            sid = entry["skill_id"]
            to_trainees.setdefault(sid, {"learnable_by": [], "featured_on": []})["learnable_by"].append({"trainee_id": trainee["id"], "need_rank": entry["need_rank"]})
        for variant in trainee["rarity_variants"]:
            sid = variant["skill_set_skill_id"]
            if sid:
                to_trainees.setdefault(sid, {"learnable_by": [], "featured_on": []})["featured_on"].append({"trainee_id": trainee["id"], "variant_id": variant["id"], "rarity": variant["rarity"], "skill_level": variant["skill_set_skill_level"]})
    relations: dict[str, Any] = {"skill_to_cards": to_cards, "skill_to_trainees": to_trainees}
    summary = {
        "skills_in_table": len(skill_ids),
        "sc_skills_on_at_least_one_card": sum(1 for sid in skill_ids if to_cards[sid]),
        "all_skill_ids_referenced_by_cards": sum(1 for v in to_cards.values() if v),
        "sc_skills_featured_on_at_least_one_trainee": sum(1 for sid in skill_ids if to_trainees[sid]["featured_on"]),
        "sc_skills_learnable_by_at_least_one_trainee": sum(1 for sid in skill_ids if to_trainees[sid]["learnable_by"]),
        "all_skill_ids_learnable_by_at_least_one_trainee": sum(1 for v in to_trainees.values() if v["learnable_by"]),
        "all_skill_ids_featured_on_at_least_one_trainee": sum(1 for v in to_trainees.values() if v["featured_on"]),
        "distinct_card_skill_pairs": sum(len(v) for v in to_cards.values()),
        "known_card_skills_outside_sc_table": sorted({ref["skill_id"] for c in support_cards for ref in c["granted_skills"] if ref["skill_id"] not in set(skill_ids)}),
        "learnable_skill_ids_outside_sc_table": sorted({e["skill_id"] for t in trainees for e in t["learnable_skills"] if e["skill_id"] not in skill_ids}),
        "featured_skill_ids_outside_sc_table": sorted({v["skill_set_skill_id"] for t in trainees for v in t["rarity_variants"] if v["skill_set_skill_id"] and v["skill_set_skill_id"] not in skill_ids}),
        "trainee_learnable_refs_without_sc_definition": sum(1 for t in trainees for e in t["learnable_skills"] if e["skill_id"] not in set(skill_ids)),
        "trainee_featured_refs_without_sc_definition": sum(1 for t in trainees for v in t["rarity_variants"] if v["skill_set_skill_id"] and v["skill_set_skill_id"] not in set(skill_ids)),
    }
    return relations, summary


def _write_json(path: Path, value: Any) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def build_database(out_dir: Path = DATA_DIR, snapshot_dir: Path = FRESH_DIR) -> dict[str, Any]:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    skills, skill_summary = build_skills()
    trainees, characters, trainee_summary = build_trainees(skills)
    supports, support_summary = build_support_cards()
    events, event_summary = build_events()
    facts, fact_summary = build_event_facts(skills)
    relations, relation_summary = build_relations(skills, supports, trainees)
    outputs = {
        "skills.json": skills,
        "trainees.json": trainees,
        "characters.json": characters,
        "support_cards.json": supports,
        "events.json": events,
        "event_facts.json": facts,
        "relations.json": relations,
    }
    for name, value in outputs.items():
        _write_json(out_dir / name, value)

    raw_files = {}
    for key, filename in DATA_MODULES.items():
        p = snapshot_dir / filename
        raw_files[key] = {"filename": filename, "bytes": p.stat().st_size, "sha256": file_sha256(p)}
    try:
        fetched = fetch_metadata(str(snapshot_dir))
    except FileNotFoundError:
        fetched = {"pages": {}}
    manifest: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "generator_version": __version__,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "locale": "zh-Hans-CN",
        "primary_server": "SC",
        "snapshot_directory": str(snapshot_dir.relative_to(ROOT)).replace("\\", "/"),
        "sources": raw_files,
        "counts": {
            "skills": skill_summary,
            "trainees": trainee_summary,
            "support_cards": support_summary,
            "events": event_summary,
            "event_facts_smw": fact_summary,
            "relations": relation_summary,
        },
        "data_status": {
            "skills": "SC-localised skill definitions and EC PT table joined by ID; missing costs stay null.",
            "support_training_effects": "Computed from CN raw curves using BWIKI helper interpolation; code labels from raw helper module. Special unique-effect codes >=100 preserved raw but not decoded.",
            "support_granted_skills": "Mapped from BWIKI SMW support-card page properties 事件技能id (event skills) and 所持技能id (training skills), verified against visible skill chips on six rendered SC pages and against rarity/type for all 362 CN cards. One referenced event skill ID (202992) is not in the SC skill definition table and is preserved as unresolved. Nine cards list no skills in the source.",
            "trainee_skill_sets": "skill_set gives the single featured/unique reference per rarity row; learnable_skills comes from available_skill_set. Meaning of each field should be documented in UI.",
            "events": "Raw module index: story IDs, owner relations, CN names. Public SMW facts (separate event_facts.json) add option effect fragments for a subset of events.",
            "release_status": "Rows present in raw modules are not proof of live-server release. has_cn_costume_name / CN names are catalogue hints only.",
            "scenario_skills": "Missing.",
        },
        "fetched_pages": fetched.get("pages", {}),
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (out_dir / "audit_summary.json").write_text(json.dumps(manifest["counts"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest
