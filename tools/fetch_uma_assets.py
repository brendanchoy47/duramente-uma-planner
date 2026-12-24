"""Download local trainee thumbnails from the URL map captured with the legacy raw project.

The map is read-only input (159 card_data IDs -> public patchwiki thumbnail URL).
Valid PNGs are resumable; output names use the 6-digit trainee/card_data ID.
"""
from pathlib import Path
import hashlib, json, sys, time, urllib.request, urllib.error, datetime as dt
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "raw" / "legacy-import" / "modules" / "modules_uma_images.json"
OUT = ROOT / "web" / "assets" / "uma"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"
sys.stdout.reconfigure(encoding="utf-8")
mapping = json.loads(SRC.read_text(encoding="utf-8")); OUT.mkdir(parents=True, exist_ok=True)
manifest = {"source": "legacy modules_uma_images.json thumb URLs", "generated_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "images": {}}
failed = []
for cid in sorted(mapping, key=int):
    url = mapping[cid].get("thumb") or mapping[cid].get("full")
    dest = OUT / f"{cid}.png"
    try:
        if not (dest.exists() and dest.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"):
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "image/png,image/*;q=0.9,*/*;q=0.8"})
            with urllib.request.urlopen(req, timeout=20) as r: data = r.read()
            if data[:8] != b"\x89PNG\r\n\x1a\n": raise ValueError("not PNG")
            dest.write_bytes(data); time.sleep(0.15)
        data = dest.read_bytes(); manifest["images"][cid] = {"file": f"uma/{cid}.png", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    except Exception as e:
        failed.append((cid, type(e).__name__, str(e)[:80])); print("failed", cid, type(e).__name__, str(e)[:80], flush=True)
print("uma images saved", len(manifest["images"]), "/", len(mapping), "failed", len(failed), flush=True)
(ROOT / "web" / "assets" / "uma_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
