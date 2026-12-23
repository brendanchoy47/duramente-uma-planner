"""Polite, resumable fetcher for public BWIKI raw module pages.

Usage (from uma-planner/):
  python tools/fetch_bwiki_raw.py --titles "模块:简中数据库内容" "模块:技能组数据库内容"

Design:
- normal HTTP cookie session warmed on the homepage, standard browser headers
- one request at a time, configurable wait (default 6 seconds) between pages
- raw bytes saved unchanged plus sha256 and UTC fetch time
- existing saved files are skipped unless --refresh
- on HTTP 429/567 or other error: stop immediately, do not rotate identity/retry
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import http.cookiejar
import json
from pathlib import Path
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://wiki.biligame.com/umamusume/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Referer": BASE,
}


def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def filename_for(title: str) -> str:
    return title.replace("模块:", "module_").replace("/", "_").replace("\\", "_") + ".lua"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--titles", nargs="+", required=True)
    ap.add_argument("--date", default="2026-12-23")
    ap.add_argument("--delay", type=float, default=6.0)
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args(argv)
    out_dir = ROOT / "raw" / "bwiki" / args.date
    out_dir.mkdir(parents=True, exist_ok=True)
    log_path = out_dir / "fetch_log.json"
    log = json.loads(log_path.read_text(encoding="utf-8")) if log_path.exists() else {"pages": {}}
    sys.stdout.reconfigure(encoding="utf-8")
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def get(url: str, timeout: int = 40) -> tuple[int, dict, bytes]:
        req = urllib.request.Request(url, headers=HEADERS)
        with opener.open(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()

    try:
        status, headers, _ = get(BASE + urllib.parse.quote("首页"))
        print("warm-up", status, len(_), "bytes")
    except Exception as e:
        print("warm-up failed:", type(e).__name__, str(e)[:160])
        return 1
    time.sleep(args.delay)
    failed = False
    for idx, title in enumerate(args.titles):
        fname = filename_for(title)
        path = out_dir / fname
        if path.exists() and not args.refresh:
            print("cached  ", title, path.stat().st_size, "bytes")
            continue
        url = BASE + "index.php?title=" + urllib.parse.quote(title) + "&action=raw"
        t0 = time.time()
        try:
            status, headers, data = get(url)
        except urllib.error.HTTPError as e:
            body = e.read()[:160]
            print("HTTP FAIL", e.code, title, body[:120])
            log["pages"].setdefault(title, {})["last_error"] = {"at": utc_now(), "status": e.code}
            failed = True
            break
        except Exception as e:
            print("FAIL", title, type(e).__name__, str(e)[:160])
            failed = True
            break
        path.write_bytes(data)
        rec = {
            "title": title, "url": url, "file": fname, "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(), "fetched_at_utc": utc_now(),
            "status": status, "etag": headers.get("ETag"), "last_modified": headers.get("Last-Modified"),
            "seconds": round(time.time() - t0, 2),
        }
        log["pages"][title] = rec
        log_path.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
        print("fetched ", status, len(data), "bytes", title)
        if idx < len(args.titles) - 1:
            time.sleep(args.delay)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
