"""Build the tiny browser T2S character map from OpenCC TSCharacters.txt.

Input is the raw dictionary saved at raw/bwiki/2026-12-23/TSCharacters.txt
(OpenCC, Apache-2.0). The browser only needs character-level conversion for
search queries; no server or runtime dependency is required.
"""
from pathlib import Path
import json
ROOT = Path(__file__).resolve().parents[1]
src = ROOT / "raw" / "bwiki" / "2026-12-23" / "TSCharacters.txt"
mapping = {}
phrases = 0
for raw in src.read_text(encoding="utf-8").splitlines():
    line = raw.strip()
    if not line or line.startswith("#") or "\t" not in line: continue
    key, values = line.split("\t", 1)
    first = values.split()[0] if values.split() else key
    if len(key) != 1: phrases += 1; continue
    if first != key: mapping[key] = first
out = ROOT / "web" / "t2s.js"
out.write_text("// Generated from OpenCC TSCharacters.txt (Apache-2.0). Traditional -> Simplified character map for search.\nexport const T2S = " + json.dumps(mapping, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print("t2s single-char mappings", len(mapping), "bytes", out.stat().st_size, "skipped multi-char keys", phrases)
