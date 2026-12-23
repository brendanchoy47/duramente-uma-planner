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
- [x] Strict Lua-table parser + tests (stdlib only)
- [x] Source inventory and coverage audit → `reports/DATA_AUDIT.md`
- [x] Fresh polite BWIKI snapshot (modules + SMW event facts + Japanese skill pages)
- [x] Canonical Simplified Chinese dataset build (`python -m umaplanner build`)
- [x] Dependency-free local data browser (`web/`) with skills, support cards, trainees and events
- [ ] Complete support-card skill/hint mapping (partial event-derived links only)
- [ ] Complete PT cost coverage and scenario skills
- [ ] Support-card recommender

## Layout

```text
uma-planner/
  raw/legacy-import/modules/   raw Lua-wrapped-in-JSON inputs, never edited
  raw/bwiki/2026-12-23/        fresh raw modules, SMW facts, skill pages + fetch logs
  src/umaplanner/              parser, audit and build code (Python 3.12, stdlib only)
  tools/                       polite resumable snapshot fetchers (only needed to refresh)
  tests/                       unit + regression tests
  reports/                     generated audit reports
  data/                        generated app-ready canonical datasets + manifest.json
  web/                         static Simplified Chinese data browser
```

## Commands

Run from `uma-planner/` with Python 3.12:

```powershell
$env:PYTHONPATH = "src"
python -m unittest discover -s tests -v
python -m umaplanner build
python -m umaplanner serve --port 8000
# open http://127.0.0.1:8000/web/
```

`audit` (with `--raw-dir raw/legacy-import/modules`) documents why the old
generated data was rejected. `build` uses only the fresh snapshot.

## Verified coverage (fresh snapshot)

| Dataset | What works now | Honest limits |
|---|---|---|
| Skills | 1,289 SC-localised definitions with names, descriptions, raw effect slots, rarity/category codes | 730 have an EC PT cost; 559 stay `null`, never zero/free |
| Support cards | 362 SC cards; rarity/type verified; training curves for Lv1–50 and totals at 0–4 limit breaks | Event-fact related skills found for 125 cards only; 237 have no known event skills; full hint pool missing |
| Trainees | 278 raw records → 161 costumes with CN names shown by default; learnable skills, growth, rarity stats | 117 raw records have no CN costume name; some skill labels absent from SC table |
| Events | 16,916 distinct raw story IDs, owners + CN names where available; 1,527 SMW facts with option-effect fragments | SMW facts are a subset and five records lack an ID; not a full event guide |
| Scenario skills | — | missing |

Event-derived card skills are explicitly labelled partial. Only facts whose
owner token is the numeric support card ID are attributed; shared character
events are not assigned to cards. Japanese skill labels resolve through raw
skill-page `ID` fields (145 IDs in SC table, one outside, five names
unresolved and preserved).

## Browser verification

- HTTP assets served locally; all JSON loads return 200.
- `web/app.js` passes `node --check`.
- A jsdom interaction smoke test rendered every route, searched a skill and a
  support card, opened all four detail dialogs, switched a support card from
  0-break to max break, and confirmed an event's option text and mapped skill.

## Data rules

1. Keep raw snapshots immutable; every derived value must be reproducible.
2. Parse the complete Lua source, not regex-matched fragments. No silent drops.
3. Never label guessed values as game facts. Unknown is `null`, not a made-up code.
4. Keep facts separate from translations so Japanese can be added later.
5. Report missing / unreleased content honestly; never fill gaps with guesses.
