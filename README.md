# Uma Planner

A clean rebuild of the Umamusume data + training planner, starting with the
**Simplified Chinese (SC) server**. Japanese and other localisations are added
as locale layers, not separate databases.

The legacy `../UmaTools-old` project is kept untouched as a read-only lead.
Nothing in this project consumes its generated `data/*.json` or its regex
parser.

## Status

- [x] Project scaffold
- [x] Import raw wiki module snapshots as unverified inputs
- [x] Strict Lua-table parser + tests (12 passing, stdlib only)
- [x] Source inventory and coverage audit → `reports/DATA_AUDIT.md`
- [ ] Canonical dataset build
- [ ] Website
- [ ] Support-card recommender

## Layout

```text
uma-planner/
  raw/legacy-import/modules/   raw Lua-wrapped-in-JSON inputs, never edited
  src/umaplanner/              parser, audit and build code (Python 3.12, stdlib only)
  tests/                       unit + regression tests
  reports/                     generated audit reports
  data/                        generated app-ready datasets (later)
```

## Commands

Run from `uma-planner/` with Python 3.12:

```powershell
$env:PYTHONPATH = "src"
python -m unittest discover -s tests -v
python -m umaplanner audit
```

## Data rules

1. Keep raw snapshots immutable; every derived value must be reproducible.
2. Parse the complete Lua source, not regex-matched fragments. No silent drops.
3. Never label guessed values as game facts. Unknown is `null`, not a made-up code.
4. Keep facts separate from translations so Japanese can be added later.
5. Report missing / unreleased content honestly; never fill gaps with guesses.
