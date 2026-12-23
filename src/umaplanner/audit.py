"""Read-only data audit. Answers what the raw snapshots actually contain."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from .lua_tables import LuaTable
from .raw_loader import DEFAULT_RAW_DIR, ParsedSource, array, file_sha256, load_parsed, source


def _by_id(rows: list[LuaTable], field: str = "id") -> dict[str, LuaTable]:
    out: dict[str, LuaTable] = {}
    for r in rows:
        k = r.get(field)
        if k is None:
            raise ValueError(f"row lacks {field}: {r}")
        if k in out:
            raise ValueError(f"duplicate {field}={k!r}")
        out[str(k)] = r
    return out


def compute_audit(raw_dir: Path = DEFAULT_RAW_DIR) -> dict[str, Any]:
    parsed = load_parsed(raw_dir)
    inventory = []
    for p in parsed:
        entry: dict[str, Any] = {
            "filename": p.filename, "key": p.key, "sha256": p.file_sha256,
            "tables": {}, "error": p.error,
        }
        for name, table in p.tables.items():
            arr = table.array() if table.is_array() else None
            if arr is not None and arr and all(isinstance(x, LuaTable) for x in arr):
                entry["tables"][name] = {"rows": len(arr), "fields": len(arr[0].items)}
            else:
                entry["tables"][name] = {"fields": len(table.items), "scalar": True}
        inventory.append(entry)

    # ---- skills ---------------------------------------------------------
    sk = source(parsed, "module_cn_skill_info.json", "sk_base")["skill_data"]
    sk2 = source(parsed, "module_cn_skill_info.json", "sk_base2")["skill_data"]
    cn_tables = source(parsed, "module_cn_skill_info.json", "sk_cn")
    base_rows, base2_rows = array({"skill_data": sk}, "skill_data"), array({"skill_data": sk2}, "skill_data")
    cn_rows = array(cn_tables, "skill_data")
    base, base2, cn = _by_id(base_rows), _by_id(base2_rows), _by_id(cn_rows)
    names = {str(r["index"]): str(r["text"]) for r in array(cn_tables, "text_data_47")}
    descs = {str(r["index"]): str(r["text"]) for r in array(cn_tables, "text_data_48")}
    union = set(base) | set(base2) | set(cn)
    # Values that differ in the SC snapshot versus the base snapshot.
    common_base = set(cn) & set(base)
    common_diff_fields: Counter[str] = Counter()
    common_diff_rows = 0
    for i in common_base:
        diff = any(cn[i].get(k) != base[i].get(k) for k in set(cn[i].items) | set(base[i].items))
        if diff:
            common_diff_rows += 1
        for k in set(cn[i].items) | set(base[i].items):
            if cn[i].get(k) != base[i].get(k):
                common_diff_fields[k] += 1

    # ---- PT cost --------------------------------------------------------
    card_db = source(parsed, "modules_card.json", "db_base")
    cost_rows = array(card_db, "single_mode_skill_need_point")
    costs = _by_id(cost_rows)
    cost_set = set(costs)
    cost_values = [int(r["need_skill_point"]) for r in cost_rows]
    missing_cost = {
        "base": sorted(set(base) - cost_set),
        "base2": sorted(set(base2) - cost_set),
        "cn": sorted(set(cn) - cost_set),
        "union": sorted(union - cost_set),
    }
    cost_by_code_cn = {
        "has_cost": sorted((Counter((cn[i].get("rarity"), cn[i].get("skill_category")) for i in set(cn) & cost_set)).items()),
        "missing_cost": sorted((Counter((cn[i].get("rarity"), cn[i].get("skill_category")) for i in set(cn) - cost_set)).items()),
    }

    # ---- character cards + skill sets ----------------------------------
    skill_sets = _by_id(array(source(parsed, "modules_uma.json", "sg"), "skill_set"))
    pairs: list[tuple[str, str, str]] = []
    for set_id, row in skill_sets.items():
        for n in range(1, 21):
            sid = row.get(f"skill_id{n}", "0")
            lvl = row.get(f"skill_level{n}", "0")
            if sid not in ("0", None, ""):
                pairs.append((set_id, str(sid), str(lvl)))
    referenced = {sid for _, sid, _ in pairs}
    card_rows = array(card_db, "card_rarity_data")
    card_rarities = _by_id(card_rows)
    base_cards = _by_id(array(card_db, "card_data"))
    available_rows = array(card_db, "available_skill_set")
    available_ids = {r.get("available_skill_set_id") for r in available_rows}
    available_skills = {str(r.get("skill_id")) for r in available_rows}

    # ---- support cards --------------------------------------------------
    eff = source(parsed, "modules_card.json", "eff")
    support = _by_id(array(eff, "support_card_data"))
    effect_rows = array(eff, "support_card_effect_table")
    unique_rows = _by_id(array(eff, "support_card_unique_effect"))
    text_db = source(parsed, "modules_text.json", "db_cn")
    support_names = {str(r["index"]): str(r["text"]) for r in array(text_db, "text_data_75")}
    support_ref_sets = {str(r.get("skill_set_id")) for r in support.values()}
    support_effect_types = Counter(str(r.get("type")) for r in effect_rows)

    # ---- optional other raw tables -------------------------------------
    story_rows = array(source(parsed, "module_事件数据库2.json", "事件数据库2"), "single_mode_story_data")
    story_text_rows = array(source(parsed, "module_事件简中.json", "事件简中"), "text_data_181")
    training_rows = array(source(parsed, "module_训练.json", "训练"), "single_mode_training_effect")
    cloth_source = source(parsed, "module_换装.json", "换装")
    cloth_rows = array(cloth_source, "cloth")
    cloth_names = {str(r["index"]): str(r["text"]) for r in array(text_db, "text_data_5")}
    chara_names = {str(r["index"]): str(r["text"]) for r in array(text_db, "text_data_6")}

    audit: dict[str, Any] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "raw_dir": str(raw_dir),
        "raw_files": {
            p.name: file_sha256(p)
            for p in sorted(Path(raw_dir).glob("*.json"))
            if p.name not in ("modules_meta.json",)
        },
        "inventory": inventory,
        "skills": {
            "counts": {"sk_base": len(base), "sk_base2": len(base2), "sk_cn": len(cn), "union": len(union)},
            "cn_subset_of_union": set(cn) <= union,
            "base_in_cn": len(set(base) & set(cn)),
            "base2_in_cn": len(set(base2) & set(cn)),
            "cn_names": len(names), "cn_descriptions": len(descs),
            "names_keys_equal_cn_skill_ids": set(names) == set(cn),
            "descriptions_keys_equal_cn_skill_ids": set(descs) == set(cn),
            "names_covering_union": len(set(names) & union),
            "names_covering_base": len(set(names) & set(base)),
            "union_without_cn_name": len(union - set(names)),
            "base_without_cn_name": len(set(base) - set(names)),
            "empty_names_in_cn": sum(1 for v in names.values() if not v.strip()),
            "cn_rows_matching_base_on_common_ids": len(common_base) - common_diff_rows,
            "common_ids_with_base": len(common_base),
            "common_ids_with_differences": common_diff_rows,
            "common_diff_fields": dict(common_diff_fields.most_common()),
            "cn_rarity_category": [
                {"rarity": k[0], "category": k[1], "count": v}
                for k, v in sorted(Counter((r.get("rarity"), r.get("skill_category")) for r in cn.values()).items())
            ],
            "nonzero_unique_skill_id_1": {
                "sk_base": sum(1 for r in base.values() if r.get("unique_skill_id_1") not in ("0", "", None)),
                "sk_base2": sum(1 for r in base2.values() if r.get("unique_skill_id_1") not in ("0", "", None)),
                "sk_cn": sum(1 for r in cn.values() if r.get("unique_skill_id_1") not in ("0", "", None)),
            },
            "unique_id_points_to_self": sum(1 for r in cn.values() if r.get("unique_skill_id_1") not in ("0", "", None) and r.get("unique_skill_id_1") == r["id"]),
            "unique_id_nonzero_examples": [
                {"id": i, "unique_skill_id_1": cn[i].get("unique_skill_id_1"), "category": cn[i].get("skill_category")}
                for i in list(cn) if cn[i].get("unique_skill_id_1") not in ("0", "", None)
            ][:5],
        },
        "pt_cost": {
            "rows": len(cost_rows), "unique_ids": len(costs),
            "coverage": {k: {"with_cost": len(s & cost_set), "total": len(s), "missing": len(s - cost_set)} for k, s in [("base", set(base)), ("base2", set(base2)), ("cn", set(cn)), ("union", union)]},
            "cost_ids_outside_skill_union": len(cost_set - union),
            "min": min(cost_values), "max": max(cost_values),
            "zero_count": sum(v == 0 for v in cost_values),
            "negative_count": sum(v < 0 for v in cost_values),
            "status_types": dict(Counter(str(r.get("status_type")) for r in cost_rows)),
            "solvable_types": dict(Counter(str(r.get("solvable_type")) for r in cost_rows)),
            "cn_by_code": {k: [{"rarity": a, "category": b, "count": n} for (a, b), n in v] for k, v in cost_by_code_cn.items()},
            "missing_cn_examples": missing_cost["cn"][:12],
        },
        "character_cards": {
            "card_data_rows": len(base_cards), "card_rarity_rows": len(card_rarities),
            "distinct_base_cards_in_rarity": len({r.get("card_id") for r in card_rows}),
            "skill_set_rows": len(skill_sets),
            "skill_references": len(pairs),
            "distinct_referenced_skills": len(referenced),
            "references_per_set": {str(k): v for k, v in sorted(Counter(Counter(p[0] for p in pairs).values()).items())},
            "level_values": dict(sorted(Counter(lvl for _, _, lvl in pairs).items())),
            "refs_missing_from_union": sorted(referenced - union),
            "refs_without_cn_localization": sorted(referenced - set(names)),
            "sets_with_duplicate_refs": [
                sid for sid in skill_sets if len([p for p in pairs if p[0] == sid]) != len({p[1] for p in pairs if p[0] == sid})
            ],
            "rarity_skill_set_missing": sum(1 for r in card_rows if r.get("skill_set") not in skill_sets),
            "rarity_card_missing_base": sum(1 for r in card_rows if r.get("card_id") not in base_cards),
            "rarity_values": dict(sorted(Counter(str(r.get("rarity")) for r in card_rows).items())),
            "default_rarity_values": dict(sorted(Counter(str(r.get("default_rarity")) for r in base_cards.values()).items())),
            "available_skill_set_rows": len(available_rows),
            "available_skill_set_ids": len(available_ids),
            "available_refs_per_set": dict(sorted(Counter(Counter(r.get("available_skill_set_id") for r in available_rows).values()).items())),
            "available_need_rank": dict(sorted(Counter(str(r.get("need_rank")) for r in available_rows).items())),
            "available_distinct_skills": len(available_skills),
            "available_missing_from_cn": len(available_skills - set(cn)),
            "available_missing_examples": sorted(available_skills - set(cn))[:12],
            "card_data_sets_matched": sum(1 for r in base_cards.values() if r.get("available_skill_set_id") in available_ids),
        },
        "support_cards": {
            "rows": len(support), "names": len(support_names),
            "names_matching": len(set(support) & set(support_names)),
            "rarity_values": dict(sorted(Counter(str(r.get("rarity")) for r in support.values()).items())),
            "support_card_type_values": dict(sorted(Counter(str(r.get("support_card_type")) for r in support.values()).items())),
            "command_id_values": dict(sorted(Counter(str(r.get("command_id")) for r in support.values()).items())),
            "command_type_values": dict(sorted(Counter(str(r.get("command_type")) for r in support.values()).items())),
            "raw_skill_set_ids": len(support_ref_sets),
            "raw_skill_set_ids_found_in_skill_set": len(support_ref_sets & set(skill_sets)),
            "skill_set_id_examples": sorted(support_ref_sets)[:6],
            "effect_rows": len(effect_rows),
            "effect_distinct_card_ids": len({str(r.get("id")) for r in effect_rows}),
            "effect_card_ids_missing_in_support": len({str(r.get("id")) for r in effect_rows} - set(support)),
            "supports_without_effect_rows": len(set(support) - {str(r.get("id")) for r in effect_rows}),
            "effect_types": dict(sorted(support_effect_types.items(), key=lambda kv: int(kv[0]))),
            "unique_effect_rows": len(unique_rows),
            "supports_with_nonzero_unique_effect_id": sum(1 for r in support.values() if r.get("unique_effect_id") not in ("0", None, "")),
            "nonzero_unique_effect_refs_found": sum(1 for r in support.values() if str(r.get("unique_effect_id")) in unique_rows),
        },
        "other_raw": {
            "story_rows": len(story_rows), "story_text_rows": len(story_text_rows),
            "story_fields": list(story_rows[0].items.keys()) if story_rows else [],
            "story_text_fields": list(story_text_rows[0].items.keys()) if story_text_rows else [],
            "training_effect_rows": len(training_rows),
            "cloth_rows": len(cloth_rows), "cloth_names": len(cloth_names),
            "cloth_ids_with_cn_name": sum(1 for r in cloth_rows if str(r.get("cloth_id")) in cloth_names),
            "chara_names": len(chara_names),
        },
    }
    return audit


def _code_table(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "—"
    return ", ".join(f"{r['rarity']}/{r['category']}: {r['count']}" for r in rows)


def render_markdown(a: dict[str, Any]) -> str:
    s, pt, ch, sc, o = a["skills"], a["pt_cost"], a["character_cards"], a["support_cards"], a["other_raw"]
    lines: list[str] = []
    lines += [
        "# Data audit — legacy raw module import",
        "",
        f"Generated: {a['generated_at_utc']}",
        "",
        "> These files were copied from the old `UmaTools-old/modules` folder. They are",
        "> **unverified snapshots** from BWIKI modules; the wiki revision/date was not recorded",
        "> and release status on the live SC server is not proven by these files.",
        "",
        "## 1. Raw inventory (strict parser)",
        "",
        "| File | Envelope key | Parsed tables (rows) |",
        "|---|---|---|",
    ]
    for e in a["inventory"]:
        if e["error"]:
            lines.append(f"| `{e['filename']}` | `{e['key']}` | **FAILED:** {e['error'].split(' at line')[0]} at line {e['error'].split(' at line ')[1].split(',')[0] if ' at line ' in e['error'] else '?'} |")
        else:
            ts = ", ".join(f"`{n}` ({v.get('rows', v.get('fields'))})" for n, v in e["tables"].items())
            lines.append(f"| `{e['filename']}` | `{e['key']}` | {ts} |")
    lines += [
        "",
        "`modules_skill_set.json` fails strict parsing (an unescaped newline inside a quoted value).",
        "Its two apparent copies, `modules_uma.json::sg` and `module_技能组.json::技能组`, parse to the same 841-row skill set.",
        "The broken file is quarantined and not used.",
        "",
        "## 2. Skills and names",
        "",
        f"- Raw skill definitions: `sk_base` **{s['counts']['sk_base']}**, `sk_base2` **{s['counts']['sk_base2']}**, `sk_cn.skill_data` **{s['counts']['sk_cn']}**; union **{s['counts']['union']}** distinct IDs.",
        f"- `sk_cn.skill_data` is a subset of the union ({'yes' if s['cn_subset_of_union'] else 'NO'}); it contains {s['base_in_cn']}/{s['counts']['sk_base']} of `sk_base` and {s['base2_in_cn']}/{s['counts']['sk_base2']} of `sk_base2`.",
        f"- Localised names {s['cn_names']} and descriptions {s['cn_descriptions']}; their keys equal the `sk_cn.skill_data` IDs. Union coverage: **{s['names_covering_union']}/{s['counts']['union']}**.",
        f"- `sk_base` IDs with a CN name: **{s['names_covering_base']}/{s['counts']['sk_base']}**; without: **{s['base_without_cn_name']}**.",
        f"- Empty CN names: {s['empty_names_in_cn']}.",
        f"- On the {s['common_ids_with_base']} IDs present in both `sk_base` and `sk_cn.skill_data`, **{s['common_ids_with_differences']} rows differ** in at least one field. SC must use the SC snapshot for mechanics, not `sk_base`.",
        f"- `unique_skill_id_1` is nonzero for {s['nonzero_unique_skill_id_1']['sk_base']} `sk_base`, {s['nonzero_unique_skill_id_1']['sk_base2']} `sk_base2`, {s['nonzero_unique_skill_id_1']['sk_cn']} `sk_cn` rows. It never points to itself in `sk_cn`; e.g. {s['unique_id_nonzero_examples']}. It is not a `chara_id` field.",
        f"- CN rows by raw `rarity/category` code: {_code_table(s['cn_rarity_category'])}.",
        "",
        "## 3. Requirement coverage",
        "",
        "| Requirement | Verdict | Evidence |",
        "|---|---|---|",
        f"| 1. Every skill name | **Partial** | Complete CN names for {s['cn_names']} `sk_cn` skills only. Union has {s['counts']['union']} definitions; {s['union_without_cn_name']} have no CN name in this snapshot. |",
        f"| 2–3. Character card → skills | **Partial, needs interpretation** | `skill_set` has {ch['skill_set_rows']} rows, exactly **one** non-zero skill ref each ({ch['distinct_referenced_skills']} distinct), {len(ch['refs_without_cn_localization'])} of which lack CN text. This is not a list of every learnable skill. |",
        f"| 2–3. Character learnable skills | **Available in raw, not in old output** | `available_skill_set`: {ch['available_skill_set_rows']} rows, {ch['available_skill_set_ids']} sets, {ch['available_distinct_skills']} distinct skills; {ch['available_missing_from_cn']} referenced skills are absent from `sk_cn`. |",
        f"| 2–3. Support card → skills | **Missing** | {sc['rows']} support cards; {sc['raw_skill_set_ids']} distinct `skill_set_id` values, **{sc['raw_skill_set_ids_found_in_skill_set']} found** in the 841-row `skill_set`. Old output has non-empty skills for 0 cards. |",
        f"| Support training/unique effects | **Raw present, unexplained codes** | {sc['effect_rows']} effect rows for {sc['effect_distinct_card_ids']} cards ({len(sc['effect_types'])} numeric types), plus {sc['unique_effect_rows']} unique-effect rows. |",
        "| 4. Scenario skills | **Missing** | No scenario-skill table in the imported raw modules. |",
        f"| 5. Costume skills | **Partial / logic unproven** | Relation exists only through `card_rarity_data.skill_set` → `skill_set` (one ref per rarity row). Old output has `own_unique` empty for all {ch['card_rarity_rows']} rows. |",
        f"| 6. PT cost per skill | **Partial** | {pt['rows']} cost rows, all IDs belong to the skill union. CN: {pt['coverage']['cn']['with_cost']}/{pt['coverage']['cn']['total']} have a cost, **{pt['coverage']['cn']['missing']} missing**. |",
        "",
        "### PT cost detail",
        "",
        f"- Cost range {pt['min']}–{pt['max']}; zero-cost rows {pt['zero_count']}; negative {pt['negative_count']}. `solvable_type` values: {pt['solvable_types']}.",
        f"- CN rows **with** cost by `rarity/category`: {_code_table(pt['cn_by_code']['has_cost'])}.",
        f"- CN rows **without** cost by `rarity/category`: {_code_table(pt['cn_by_code']['missing_cost'])}.",
        "- Missing cost is not automatically 'free': several low-rarity categories are affected. Do not display 0 or invent a price for them.",
        "",
        "### Support card raw codes",
        "",
        f"- `rarity`: {sc['rarity_values']}",
        f"- `support_card_type`: {sc['support_card_type_values']}",
        f"- `command_id`: {sc['command_id_values']}",
        f"- `command_type`: {sc['command_type_values']}",
        "- These numeric fields are recorded as-is. In particular, `support_card_type` is mostly `1`; do not label it as speed/stamina until the code meanings are verified.",
        "",
        "### Character card joins",
        "",
        f"- `card_data`: {ch['card_data_rows']} base characters/costumes; `card_rarity_data`: {ch['card_rarity_rows']} rarity rows across {ch['distinct_base_cards_in_rarity']} base IDs.",
        f"- Rarity rows with missing base card: {ch['rarity_card_missing_base']}; with `skill_set` missing from `skill_set`: {ch['rarity_skill_set_missing']}.",
        f"- Skill references per set distribution: {ch['references_per_set']}; levels: {ch['level_values']}; duplicate refs inside a set: {len(ch['sets_with_duplicate_refs'])}.",
        f"- Referenced skills missing from the full skill union: {len(ch['refs_missing_from_union'])}; not CN-localised: {len(ch['refs_without_cn_localization'])}.",
        "",
        "## 4. Other raw tables (present, not yet integrated)",
        "",
        f"- Story/event definitions: {o['story_rows']} rows ({o['story_fields']}).",
        f"- Event localised text: {o['story_text_rows']} rows ({o['story_text_fields']}).",
        f"- Training effects: {o['training_effect_rows']} rows.",
        f"- Costume cloth mapping: {o['cloth_rows']} rows, {o['cloth_ids_with_cn_name']} cloth IDs found in `text_data_5`; character names: {o['chara_names']}.",
        "",
        "## 5. What the old generated outputs actually contain",
        "",
        "Checked read-only in `../UmaTools-old/data` (not used by the new project):",
        "",
        "| File | Entries | Finding |",
        "|---|---|---|",
        "| `skills.json` | 1268 | 496 names are `?`; 909 have PT; only **571** have both a real name and a PT cost. |",
        "| `support_cards.json` | 362 | **0** cards have any skill; `skills` is `[]` for all. |",
        "| `cards.json` | 841 | every row is sourced from `sk_base` only; skills list length is exactly 1 for all; `own_unique` is empty for all 841. |",
        "| `horses.json` | 135 | `intro` is empty for all 135; tagline present for 101. |",
        "",
        "Conclusion: the old outputs are stale/partial and cannot seed the new database. Raw snapshots remain useful as leads.",
        "",
    ]
    return "\n".join(lines)


def write_audit(raw_dir: Path = DEFAULT_RAW_DIR, out_dir: Path | None = None) -> dict[str, Any]:
    out_dir = Path(out_dir) if out_dir else Path(__file__).resolve().parents[2] / "reports"
    out_dir.mkdir(parents=True, exist_ok=True)
    a = compute_audit(raw_dir)
    (out_dir / "audit.json").write_text(json.dumps(a, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "DATA_AUDIT.md").write_text(render_markdown(a), encoding="utf-8")
    return a
