"""Integration checks for generated canonical data (run `python -m umaplanner build` first)."""

import json
from pathlib import Path
import unittest

from umaplanner.canonical import DATA_DIR


def load(name: str):
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


class CanonicalDatabaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = load("manifest.json")
        cls.skills = load("skills.json")
        cls.by_skill = {s["id"]: s for s in cls.skills}
        cls.support = load("support_cards.json")
        cls.by_support = {s["id"]: s for s in cls.support}
        cls.trainees = load("trainees.json")
        cls.characters = load("characters.json")
        cls.events = load("events.json")
        cls.facts = load("event_facts.json")
        cls.relations = load("relations.json")

    def test_manifest_counts(self):
        c = self.manifest["counts"]
        self.assertEqual(self.manifest["schema_version"], "0.7.0")
        self.assertEqual(c["skills"], {"rows": 1289, "named": 1289, "with_pt_cost": 730, "without_pt_cost": 559})
        self.assertEqual(c["support_cards"]["cards"], 362)
        self.assertEqual(c["support_cards"]["rarity_counts"], {"R": 104, "SR": 73, "SSR": 185})
        self.assertEqual(c["support_cards"]["training_type_counts"], {"non-training": 18, "力量": 68, "毅力": 71, "耐力": 65, "智力": 63, "速度": 77})
        self.assertEqual(c["support_cards"]["unknown_regular_effect_types"], [])
        self.assertEqual(c["trainees"]["characters"], 136)
        self.assertEqual(c["trainees"]["characters_named_cn"], 107)
        self.assertEqual(c["trainees"]["trainees_raw"], 278)
        self.assertEqual(c["trainees"]["trainees_with_cn_costume_name"], 161)
        self.assertEqual(c["trainees"]["rarity_variants"], 859)
        self.assertEqual(c["events"]["events"], 16916)
        self.assertEqual(c["events"]["raw_source_rows"], 20857)

    def test_skill_example_and_missing_cost_is_null(self):
        s = self.by_skill["200011"]
        self.assertEqual(s["name"], "顺时针◎")
        self.assertEqual(s["pt"], 110)
        self.assertEqual(s["rarity"], 1)
        self.assertEqual(s["category"], 0)
        self.assertEqual(len(s["effects"]), 1)
        e = s["effects"][0]
        self.assertEqual(e["condition"], "rotation==1")
        self.assertEqual(e["duration"], -1)
        self.assertEqual(e["abilities"][0], {"type": 1, "value": 600000, "value_usage": 1, "target_type": 1, "target_value": 0})
        # Unique skills and missing non-unique costs are not fabricated as zero.
        self.assertIsNone(self.by_skill["100011"]["pt"])
        missing_non_unique = [s for s in self.skills if s["pt"] is None and s["rarity"] in (1, 2) and s["category"] != 5]
        self.assertTrue(missing_non_unique)
        self.assertTrue(all(s["pt"] is None for s in missing_non_unique))
        zero_costs = [s for s in self.skills if s["pt"] == 0]
        # Nine zero-cost rows exist in the global raw cost table, three fall in sk_cn.
        self.assertEqual(len(zero_costs), 3)
        self.assertTrue(all(s["pt_solvable_type"] == 1 for s in zero_costs))

    def test_unique_evolution_pointer_is_not_chara_id(self):
        self.assertIsNone(self.by_skill["100011"]["unique_skill_id"])
        evolved = self.by_skill["900011"]
        self.assertEqual(evolved["unique_skill_id"], "100011")
        self.assertEqual(evolved["category"], 5)

    def test_skill_properties_are_derived_from_activation_codes(self):
        def props(sid):
            return self.by_skill[sid]["properties"]
        self.assertEqual(props("200581")["running_styles"], ["跟前"])
        self.assertEqual(props("200581")["phases"], ["最终弯道"])
        self.assertEqual(props("200962")["distances"], ["短距离"])
        self.assertEqual(props("201032")["distances"], ["英里"])
        self.assertEqual(props("201102")["distances"], ["中距离"])
        self.assertEqual(props("201172")["distances"], ["长距离"])
        self.assertEqual(props("201242")["running_styles"], ["领跑"])
        self.assertEqual(props("201312")["running_styles"], ["跟前"])
        self.assertEqual(props("201382")["running_styles"], ["居中"])
        self.assertEqual(props("201452")["running_styles"], ["后追"])
        self.assertEqual(props("107701111")["grounds"], ["草地"])
        self.assertEqual(props("200022"), {"running_styles": [], "distances": [], "grounds": [], "phases": []})
        # Counts of explicitly tagged skills at schema 0.4.0.
        counts = {}
        for field in ("running_styles", "distances", "grounds", "phases"):
            for value in {v for s in self.skills for v in s["properties"][field]}:
                counts[value] = sum(1 for s in self.skills if value in s["properties"][field])
        self.assertEqual(counts["领跑"], 54)
        self.assertEqual(counts["跟前"], 98)
        self.assertEqual(counts["居中"], 93)
        self.assertEqual(counts["后追"], 62)
        self.assertEqual(counts["短距离"], 57)
        self.assertEqual(counts["英里"], 80)
        self.assertEqual(counts["中距离"], 149)
        self.assertEqual(counts["长距离"], 114)
        self.assertEqual(counts["草地"], 6)
        self.assertEqual(counts["泥地"], 57)
        self.assertEqual(counts["最终直线"], 84)

    def test_human_readable_skill_table_fields(self):
        center = self.by_skill["201382"]
        d = center["display"]
        self.assertEqual(d["rarity_label"], "普通")
        self.assertEqual(d["condition_limit"], "居中")
        self.assertEqual(d["icon_color"], "黄色")
        self.assertEqual(d["trigger_condition"], "居中，直线")
        self.assertEqual(d["effect_type_text"], "速度")
        self.assertEqual(d["effect_value_text"], "0.15")
        self.assertEqual(d["duration_text"], "3")
        self.assertEqual(d["cooldown_text"], "500")
        self.assertEqual(d["total_pt_text"], "130")
        self.assertEqual(d["unlocks"], [{"id": "201381", "name": "居中直线◎"}])
        self.assertEqual(center["pt"], 130)
        # Unlock chain: ○ -> ◎ -> gold; SC names are joined by raw skill-page Japanese name.
        strong = self.by_skill["201381"]["display"]
        self.assertEqual(strong["prerequisites"], [{"id": "201382", "name": "居中直线○"}])
        self.assertEqual(strong["unlocks"], [{"id": "201383", "name": "锐脚一闪"}])
        self.assertEqual(strong["total_pt_text"], "270")
        gold = self.by_skill["201383"]["display"]
        self.assertEqual(gold["prerequisites"], [{"id": "201381", "name": "居中直线◎"}])
        self.assertEqual(gold["rarity_label"], "传说")
        # Curved-ace example from UI review: no technical ids needed for the table.
        curve = self.by_skill["200332"]["display"]
        self.assertEqual((curve["rarity_label"], curve["condition_limit"], curve["trigger_condition"]), ("普通", "通用", "弯道"))
        self.assertEqual(curve["effect_value_text"], "0.15")
        self.assertEqual(curve["cooldown_text"], "30")
        # Evaluation rows are deliberately not part of canonical data.
        self.assertNotIn("评价分", d)
        self.assertNotIn("PT评价比", d)

    def test_support_card_30002_effects(self):
        card = self.by_support["30002"]
        self.assertEqual(card["name"], "[在耀眼景色的前方]无声铃鹿")
        self.assertEqual(card["rarity_label"], "SSR")
        self.assertEqual(card["training_type_label"], "速度")
        self.assertEqual(card["granted_skills_status"], "mapped_from_support_card_properties")
        self.assertEqual([(s["skill_id"], s["name"], s["in_sc_skill_table"]) for s in card["event_skills"]], [("200022", "逆时针○", True), ("200551", "逃亡者", True)])
        self.assertEqual(len(card["training_skills"]), 9)
        self.assertEqual([s["name"] for s in card["training_skills"][:4]], ["领跑诀窍○", "专注力", "抢先", "疾步"])
        self.assertEqual(len(card["granted_skills"]), 11)
        totals = {row["grade"]: {e["type"]: e["value"] for e in row["effects"]} for row in card["training_effects"]["totals_by_break"]}
        # Regular curve + unique effect added once card reaches its unique unlock level.
        self.assertEqual([totals[g][1] for g in range(5)], [25, 27, 30, 32, 35])   # 友情加成 regular
        self.assertEqual([totals[g][2] for g in range(5)], [45, 48, 51, 55, 55])   # 干劲 regular 30/33/36/40/40 + unique 15
        self.assertEqual([totals[g][19] for g in range(5)], [50, 53, 57, 61, 65])  # 得意率
        self.assertEqual([totals[g][18] for g in range(5)], [20, 20, 20, 20, 20])  # unique 启发发生率
        self.assertEqual(card["training_effects"]["unique_effect"]["unlock_level"], 30)

    def test_r_card_without_unique_and_special_unique_preserved_raw(self):
        r = self.by_support["10001"]
        self.assertEqual(r["rarity_label"], "R")
        self.assertIsNone(r["unique_effect_id"])
        totals = {row["grade"]: {e["type"]: e["value"] for e in row["effects"]} for row in r["training_effects"]["totals_by_break"]}
        self.assertEqual([totals[g].get(1, 0) for g in range(5)], [10, 11, 13, 15, 15])
        special = self.by_support["30037"]
        u = special["training_effects"]["unique_effect"]
        self.assertEqual(u["standard"], [])
        self.assertEqual(u["special_raw"][0]["type"], 101)
        self.assertEqual(u["special_raw"][0]["value"], 80)
        self.assertEqual(len(u["special_raw"][0]["raw"]), 13)

    def test_event_facts_and_complete_support_skill_properties(self):
        c = self.manifest["counts"]
        facts = c["event_facts_smw"]
        self.assertEqual(len(self.facts), 1527)
        self.assertEqual(facts["raw_smw_records"], 1532)
        self.assertEqual(facts["unidentified_raw_records"], 5)
        self.assertEqual(facts["facts_with_related_skills"], 241)
        self.assertEqual(facts["related_skill_references"], 304)
        self.assertEqual(facts["related_skill_references_resolved_to_id"], 294)
        self.assertEqual(facts["resolved_ids_in_sc_skills"], 145)
        self.assertEqual(len(facts["unresolved_names"]), 5)
        sc = c["support_cards"]
        self.assertEqual(sc["cards_with_smw_skill_properties"], 362)
        self.assertEqual(sc["cards_with_event_skills"], 346)
        self.assertEqual(sc["cards_with_training_skills"], 334)
        self.assertEqual(sc["cards_with_any_skills"], 353)
        self.assertEqual(sc["cards_with_no_listed_skills"], ["10070", "10079", "10080", "10083", "10084", "10094", "10104", "30189", "30190"])
        self.assertEqual(sc["event_skill_references"], 930)
        self.assertEqual(sc["event_skill_distinct_ids"], 299)
        self.assertEqual(sc["training_skill_references"], 2255)
        self.assertEqual(sc["training_skill_distinct_ids"], 226)
        self.assertEqual(sc["distinct_skills_known_on_cards"], 352)
        self.assertEqual(sc["unresolved_skill_ids"], ["202992"])
        self.assertEqual(sc["references_without_sc_definition"], 6)
        self.assertEqual(sc["smw_cards_available_including_jp"], 572)
        f = next(x for x in self.facts if x["event_id"] == "830029001")
        self.assertEqual(f["related_skills"][0]["skill_id"], "201702")
        self.assertEqual(f["related_skills"][0]["name_cn"], "不遗余力")
        self.assertEqual(f["options"][0]["effects"][-1], "「倾其所有」的技能等级hint+2")
        # The card-property source fills the card that had no event-page fact.
        card = self.by_support["30146"]
        self.assertEqual(card["granted_skills_status"], "mapped_from_support_card_properties")
        self.assertEqual([s["name"] for s in card["event_skills"]], ["中山赛场○", "777", "气势如虹"])
        self.assertEqual(len(card["training_skills"]), 12)
        self.assertIn("不遗余力", [s["name"] for s in card["training_skills"]])
        # One event skill ID has a Japanese wiki name but no row in the SC skill table.
        tree = self.by_support["10008"]
        self.assertEqual(tree["event_skills"][0]["skill_id"], "202992")
        self.assertEqual(tree["event_skills"][0]["name"], "直线赛道○")
        self.assertFalse(tree["event_skills"][0]["in_sc_skill_table"])
        # Unresolved references still carry enough presentation metadata for the
        # icon/rarity chip style used in the compact card table.
        self.assertEqual(tree["event_skills"][0]["rarity_class"], "white")
        self.assertEqual(tree["event_skills"][0]["icon_id"], "10011")
        self.assertEqual(tree["skill_evidence"]["unresolved_skill_ids"], ["202992"])
        # The source explicitly renders no event/training skills for this BD-bonus card.
        none_card = self.by_support["30189"]
        self.assertEqual(none_card["granted_skills"], [])
        self.assertEqual(none_card["granted_skills_status"], "none_listed_by_source")
        # Japanese card name is preserved as a locale layer.
        self.assertTrue(self.by_support["30002"]["name_jp"].startswith("【輝く景色の"))
        card30002 = self.by_support["30002"]
        self.assertEqual(card30002["event_skills"][0]["rarity_class"], "white")
        self.assertEqual(card30002["event_skills"][0]["icon_id"], "10011")
        gold_ref = next(s for s in self.by_support["30001"]["event_skills"] if s["skill_id"] == "200511")
        self.assertEqual((gold_ref["name"], gold_ref["rarity_class"], gold_ref["icon_id"]), ("全神贯注", "gold", "20012"))

    def test_trainee_join_example_and_null_names(self):
        t = {x["id"]: x for x in self.trainees}
        sp = t["100101"]
        self.assertEqual(sp["chara_name"], "特别周")
        self.assertEqual(sp["costume_name"], "[特别追梦者]")
        self.assertTrue(sp["has_cn_costume_name"])
        self.assertEqual(sp["growth"]["stamina"], 20)
        self.assertEqual(sp["growth"]["wiz"], 10)
        self.assertEqual(len(sp["rarity_variants"]), 3)
        self.assertEqual(sp["rarity_variants"][0]["id"], "10010103")
        self.assertEqual(sp["rarity_variants"][0]["rarity"], 3)
        self.assertEqual(sp["rarity_variants"][0]["skill_set_skill_id"], "100011")
        self.assertEqual(len(sp["learnable_skills"]), 9)
        fallback = {x["skill_id"]: x for x in sp["learnable_skills"]}
        self.assertEqual(fallback["204262"]["name"], "星辉")
        self.assertFalse(fallback["204262"]["in_sc_skill_table"])
        self.assertEqual(fallback["204262"]["rarity_class"], "white")
        self.assertEqual(fallback["204262"]["icon_id"], "2010011")
        self.assertEqual(fallback["204111"]["name"], "行云流水")
        self.assertEqual(fallback["204111"]["rarity_class"], "gold")
        self.assertTrue(fallback["200512"]["in_sc_skill_table"])
        self.assertEqual(fallback["200512"]["rarity_class"], "white")
        self.assertEqual(sp["evolution_skills"], [
            {"skill_id": "100101111", "rank": 3, "name": "饥肠辘辘大将", "icon_id": "20026", "rarity_class": "evolved"},
            {"skill_id": "100101211", "rank": 5, "name": "实现梦想的最后冲刺", "icon_id": "20016", "rarity_class": "evolved"},
        ])
        # Classes used by rarity skins: white, gold, pink evolved, rainbow unique/inherited.
        self.assertEqual(self.by_skill["200581"]["rarity_class"], "gold")
        self.assertEqual(self.by_skill["100011"]["rarity_class"], "unique")
        self.assertEqual(self.by_skill["900011"]["rarity_class"], "inherited")
        self.assertEqual(self.by_skill["100101111"]["rarity_class"], "evolved")
        counts = self.manifest["counts"]["trainees"]
        self.assertEqual(counts["trainees_with_evolution_skills"], 159)
        self.assertEqual(counts["evolution_skill_references"], 338)
        all_icon_ids = {x["icon_id"] for t in self.trainees for x in t["learnable_skills"] + t["evolution_skills"] if x.get("icon_id")}
        self.assertTrue(all_icon_ids)
        # Raw definitions with icon_id 0/Unknown fall back to the human-readable wiki icon property.
        by_ref = {x["skill_id"]: x for t in self.trainees for x in t["learnable_skills"]}
        self.assertEqual(by_ref["204892"]["icon_id"], "20011")
        unnamed = [x for x in self.trainees if not x["has_cn_costume_name"]]
        self.assertEqual(len(unnamed), 117)
        self.assertTrue(all(x["costume_name"] is None for x in unnamed))
        # Intro is joined from the character-intro table, not the support-card intro table.
        c = {x["chara_id"]: x for x in self.characters}["1001"]
        self.assertTrue(c["intro"] and c["intro"].startswith("我叫特别周"))
        self.assertTrue(c["va"])

    def test_events_are_index_only_and_support_owned_rows_exist(self):
        self.assertTrue(all(e["choices"] is None and e["choices_status"] == "missing_source" for e in self.events))
        c = self.manifest["counts"]["events"]
        self.assertEqual(c["with_choice_data"], 0)
        self.assertGreater(c["support_card_specific_associations"], 0)
        self.assertGreater(c["with_cn_name"], 10000)

    def test_bidirectional_relations_are_materialised(self):
        r = self.manifest["counts"]["relations"]
        self.assertEqual(r["skills_in_table"], 1289)
        self.assertEqual(r["sc_skills_on_at_least_one_card"], 351)
        self.assertEqual(r["all_skill_ids_referenced_by_cards"], 352)
        self.assertEqual(r["distinct_card_skill_pairs"], 3125)
        self.assertEqual(r["known_card_skills_outside_sc_table"], ["202992"])
        self.assertEqual(len(self.relations["skill_to_cards"]["202992"]), 6)
        self.assertEqual(r["all_skill_ids_learnable_by_at_least_one_trainee"], 595)
        self.assertEqual(r["all_skill_ids_featured_on_at_least_one_trainee"], 298)
        self.assertEqual(len(r["learnable_skill_ids_outside_sc_table"]), 213)
        self.assertEqual(len(r["featured_skill_ids_outside_sc_table"]), 119)
        self.assertEqual(r["trainee_learnable_refs_without_sc_definition"], 378)
        self.assertEqual(r["trainee_featured_refs_without_sc_definition"], 353)
        # 不遗余力 is both an event skill and a training skill on 30043.
        self.assertEqual(self.relations["skill_to_cards"]["201702"][3], {"card_id": "30043", "sources": ["event", "training"]})
        self.assertEqual(self.relations["skill_to_trainees"]["201702"]["featured_on"], [])
        self.assertTrue(self.relations["skill_to_trainees"]["201702"]["learnable_by"])


if __name__ == "__main__":
    unittest.main()
