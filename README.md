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
- [x] Support-card → event skills / training skills mapping from SMW card properties
- [x] Initial transparent support-card recommender based on desired skills
- [x] Explicit bidirectional skill ↔ support-card and skill ↔ trainee relation tables
- [x] Local shared skill icons (92 files, reused across 1,289 skills) and all 362 card portraits
- [x] Compact image-first skill and support-card search pages with pill filters and icon filters
- [x] Art-first uma browser using 159 local head-shot thumbnails (161 localized records; 2 fall back to initials)
- [x] Traditional ↔ Simplified query normalization for every active search box (OpenCC character map)
- [x] Clickable skill acquisition info in skill/card/trainee dialogs and a tier-list + planned-deck recommender
- [ ] Complete PT cost coverage and scenario skills
- [ ] Further recommender quality (training value, scenarios, clearer probability semantics)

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
  web/assets/skills/           shared 64px skill icons, named by raw icon_id
  web/assets/support/          SC support-card portrait thumbnails, named by card ID
  web/assets/uma/              trainee head-shot thumbnails, named by card_data/trainee ID
  web/t2s.js                   generated Traditional→Simplified character map for search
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
| Support cards | 362 SC cards; rarity/type verified; training curves for Lv1–50 and 0–4 limit breaks; **353 cards list event and/or training skills** | 9 cards list no skills in source; event-skill ID `202992` is not in the SC skill definition table; special unique-effect codes ≥100 remain raw |
| Trainees | 278 raw records → 161 costumes with CN names shown by default; learnable skills, growth, rarity stats | 117 raw records have no CN costume name; some skill labels absent from SC table |
| Events | 16,916 distinct raw story IDs, owners + CN names where available; 1,527 SMW facts with option-effect fragments | SMW facts are a subset and five records lack an ID; not a full event guide |
| Scenario skills | — | missing |
| Skill icons | `icon_id` present for every skill; **92 distinct IDs → 92 local PNGs**, each 64×64; 1,289 skills reference them | 92 is the raw ID count; some are rare/special art variants rather than 92 common symbols |
| Relations | `relations.json` materialises skill→cards with `event`/`training` source flags and skill→trainees with learnable/featured roles | Some trainee skill references use IDs absent from the SC-localised skill table; relationships are still preserved by ID |

## Support-card skills

The primary source is the public SMW property pair on support-card pages:
`事件技能id` and `所持技能id`. A single ask query returned all 572 currently
indexed cards (362 SC + 210 not yet in the SC raw table). For the 362 SC cards:

- event skills: 930 references → 299 distinct IDs (298 in SC table, `202992` preserved with its wiki name but flagged unresolved);
- training/owned skills (`所持技能id`): 2,255 references → 226 distinct IDs, all in the SC table;
- 346 cards list event skills, 334 list training skills, 353 list at least one of either;
- nine cards list none: `10070, 10079, 10080, 10083, 10084, 10094, 10104, 30189, 30190`.

Validation: six SC detail pages were rendered via the public API and their
visible event-skill/training-skill chips matched the SMW property sequences
exactly (the one unresolved ID is not rendered as a chip, as expected). Rarity
and training type matched for all 362 SC cards. Japanese card names are kept
as `name_jp` for the future Japanese locale.

Earlier event-page aggregation by numeric owner was exploratory only and was
replaced: it over/under-counted compared with the card's own curated
properties. Event facts remain useful for option text, not as the card skill
authority.

### Relationship coverage

- **Support card → skill / skill → card:** 3,125 distinct card–skill pairs across all listed event/training skills, including `202992` which is outside the SC table. Within the SC table, 351 of 1,289 skills appear on at least one support card.
- **Trainee → skill / skill → trainee:** all 278 raw trainee records. 595 distinct skill IDs appear in `available_skill_set` (learnable), and 298 distinct IDs appear as the single featured/unique skill reference of rarity variants. Of these, 213 and 119 IDs respectively have no row in the SC-localised skill table; the relationships are still preserved by ID in `relations.json`.
- **Sources:** event skill IDs come from SMW `事件技能id`; training-hint skill IDs come from `所持技能id` (rendered as “训练技能”). A card can list a skill in both. Training-list membership means it belongs to the card's training-skill pool, not that every training turn guarantees a hint.

## Skill classes and icons

The compact skill search uses filters that map to verified raw codes:

| UI filter | Rule | SC count |
|---|---|---:|
| 白色技能 White | rarity 1, category 0–4 (`普通` in raw wiki skill pages) | 399 |
| 金色技能 Gold | rarity 2 (`传说`) | 198 |
| 进化技能 Evolved | rarity 6; 338 of 345 rows are referenced by the evolution tables | 345 |
| 固有技能 Unique | rarity 3/4/5, category 5; referenced by trainee featured-skill slots | 182 |
| 继承固有 Inherited unique | rarity 1, category 5, with a pointer to its original unique skill | 159 |
| 特殊加成 Special | rarity 1, category 101 (six Carnival bonus variants) | 6 |

All 92 distinct `icon_id` values were resolved through BWIKI `imageinfo` to local
64×64 PNG files. The support-card portraits are 200×267 PNG thumbnails from the
CDN URLs in the saved public SC support-list HTML. Asset hashes are recorded in
`web/assets/manifest.json`; the reproducible downloader is `tools/fetch_assets.py`.

The skill search is a compact pill grid: search box, class buttons, shared icon
buttons, then icon+name tiles. The support-card search is an art-first portrait
grid with rarity and coloured type buttons; clicking art opens the detailed
training-effect and skill-source dialog.

## Recommender v2 · tier list + planned deck

`#/recommend` is now a compact practical workspace with saved local state:

1. **Tier-list selector:** T0 必须学会 / T1 高优先级 / T2 不错. Add skills via the same image+name icon grid used by the skill browser. Tiers, planned deck, manual "satisfied" marks and settings persist in `localStorage`.
2. **Planned 6-card deck:** choose all six cards together in one art-first multi-select picker (filter/search, selection order badges, maximum-six guard). Clicking a planned thumbnail opens card info.
3. **Status colours:** red = not currently covered by the planned deck; blue = covered by at least one planned card's event or training skill list; green = user clicked the skill to mark it satisfied. Clicking again toggles the manual mark off, returning to automatic red/blue.
4. **How to obtain:** clicking a skill opens a near-cursor popover and toggles its green mark. UMA sources appear first (featured/intrinsic then learnable); support cards follow, sorted by a heuristic accessibility index. Cards and umas in the popover are clickable buttons opening their info dialogs, and “查看技能详情” opens the full skill modal.
5. **Gear / advanced settings:** event trigger chance defaults to **20%**, expected hints per run defaults to **2**, both adjustable. For a card listing the target:
   - training-hint index = `hints_per_run / number_of_training_skills_on_that_card`;
   - event index = `event_chance` if listed as an event skill;
   - both sources add together. Example: `启发 2/9 + 事件 20% = 0.422`.
   - UMA sources always rank first. This is a transparent ranking heuristic, not a measured drop probability or guarantee.

The same acquisition list, with clickable cards/umas, is embedded in the general skill info dialog. Support-card event/training skill tags and trainee learnable skills are clickable too.

## Bilingual search

Every active search box runs queries through a generated OpenCC `TSCharacters.txt`
character map (`web/t2s.js`, Apache-2.0 source saved in the raw snapshot). SC data
is never rewritten; only the query/haystack comparison is folded. Examples that
work: `順時針◎ → 顺时针◎`, `無聲鈴鹿 → 无声铃鹿`, `特別周 → 特别周`,
`不遺餘力 → 不遗余力`.

## Browser verification

- HTTP assets served locally; all JSON loads return 200.
- `web/app.js` passes `node --check`.
- Fresh rebuild succeeds; all **29 Python tests pass** (including PNG asset integrity and T2S mapping checks).
- A jsdom interaction smoke test rendered every route, verified all 1,289 skill
  tiles use shared local icons, exercised all six skill-class filters and the
  92-icon filter, checked all 362 portrait tiles and rarity/type filters, opened
  detail dialogs, switched a card to Lv50 at max break, confirmed event option
  text, and exercised the recommender: three targets returned 24 candidate
  cards with the expected top pick and source labels. The v2 smoke test checks
  traditional queries, uma portrait tiles, tier selectors, deck multi-select,
  red/blue/green transitions, acquisition ordering, score recalculation after
  settings change (`0.42 → 0.94` for 30043 on 不遗余力), clickable cross-links and persistence.

## Data rules

1. Keep raw snapshots immutable; every derived value must be reproducible.
2. Parse the complete Lua source, not regex-matched fragments. No silent drops.
3. Never label guessed values as game facts. Unknown is `null`, not a made-up code.
4. Keep facts separate from translations so Japanese can be added later.
5. Report missing / unreleased content honestly; never fill gaps with guesses.
