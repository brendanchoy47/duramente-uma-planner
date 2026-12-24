"""Checks that every referenced shared icon / support portrait exists as a valid PNG."""
import json
from pathlib import Path
import struct
import unittest

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "web" / "assets"


def png_size(data: bytes):
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError("not a PNG")
    return struct.unpack(">II", data[16:24])


class LocalAssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.skills = json.loads((ROOT / "data" / "skills.json").read_text(encoding="utf-8"))
        cls.trainees = json.loads((ROOT / "data" / "trainees.json").read_text(encoding="utf-8"))
        cls.cards = json.loads((ROOT / "data" / "support_cards.json").read_text(encoding="utf-8"))
        cls.manifest = json.loads((ASSETS / "manifest.json").read_text(encoding="utf-8"))

    def test_every_skill_icon_is_local_64px_and_shared(self):
        icon_ids = {s["icon_id"] for s in self.skills}
        icon_ids.update(x["icon_id"] for t in self.trainees for x in t["learnable_skills"] + t["evolution_skills"] if x.get("icon_id"))
        self.assertEqual(len(icon_ids), 94)
        files = {p.stem for p in (ASSETS / "skills").glob("*.png")}
        self.assertEqual(files, icon_ids)
        self.assertEqual(set(self.manifest["icons"]), icon_ids)
        for icon_id in icon_ids:
            self.assertEqual(png_size((ASSETS / "skills" / f"{icon_id}.png").read_bytes()), (64, 64))
        # 246 skills share one icon ID; tiles reference icons by shared ID, not per-skill files.
        self.assertEqual(sum(1 for s in self.skills if s["icon_id"] == "20011"), 246)
        # Every icon referenced by trainee learnable/evolution rows is local too.
        for t in self.trainees:
            for x in t["learnable_skills"] + t["evolution_skills"]:
                self.assertIn(x["icon_id"], icon_ids)

    def test_all_sc_support_portraits_are_local_200px(self):
        card_ids = {c["id"] for c in self.cards}
        files = {p.stem for p in (ASSETS / "support").glob("*.png")}
        self.assertEqual(len(card_ids), 362)
        self.assertEqual(files, card_ids)
        self.assertEqual(set(self.manifest["support"]), card_ids)
        for cid in card_ids:
            self.assertEqual(png_size((ASSETS / "support" / f"{cid}.png").read_bytes()), (200, 267))

    def test_localized_trainee_thumbnails_are_local_pngs(self):
        manifest = json.loads((ASSETS / "uma_manifest.json").read_text(encoding="utf-8"))
        files = {p.stem for p in (ASSETS / "uma").glob("*.png")}
        self.assertEqual(len(files), 159)
        self.assertEqual(set(manifest["images"]), files)
        trainees = json.loads((ROOT / "data" / "trainees.json").read_text(encoding="utf-8"))
        localized = {t["id"] for t in trainees if t["has_cn_costume_name"]}
        self.assertEqual(localized - files, {"9100101", "9101101"})
        self.assertTrue(files <= localized)
        for tid in files:
            self.assertEqual(png_size((ASSETS / "uma" / f"{tid}.png").read_bytes()), (100, 109))

    def test_card_rarity_and_type_icons_are_local_pngs(self):
        manifest = json.loads((ASSETS / "ui_manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(set(manifest["rarity"]), {"SSR", "SR", "R"})
        self.assertEqual(set(manifest["type"]), {"速度", "耐力", "力量", "毅力", "智力", "友人", "团队"})
        self.assertEqual(manifest["rarity"]["SSR"]["source"].rsplit("/", 1)[-1], "utx_txt_rarity_03.png")
        self.assertEqual(manifest["rarity"]["SR"]["source"].rsplit("/", 1)[-1], "utx_txt_rarity_02.png")
        self.assertEqual(manifest["rarity"]["R"]["source"].rsplit("/", 1)[-1], "utx_txt_rarity_01.png")
        self.assertEqual({k: v["source"].rsplit("/", 1)[-1] for k, v in manifest["type"].items()}, {
            "速度": "utx_ico_obtain_00.png", "耐力": "utx_ico_obtain_01.png", "力量": "utx_ico_obtain_02.png",
            "毅力": "utx_ico_obtain_03.png", "智力": "utx_ico_obtain_04.png", "友人": "utx_ico_obtain_05.png", "团队": "utx_ico_obtain_06.png",
        })
        files = {p.name for p in (ASSETS / "ui").glob("*.png")}
        self.assertEqual(len(files), 10)
        for label, entry in manifest["rarity"].items():
            data = (ASSETS / entry["file"]).read_bytes()
            self.assertEqual(png_size(data), (88, 36))
            self.assertEqual(entry["file"], f"ui/card-rarity-{label.lower()}.png")
        for label, entry in manifest["type"].items():
            data = (ASSETS / entry["file"]).read_bytes()
            self.assertEqual(png_size(data), (70, 70))
            self.assertEqual(entry["file"], f"ui/card-type-{entry['key']}.png")

    def test_generated_t2s_search_map_covers_examples(self):
        text = (ROOT / "web" / "t2s.js").read_text(encoding="utf-8")
        prefix = "export const T2S = "
        mapping = json.loads(text[text.index(prefix) + len(prefix): text.rindex(";")])
        convert = lambda s: "".join(mapping.get(ch, ch) for ch in s)
        self.assertEqual(convert("順時針○"), "顺时针○")
        self.assertEqual(convert("無聲鈴鹿"), "无声铃鹿")
        self.assertEqual(convert("特別周"), "特别周")
        self.assertEqual(convert("不遺餘力"), "不遗余力")
        self.assertGreater(len(mapping), 3000)


if __name__ == "__main__":
    unittest.main()
