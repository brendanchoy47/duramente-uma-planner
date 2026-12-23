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
        cls.cards = json.loads((ROOT / "data" / "support_cards.json").read_text(encoding="utf-8"))
        cls.manifest = json.loads((ASSETS / "manifest.json").read_text(encoding="utf-8"))

    def test_every_skill_icon_is_local_64px_and_shared(self):
        icon_ids = {s["icon_id"] for s in self.skills}
        self.assertEqual(len(icon_ids), 92)
        files = {p.stem for p in (ASSETS / "skills").glob("*.png")}
        self.assertEqual(files, icon_ids)
        self.assertEqual(set(self.manifest["icons"]), icon_ids)
        for icon_id in icon_ids:
            self.assertEqual(png_size((ASSETS / "skills" / f"{icon_id}.png").read_bytes()), (64, 64))
        # 246 skills share one icon ID; tiles reference icons by shared ID, not per-skill files.
        self.assertEqual(sum(1 for s in self.skills if s["icon_id"] == "20011"), 246)

    def test_all_sc_support_portraits_are_local_200px(self):
        card_ids = {c["id"] for c in self.cards}
        files = {p.stem for p in (ASSETS / "support").glob("*.png")}
        self.assertEqual(len(card_ids), 362)
        self.assertEqual(files, card_ids)
        self.assertEqual(set(self.manifest["support"]), card_ids)
        for cid in card_ids:
            self.assertEqual(png_size((ASSETS / "support" / f"{cid}.png").read_bytes()), (200, 267))


if __name__ == "__main__":
    unittest.main()
