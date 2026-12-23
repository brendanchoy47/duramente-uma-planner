"""Fetch public SMW facts for support cards (event skills + owned/training-hint skills).

One warmed request with an inline |limit=5000, raw response saved unchanged.
Properties observed on support-card pages:
  ID, 卡名, 事件技能id, 所持技能id, 稀有度, 类型, 关联角色id
"""
from __future__ import annotations
import datetime as dt, hashlib, http.cookiejar, json, pathlib, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIR = ROOT / "raw" / "bwiki" / "2026-12-23"
BASE = "https://wiki.biligame.com/umamusume/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Referer": BASE,
}
FIELDS = ["ID", "卡名", "事件技能id", "所持技能id", "稀有度", "类型", "关联角色id"]
QUERY = "[[分类:支援卡]]|" + "|".join("?" + f for f in FIELDS) + "|limit=5000"

def main():
    sys.stdout.reconfigure(encoding="utf-8")
    jar = http.cookiejar.CookieJar(); opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def get(url, timeout=90):
        with opener.open(urllib.request.Request(url, headers=HEADERS), timeout=timeout) as r:
            return r.status, r.read()
    st, b = get(BASE + urllib.parse.quote("首页")); print("warm", st, len(b)); time.sleep(12)
    url = BASE + "api.php?" + urllib.parse.urlencode({"action": "ask", "query": QUERY, "format": "json"})
    t0 = time.time()
    try:
        st, b = get(url)
    except urllib.error.HTTPError as e:
        print("HTTP FAIL", e.code, e.read()[:160]); return 1
    j = json.loads(b)
    if "error" in j:
        print("API ERROR", j["error"]); return 1
    fname = "smw_support_cards_raw.json"
    (DIR / fname).write_bytes(b)
    res = j.get("query", {}).get("results", {})
    rec = {"file": fname, "query": QUERY, "url": url, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest(), "fetched_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "returned": len(res), "meta": j.get("query", {}).get("meta", {}), "seconds": round(time.time()-t0, 2)}
    (DIR / "smw_support_cards_fetch_log.json").write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding="utf-8")
    print("fetched", len(res), "support card facts;", len(b), "bytes; meta", rec["meta"], "seconds", rec["seconds"])
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
