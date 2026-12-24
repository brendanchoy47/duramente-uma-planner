"""Generate compact Simplified→Traditional UI localization data from OpenCC.

Sources (Apache-2.0, saved under raw/opencc): STCharacters, STPhrases and
TWVariants. Only phrases that occur in the UI source (web/app.js + index.html)
are retained; all differing character mappings are kept. Taiwan variants are
then applied so common forms such as 為 / 啟 / 裡 are used.

Server/game data is not passed through this converter; only website chrome.
"""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "raw" / "opencc"


def read_dict(name: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for raw in (RAW / name).read_text(encoding="utf-8").splitlines():
        if not raw or raw.startswith("#") or "\t" not in raw:
            continue
        key, values = raw.split("\t", 1)
        choices = values.split()
        if choices and choices[0] != key:
            out[key] = choices[0]
    return out


def main() -> None:
    source = (ROOT / "web" / "app.js").read_text(encoding="utf-8") + "\n" + (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    chars = read_dict("STCharacters.txt")
    variants = {k: v for k, v in read_dict("TWVariants.txt").items() if len(k) == 1}
    char_map = {k: "".join(variants.get(ch, ch) for ch in v) for k, v in chars.items() if len(k) == 1}
    phrases: dict[str, str] = {}
    for key, value in read_dict("STPhrases.txt").items():
        if len(key) < 2 or key not in source:
            continue
        converted = "".join(variants.get(ch, ch) for ch in value)
        if converted != key:
            phrases[key] = converted
    phrases = dict(sorted(phrases.items(), key=lambda kv: (-len(kv[0]), kv[0])))
    max_len = max(map(len, phrases))
    output = [
        "// Generated from OpenCC STCharacters/STPhrases/TWVariants (Apache-2.0). Simplified UI → Traditional (Taiwan-standard forms).",
        "export const S2T_CHARS = " + json.dumps(char_map, ensure_ascii=False, separators=(",", ":")) + ";",
        "export const S2T_PHRASES = " + json.dumps(phrases, ensure_ascii=False, separators=(",", ":")) + ";",
        f"export const S2T_MAX = {max_len};",
        "",
    ]
    target = ROOT / "web" / "s2t.js"
    target.write_text("\n".join(output), encoding="utf-8")
    print(f"s2t chars={len(char_map)} ui_phrases={len(phrases)} max_phrase={max_len} bytes={target.stat().st_size}")


if __name__ == "__main__":
    main()
