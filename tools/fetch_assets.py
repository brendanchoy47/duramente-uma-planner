"""Fetch small shared skill icons and SC support-card thumbnails for the static site.

Sources are public files served by the BWIKI (patchwiki) CDN. Downloads are
sequential, polite (small delay), validated as PNG, and recorded with SHA-256.
Already-downloaded valid files are skipped, so the tool is resumable.
"""
from __future__ import annotations

import datetime as dt, hashlib, html, http.cookiejar, json, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "raw" / "bwiki" / "2026-12-23"
WEB = ROOT / "web" / "assets"
BASE = "https://wiki.biligame.com/umamusume/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "image/avif,image/webp,image/png,image/*;q=0.9,*/*;q=0.8", "Accept-Language": "zh-CN,zh;q=0.9", "Referer": BASE,
}


def utc_now(): return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    jar = http.cookiejar.CookieJar(); opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def get(url, timeout=45, accept_json=False):
        h = dict(HEADERS)
        if accept_json: h["Accept"] = "application/json, text/html;q=0.9, */*;q=0.8"
        with opener.open(urllib.request.Request(url, headers=h), timeout=timeout) as r:
            return r.status, r.read()
    skills = json.loads((ROOT / "data" / "skills.json").read_text(encoding="utf-8"))
    trainees = json.loads((ROOT / "data" / "trainees.json").read_text(encoding="utf-8"))
    icon_ids_set = {s["icon_id"] for s in skills if s["icon_id"]}
    for t in trainees:
        icon_ids_set.update(x["icon_id"] for x in t["learnable_skills"] if x.get("icon_id"))
        icon_ids_set.update(x["icon_id"] for x in t.get("evolution_skills", []) if x.get("icon_id"))
    icon_ids = sorted(icon_ids_set)
    titles = [f"File:Utx ico skill {i}.png" for i in icon_ids]
    records = None
    if (RAW / "skill_icon_files.json").exists() and all((WEB / "skills" / f"{i}.png").exists() for i in icon_ids):
        records = json.loads((RAW / "skill_icon_files.json").read_text(encoding="utf-8"))["records"]
        print("skill icon files already cached", len(records))
    if records is None:
        st, b = get(BASE + urllib.parse.quote("首页"), accept_json=True); print("warm", st, len(b)); time.sleep(6)
        records = []
    for n in (range(0, len(titles), 50) if not all((WEB / "skills" / f"{i}.png").exists() for i in icon_ids) else []):
        batch = titles[n:n + 50]
        params = {"action": "query", "titles": "|".join(batch), "prop": "imageinfo", "iiprop": "url|size|sha1", "iiurlwidth": "64", "format": "json", "formatversion": "2"}
        st, b = get(BASE + "api.php?" + urllib.parse.urlencode(params), accept_json=True)
        j = json.loads(b)
        for p in j.get("query", {}).get("pages", []):
            if p.get("missing"): records.append({"title": p["title"], "missing": True}); continue
            ii = p.get("imageinfo", [{}])[0]
            records.append({"title": p["title"], "missing": False, "original": ii.get("url"), "thumb": ii.get("thumburl"), "width": ii.get("thumbwidth", ii.get("width")), "height": ii.get("thumbheight", ii.get("height"))})
        print("imageinfo batch", n // 50, "requested", len(batch), "returned", len(j.get("query", {}).get("pages", [])))
        if n + 50 < len(titles): time.sleep(8)
    (RAW / "skill_icon_files.json").write_text(json.dumps({"fetched_at_utc": utc_now(), "source": BASE + "api.php (imageinfo)", "records": records}, ensure_ascii=False, indent=2), encoding="utf-8")
    missing = [r["title"] for r in records if r.get("missing")]
    print("skill icon files found", len([r for r in records if not r.get("missing")]), "/", len(icon_ids), "missing", missing)

    out = WEB / "skills"; out.mkdir(parents=True, exist_ok=True)
    asset_log = {"icons": {}, "support": {}}
    time.sleep(4)
    for r in records:
        if r.get("missing"): continue
        m = re.search(r"Utx ico skill (\d+)\.png$", r["title"])
        if not m: continue
        icon_id = m.group(1); url = r.get("thumb") or r["original"]; dest = out / f"{icon_id}.png"
        try:
            if dest.exists() and dest.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n":
                pass
            else:
                st, data = get(urllib.parse.urljoin(BASE, url), timeout=40)
                if data[:8] != b"\x89PNG\r\n\x1a\n": print("  not PNG", icon_id, data[:20]); continue
                dest.write_bytes(data); time.sleep(0.12)
            data = dest.read_bytes(); asset_log["icons"][icon_id] = {"file": f"skills/{icon_id}.png", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
        except Exception as e: print("  icon download failed", icon_id, type(e).__name__, str(e)[:100])
    print("skill icons saved", len(asset_log["icons"]))

    # SC support-card list page snapshot from earlier polite fetch -> project raw snapshot.
    pages = RAW / "pages"; pages.mkdir(parents=True, exist_ok=True)
    src = ROOT.parent / "research" / "raw" / "bwiki_sc_support_list_html.bin"
    if src.exists():
        hbytes = src.read_bytes(); (pages / "sc_support_list.html").write_bytes(hbytes)
        (pages / "sc_support_list_source.json").write_text(json.dumps({"url": BASE + urllib.parse.quote("简中协助卡一览"), "sha256": hashlib.sha256(hbytes).hexdigest(), "note": "Public SC support-card list HTML fetched during this session with a warmed cookie session; binary saved unchanged."}, ensure_ascii=False, indent=2), encoding="utf-8")
    h = (pages / "sc_support_list.html").read_text(encoding="utf-8")
    starts = [m.start() for m in re.finditer(r'<span class="popup">', h)]
    tiles = {}
    for i, a in enumerate(starts):
        seg = h[a:starts[i + 1] if i + 1 < len(starts) else len(h)]
        m = re.search(r"<img[^>]+alt=\"Support thumb (\d+)\.png\"[^>]+src=\"([^\"]+)\"", seg)
        if m: tiles[m.group(1)] = html.unescape(m.group(2))
    print("support tile image URLs parsed", len(tiles))
    out2 = WEB / "support"; out2.mkdir(parents=True, exist_ok=True)
    ok = 0
    for cid in sorted(tiles, key=int):
        url = re.sub(r"/\d+px-Support_thumb_", "/200px-Support_thumb_", tiles[cid])
        dest = out2 / f"{cid}.png"
        try:
            if not (dest.exists() and dest.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"):
                st, data = get(urllib.parse.urljoin(BASE, url), timeout=40)
                if data[:8] != b"\x89PNG\r\n\x1a\n": print("  not PNG", cid, len(data), data[:20]); continue
                dest.write_bytes(data); time.sleep(0.18)
            data = dest.read_bytes(); asset_log["support"][cid] = {"file": f"support/{cid}.png", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}; ok += 1
        except Exception as e: print("  art download failed", cid, type(e).__name__, str(e)[:100])
    print("support card images saved", ok, "/", len(tiles))
    asset_log["generated_at_utc"] = utc_now()
    (WEB / "manifest.json").write_text(json.dumps(asset_log, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
