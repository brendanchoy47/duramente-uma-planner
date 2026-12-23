"""Tiny stdlib CLI."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

from .audit import write_audit
from .canonical import build_database
from .raw_loader import DEFAULT_RAW_DIR


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="umaplanner", description="Uma Planner data pipeline")
    sub = parser.add_subparsers(dest="command", required=True)
    audit_p = sub.add_parser("audit", help="audit imported raw module snapshots")
    audit_p.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    audit_p.add_argument("--out-dir", type=Path, default=None)
    build_p = sub.add_parser("build", help="build canonical SC data from the fresh BWIKI snapshot")
    build_p.add_argument("--out-dir", type=Path, default=None)
    args = parser.parse_args(argv)
    if args.command == "audit":
        a = write_audit(args.raw_dir, args.out_dir)
        s = a["skills"]
        c = a["support_cards"]
        print(f"audited {len(a['raw_files'])} raw JSON files")
        print(f"skills: union {s['counts']['union']}, CN-localised {s['counts']['sk_cn']}, CN names {s['cn_names']}")
        print(f"support cards: {c['rows']}, matching parsed skill sets: {c['raw_skill_set_ids_found_in_skill_set']}")
        for e in a["inventory"]:
            if e["error"]:
                print(f"PARSE FAILURE {e['filename']}::{e['key']}: {e['error'][:160]}")
        out = args.out_dir or (Path(__file__).resolve().parents[2] / "reports")
        print(f"wrote {Path(out) / 'DATA_AUDIT.md'}")
        return 0
    if args.command == "build":
        from .canonical import DATA_DIR
        m = build_database(args.out_dir or DATA_DIR)
        for name, count in m["counts"].items():
            print(name, count)
        print("wrote canonical data to", args.out_dir or DATA_DIR)
        return 0
    return 2
