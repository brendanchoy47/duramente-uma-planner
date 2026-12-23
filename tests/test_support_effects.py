import unittest

from umaplanner.support_effects import (
    card_level_for_break, interpolate_effect, EFFECT_TYPE_LABELS, TRAINING_TYPE_LABELS,
)


class EffectCurveTests(unittest.TestCase):
    def test_level_caps_by_rarity(self):
        self.assertEqual([card_level_for_break(1, g) for g in range(5)], [20, 25, 30, 35, 40])
        self.assertEqual([card_level_for_break(2, g) for g in range(5)], [25, 30, 35, 40, 45])
        self.assertEqual([card_level_for_break(3, g) for g in range(5)], [30, 35, 40, 45, 50])

    def test_interpolation_floors_fractional_values(self):
        # First regular effect row of SSR support card 30002:
        # points (1,10), (30,25), (50,35)
        pts = [(1, 10), (30, 25), (50, 35)]
        self.assertEqual(interpolate_effect(pts, 1), 10)
        self.assertEqual(interpolate_effect(pts, 30), 25)
        self.assertEqual(interpolate_effect(pts, 35), 27)  # 27.5 floored
        self.assertEqual(interpolate_effect(pts, 40), 30)
        self.assertEqual(interpolate_effect(pts, 45), 32)  # 32.5 floored
        self.assertEqual(interpolate_effect(pts, 50), 35)

    def test_below_first_and_above_last(self):
        pts = [(10, 12), (25, 30)]
        self.assertEqual(interpolate_effect(pts, 1), 0)
        self.assertEqual(interpolate_effect(pts, 9), 0)
        self.assertEqual(interpolate_effect(pts, 25), 30)
        self.assertEqual(interpolate_effect(pts, 50), 30)
        self.assertEqual(interpolate_effect([], 20), 0)

    def test_known_code_labels(self):
        self.assertEqual(EFFECT_TYPE_LABELS[1], "友情加成")
        self.assertEqual(EFFECT_TYPE_LABELS[30], "技能Pt加成")
        self.assertEqual(EFFECT_TYPE_LABELS[31], "智力友情回复量提升")
        self.assertEqual(TRAINING_TYPE_LABELS["101"], "速度")
        self.assertEqual(TRAINING_TYPE_LABELS["105"], "耐力")


if __name__ == "__main__":
    unittest.main()
