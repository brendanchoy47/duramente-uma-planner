"""Fetch the public SMW event facts (choice effect text and associated skill names).

This is the documented public ask API of the wiki, read politely: one warmed
session, large page size to minimise request count, long waits between pages,
stop immediately on an HTTP error. Raw responses are saved unchanged.
"""
from __future__ import annotations

import argparse, datetime as dt, hashlib, http.cookiejar, json, pathlib, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = "https://wiki.biligame.com/umamusume/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Referer": BASE,
}
FIELDS = ["ID", "事件名", "所属", "关联技能"] + [f"选项{i}效果中文" for i in range(1, 9)]
QUERY = "[[所属::+]]|" + "|".join("?" + f for f in FIELDS)

def utc_now(): return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=5000)
    ap.add_argument("--delay", type=float, default=12.0)
    ap.add_argument("--date", default="2026-12-23")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    out = ROOT / "raw" / "bwiki" / args.date
    out.mkdir(parents=True, exist_ok=True)
    jar = http.cookiejar.CookieJar(); opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def get(url, timeout=90):
        with opener.open(urllib.request.Request(url, headers=HEADERS), timeout=timeout) as r:
            return r.status, r.headers, r.read()
    st, hd, b = get(BASE + urllib.parse.quote("首页")); print("warm", st, len(b)); time.sleep(args.delay)
    # Important: SMW's API `limit` parameter was capped at 50 and its offset did
    # not advance in our probe. Put `|limit=5000` INSIDE the ask query instead;
    # that returned all 1532 facts in one request.
    for page in range(1):
        params = {"action": "ask", "query": QUERY + f"|limit={args.limit}", "format": "json"}
        url = BASE + "api.php?" + urllib.parse.urlencode(params)
        t0 = time.time()
        try:
            st, hd, b = get(url)
        except urllib.error.HTTPError as e:
            print("HTTP FAIL", e.code, e.read()[:160]); return 1
        except Exception as e:
            print("FAIL", type(e).__name__, str(e)[:160]); return 1
        fname = "smw_events_raw.json"
        (out / fname).write_bytes(b)
        try:
            j = json.loads(b)
        except Exception as e:
            print("INVALID JSON", e, b[:160]); return 1
        if "error" in j:
            print("API ERROR", j["error"]); return 1
        q = j.get("query", {})
        results = q.get("results", {})
        meta = q.get("meta", {})
        n = len(results) if hasattr(results, "__len__") else 0
        rec = {"file": fname, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest(), "fetched_at_utc": utc_now(), "limit": args.limit, "returned": n, "meta": meta, "seconds": round(time.time()-t0, 2)}
        print("fetched", n, "results;", len(b), "bytes; meta count", meta.get("count"), "continue-offset", j.get("query-continue-offset"), "in", rec["seconds"], "s")
        logp = out / "smw_events_fetch_log.json"
        log = {"query": QUERY, "pages": [rec]}
        logp.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
        if n == 0: break
        break
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
