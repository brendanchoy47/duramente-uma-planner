"""Support-card effect decoding.

The code meanings and interpolation rules are transcribed from the public
BWIKI helper module ``模块:支援卡突破属性`` saved in the same raw snapshot
(``raw/bwiki/2026-12-23/module_支援卡突破属性.lua``).

Card training type labels were verified by matching all 362 SC support-card
tiles in the saved public list HTML against raw ``command_id`` values.
"""

from __future__ import annotations

from math import floor
from typing import Any, Mapping


EFFECT_TYPE_LABELS: dict[int, str] = {
    1: "友情加成", 2: "干劲效果提升", 3: "速度加成", 4: "耐力加成", 5: "力量加成",
    6: "毅力加成", 7: "智力加成", 8: "训练效果提升", 9: "初期速度提升",
    10: "初期耐力提升", 11: "初期力量提升", 12: "初期毅力提升", 13: "初期智力提升",
    14: "初期羁绊计量格提升", 15: "赛后加成", 16: "粉丝数加成", 17: "启发等级提升",
    18: "启发发生率提升", 19: "得意率提升", 20: "速度最大值提升", 21: "耐力最大值提升",
    22: "力量最大值提升", 23: "毅力最大值提升", 24: "智力最大值提升",
    25: "事件回复量提升", 26: "事件效果提升", 27: "失败率下降", 28: "体力消费下降",
    29: "迷你游戏效果提升", 30: "技能Pt加成", 31: "智力友情回复量提升",
}

# Observed from the public SC support-card list tiles: raw command_id -> icon alt.
TRAINING_TYPE_LABELS: dict[str, str] = {
    "101": "速度", "102": "力量", "103": "毅力", "105": "耐力", "106": "智力",
}
CARD_KIND_LABELS: dict[str, str] = {"1": "属性训练", "2": "友人", "3": "团队"}
RARITY_LABELS: dict[int, str] = {1: "R", 2: "SR", 3: "SSR"}

LEVELS: tuple[int, ...] = (1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50)
LIMIT_BREAK_GRADES: tuple[int, ...] = (0, 1, 2, 3, 4)


def card_level_for_break(rarity: int, grade: int) -> int:
    """Support-card level cap reached at a given limit-break grade (0..4)."""
    if rarity == 1:
        return 20 + 5 * grade
    if rarity == 2:
        return 25 + 5 * grade
    if rarity == 3:
        return 30 + 5 * grade
    raise ValueError(f"unexpected support rarity {rarity}")


def interpolate_effect(points: list[tuple[int, int]], level: int) -> int:
    """Integer value of a piecewise-linear effect curve at ``level``.

    ``-1`` entries in the raw row are absent points. The wiki helper returns 0
    below the first defined point and the last defined value above it.
    """
    if not points:
        return 0
    if level < points[0][0]:
        return 0
    if level >= points[-1][0]:
        return points[-1][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if level == x0:
            return y0
        if x0 <= level < x1:
            return floor(y0 + (y1 - y0) * (level - x0) / (x1 - x0))
    return points[-1][1]


def curve_points(row: Mapping[str, Any]) -> list[tuple[int, int]]:
    raw_points: list[tuple[int, int]] = []
    init = int(row["init"])
    if init != -1:
        raw_points.append((1, init))
    for lv in LEVELS[1:]:
        value = int(row[f"limit_lv{lv}"])
        if value != -1:
            raw_points.append((lv, value))
    return raw_points


def curve_values(row: Mapping[str, Any]) -> list[int]:
    points = curve_points(row)
    return [interpolate_effect(points, level) for level in range(1, 51)]


def card_training_effects(card: Mapping[str, Any], effect_rows: list[Mapping[str, Any]], unique_row: Mapping[str, Any] | None) -> dict[str, Any]:
    """Compute curves and totals at each limit-break grade for one card."""
    cid = str(card["id"])
    rarity = int(card["rarity"])
    curves: list[dict[str, Any]] = []
    regular_by_type: dict[int, list[int]] = {}
    for row in effect_rows:
        if str(row["id"]) != cid:
            continue
        code = int(row["type"])
        values = curve_values(row)
        regular_by_type[code] = [a + b for a, b in zip(regular_by_type.get(code, [0] * 50), values)]
        curves.append({
            "type": code,
            "label": EFFECT_TYPE_LABELS.get(code),
            "points": {str(lv): val for lv, val in curve_points(row)},
            "values_by_level": values,
            "at_break": [interpolate_effect(curve_points(row), card_level_for_break(rarity, g)) for g in LIMIT_BREAK_GRADES],
        })
    curves.sort(key=lambda x: x["type"])

    unique_standard: list[dict[str, Any]] = []
    special_raw: list[dict[str, Any]] = []
    unique_info: dict[str, Any] | None = None
    if unique_row is not None:
        unlock_level = int(unique_row["lv"])
        unique_info = {"unlock_level": unlock_level, "standard": [], "special_raw": []}
        for slot in ("0", "1"):
            code_raw = str(unique_row[f"type_{slot}"])
            if code_raw in ("0", ""):
                continue
            code = int(code_raw)
            entry = {"type": code, "value": int(unique_row[f"value_{slot}"])}
            if code in EFFECT_TYPE_LABELS:
                entry["label"] = EFFECT_TYPE_LABELS[code]
                unique_standard.append(entry)
                unique_info["standard"].append(entry)
            else:
                # Codes >= 100 (and any other unknown code) are special unique
                # mechanics that the wiki helper itself does not decode.
                raw = {k: v for k, v in unique_row.items.items() if k not in ("id", "lv")}
                special_raw.append({"type": code, "value": entry["value"], "raw": {k: str(v) for k, v in raw.items()}})
                unique_info["special_raw"].append({"type": code, "value": entry["value"], "raw": {k: str(v) for k, v in raw.items()}})

    totals_by_break: list[dict[str, Any]] = []
    for grade in LIMIT_BREAK_GRADES:
        lv = card_level_for_break(rarity, grade)
        totals: dict[int, int] = {}
        for code, values in regular_by_type.items():
            val = values[lv - 1]
            if val:
                totals[code] = val
        if unique_row is not None and lv >= int(unique_row["lv"]):
            for entry in unique_standard:
                totals[entry["type"]] = totals.get(entry["type"], 0) + entry["value"]
        totals_by_break.append({
            "grade": grade, "card_level": lv,
            "effects": [{"type": code, "label": EFFECT_TYPE_LABELS.get(code), "value": val} for code, val in sorted(totals.items())],
        })

    return {
        "regular_curves": curves,
        "unique_effect": unique_info,
        "totals_by_break": totals_by_break,
    }

