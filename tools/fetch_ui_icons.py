"""Fetch compact card rarity/type icons used by the planner UI.

Source: public GameTora icon files referenced by its support-card list HTML.
Downloads are validated PNGs, cached by semantic filename, and SHA-256 recorded.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import pathlib
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "assets" / "ui"
BASE = "https://gametora.com/images/umamusume/icons/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
    "Referer": "https://gametora.com/umamusume/supports",
}
# GameTora labels in its saved filter markup: rarity_01=R, 02=SR, 03=SSR;
# obtain_00..06 = speed, stamina, power, guts, intelligence, friend, group.
RARITY = [("SSR", "utx_txt_rarity_03.png"), ("SR", "utx_txt_rarity_02.png"), ("R", "utx_txt_rarity_01.png")]
TYPES = [
    ("速度", "speed", "utx_ico_obtain_00.png"),
    ("耐力", "stamina", "utx_ico_obtain_01.png"),
    ("力量", "power", "utx_ico_obtain_02.png"),
    ("毅力", "guts", "utx_ico_obtain_03.png"),
    ("智力", "wisdom", "utx_ico_obtain_04.png"),
    ("友人", "friend", "utx_ico_obtain_05.png"),
    ("团队", "team", "utx_ico_obtain_06.png"),
]


def png_size(data: bytes) -> tuple[int, int]:
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("not a PNG")
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"source_page": "https://gametora.com/umamusume/supports", "source_base": BASE, "rarity": {}, "type": {}}
    jobs = [("rarity", label, label.lower(), filename) for label, filename in RARITY]
    jobs += [("type", label, key, filename) for label, key, filename in TYPES]
    for group, label, key, original in jobs:
        dest_name = f"card-{group}-{key}.png"
        dest = OUT / dest_name
        data = None
        if dest.exists():
            try:
                png_size(dest.read_bytes()); data = dest.read_bytes()
            except ValueError:
                data = None
        if data is None:
            req = urllib.request.Request(BASE + original, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as response:
                data = response.read()
            png_size(data)
            dest.write_bytes(data)
            time.sleep(0.25)
        w, h = png_size(data)
        manifest[group][label] = {
            "file": f"ui/{dest_name}", "key": key, "source": BASE + original,
            "width": w, "height": h, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
        }
    manifest["generated_at_utc"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    (ROOT / "web" / "assets" / "ui_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"UI icons saved: {len(manifest['rarity'])} rarity, {len(manifest['type'])} types")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
