"""Fetch raw wikitext for the Japanese skill pages referenced by SMW event facts.

One warmed session, batches of 50 titles through the public MediaWiki query
API (4 requests for 152 titles), long pauses, raw responses saved unchanged.
The pages contain the canonical skill ``ID`` and Chinese name for mapping
Japanese event-skill labels to numeric skill IDs.
"""
from __future__ import annotations
import datetime as dt, hashlib, http.cookiejar, json, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIR = ROOT / "raw" / "bwiki" / "2026-12-23"
BASE = "https://wiki.biligame.com/umamusume/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Referer": BASE,
}

def main():
    sys.stdout.reconfigure(encoding="utf-8")
    raw = json.loads((DIR / "smw_events_raw.json").read_text(encoding="utf-8"))["query"]["results"]
    names = set()
    for v in raw.values():
        vals = v.get("printouts", {}).get("关联技能", [])
        if not isinstance(vals, list): vals = [vals] if vals else []
        names.update(str(x).strip() for x in vals if str(x).strip())
    titles = sorted(names)
    print("unique associated skill page names:", len(titles))
    jar = http.cookiejar.CookieJar(); opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def get(url, timeout=60):
        with opener.open(urllib.request.Request(url, headers=HEADERS), timeout=timeout) as r:
            return r.status, r.read()
    st, b = get(BASE + urllib.parse.quote("首页")); print("warm", st, len(b)); time.sleep(12)
    log = []
    for n, start in enumerate(range(0, len(titles), 50)):
        batch = titles[start:start + 50]
        params = {"action": "query", "prop": "revisions", "rvslots": "main", "rvprop": "ids|timestamp|content", "titles": "|".join(batch), "format": "json", "formatversion": "2", "redirects": "1"}
        try:
            st, b = get(BASE + "api.php?" + urllib.parse.urlencode(params))
        except urllib.error.HTTPError as e:
            print("HTTP FAIL", e.code); return 1
        fname = f"skill_pages_raw_batch{n}.json"
        (DIR / fname).write_bytes(b)
        j = json.loads(b)
        pages = j.get("query", {}).get("pages", [])
        missing = [p["title"] for p in pages if p.get("missing")]
        print("batch", n, "requested", len(batch), "returned", len(pages), "missing", len(missing), "bytes", len(b))
        log.append({"file": fname, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest(), "titles_requested": len(batch), "pages_returned": len(pages), "missing": missing, "fetched_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")})
        if start + 50 < len(titles): time.sleep(12)
    (DIR / "skill_pages_fetch_log.json").write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
