"""Regression checks against the imported raw snapshots (no network)."""

import unittest

from umaplanner.audit import compute_audit
from umaplanner.raw_loader import load_parsed


class RealRawModuleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.audit = compute_audit()
        cls.parsed = load_parsed()

    def test_strict_parser_accepts_all_valid_modules(self):
        failures = [(p.filename, p.key) for p in self.parsed if p.error]
        # The legacy modules_skill_set envelope is malformed; its duplicate
        # modules_uma snapshot is the valid source.
        self.assertEqual(failures, [("modules_skill_set.json", "sg")])

    def test_skill_counts_and_name_coverage(self):
        s = self.audit["skills"]
        self.assertEqual(s["counts"], {"sk_base": 1268, "sk_base2": 926, "sk_cn": 1289, "union": 2194})
        self.assertTrue(s["cn_subset_of_union"])
        self.assertEqual(s["cn_names"], 1289)
        self.assertTrue(s["names_keys_equal_cn_skill_ids"])
        self.assertEqual(s["base_without_cn_name"], 496)
        self.assertEqual(s["union_without_cn_name"], 905)
        self.assertEqual(s["common_ids_with_differences"], 53)

    def test_pt_cost_coverage_is_partial(self):
        p = self.audit["pt_cost"]
        self.assertEqual(p["rows"], 1179)
        self.assertEqual(p["cost_ids_outside_skill_union"], 0)
        self.assertEqual(p["coverage"]["cn"], {"with_cost": 730, "total": 1289, "missing": 559})
        self.assertEqual(p["zero_count"], 9)

    def test_character_card_skill_set_is_one_ref_per_rarity_row(self):
        c = self.audit["character_cards"]
        self.assertEqual(c["card_rarity_rows"], 841)
        self.assertEqual(c["skill_set_rows"], 841)
        self.assertEqual(c["skill_references"], 841)
        self.assertEqual(c["references_per_set"], {"1": 841})
        self.assertEqual(c["distinct_referenced_skills"], 292)
        self.assertEqual(c["rarity_skill_set_missing"], 0)
        self.assertEqual(c["rarity_card_missing_base"], 0)

    def test_support_card_skill_sets_are_not_in_the_sg_table(self):
        sc = self.audit["support_cards"]
        self.assertEqual(sc["rows"], 362)
        self.assertEqual(sc["names_matching"], 362)
        self.assertEqual(sc["raw_skill_set_ids_found_in_skill_set"], 0)
        self.assertEqual(sc["effect_rows"], 3120)
        self.assertEqual(sc["effect_distinct_card_ids"], 362)
        self.assertEqual(sc["unique_effect_rows"], 258)


if __name__ == "__main__":
    unittest.main()
