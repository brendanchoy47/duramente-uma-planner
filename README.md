# Duramente - Uma Planner

Duramente - Uma Planner is a clean rebuild of the Umamusume data + training planner, starting with the
**Simplified Chinese (SC) server**. Japanese and other localisations are added
as locale layers, not separate databases.

The legacy `../UmaTools-old` project is kept untouched as a read-only lead.
Nothing in this project consumes its generated `data/*.json` or its regex
parser.

The website brand, page title, package metadata, CLI descriptions and documentation use **Duramente - Uma Planner**. Internal identifiers such as the `uma-planner/` directory, `umaplanner` Python module and `umaplanner.*` browser storage keys remain unchanged so existing commands and saved user data keep working.

## Status

- [x] Website and project branded **Duramente - Uma Planner**
- [x] Custom website icon/favicon from the supplied character artwork
- [x] Header banner uses the character artwork instead of the old “U” tile; redundant 数据浏览器 · 简体中文 subtitle removed
- [x] Banner palette matches the artwork: near-black/deep burgundy base with crimson and warm-gold accents; navigation and language/server selects use warm ivory/rose text instead of teal
- [x] Project scaffold
- [x] Import raw wiki module snapshots as unverified inputs
- [x] Strict Lua-table parser + tests (stdlib only)
- [x] Source inventory and coverage audit → `reports/DATA_AUDIT.md`
- [x] Fresh polite BWIKI snapshot (modules + SMW event facts + Japanese skill pages)
- [x] Canonical Simplified Chinese dataset build (`python -m umaplanner build`)
- [x] Dependency-free local data browser (`web/`) with skill/card search and Uma portraits; recommender is the default homepage
- [x] Support-card → event skills / training skills mapping from SMW card properties
- [x] Initial transparent support-card recommender based on desired skills
- [x] Explicit bidirectional skill ↔ support-card and skill ↔ trainee relation tables
- [x] Local shared skill icons (94 PNG files: 92 canonical skill icon IDs + 2 trainee-only icons) and all 362 card portraits
- [x] Compact image-first skill and support-card search pages with pill filters and icon filters
- [x] Art-first uma browser using 159 local head-shot thumbnails (161 localized records; 2 fall back to initials)
- [x] Traditional ↔ Simplified query normalization for every active search box (OpenCC character map)
- [x] Clickable skill acquisition info in skill/card/trainee dialogs and a tier-list + planned-deck recommender
- [x] Structured skill properties (style / distance / ground / race phase) derived from raw activation codes
- [x] Redundant icon variants collapsed to 39 icon families in filter buttons (tile art still uses exact icon)
- [x] Compact screenshot-style skill table from human-readable BWIKI skill properties (no evaluation/technical rows)
- [x] Card picker defaults to SSR, category-sorted, with filter reset and selection reset; Uma detail reduced to highlighted learnable/unique skills
- [x] 養馬規劃 is the first nav item and default homepage
- [x] Card page and card selector sort by type → rarity; skill chips use white/gold/pink/rainbow rarity skins
- [x] Uma detail includes a separate pink 进化技能 row with icons; all learnable/evolution icons are local
- [x] Skill selector supports multiple selections with toggle-off, moving between tiers, and an explicit Done button
- [x] Original-style SSR/SR/R and seven training-type icons stored locally and used in place of compact text badges
- [x] Tier skill selector reduced to 18 reference icon filters; support-card dialog rebuilt as a compact four-row table with icon/colour skill chips
- [x] Tier list uses one draggable skill row per line, rarity backgrounds with red/blue/green status squares, and swapped name-toggle/detail actions
- [x] Popup mini rarity/type icons sized independently from the card portrait; UMA sources rendered as portrait buttons; 智能識辨 paste-to-skills workflow
- [x] UMA sources resolve portrait-less records through same-character artwork; planner tools/status grouped in dedicated toolbar and redundant headers removed
- [x] Section 3 種馬配卡 with six saved slots, editable tier weights and ranked overall card suggestions
- [x] Stronger 3px skill-info table outline; rarity-coloured backgrounds on every skill-selector tile (preserved while assigned)
- [x] Section-3 weighted suggestions double gold-skill contributions when supplied by a card event; score shown as an unbounded relative index
- [x] Ranked-card rows expand every matching target into per-skill chips with source and hint-pool size
- [x] Skill selector filters compacted: dense single property cloud, smaller pills/icons/search/header, one-line clear+count footer
- [x] Recommended cards rarity filters are independent SSR/SR/R toggles (all ON by default); drag-to-reorder within tiers or insert before/after another skill; dedicated red/blue/green status-square indicators
- [x] Section-3 algorithm ignores green (已满足) target skills; defaults event10%, hints2 (fractional allowed), weights T0=2/T1=0.5/T2=0.25; 战马 first, 目標技能 second with 2–4-column grid
- [x] Recommender heading renamed 目標技能; 智能識辨 moved beside it; drag grip moved to far right of each skill row
- [x] Site language option (简体中文 / 繁體中文) + server option restricted to 简体中文服; TC localizes UI chrome while SC server skill/data text stays unchanged
- [x] Support decks enforce one card per Uma: recommendation dedupes by chara_id, suggestions and manual picker reject conflicts, legacy duplicate decks are sanitized
- [x] 推薦卡片 offers optional dynamic coverage decay (tunable %) plus the restored hard exclusions for blue (战马-covered) and 種馬-deck-covered skills; all three persist independently; filled slots in both decks show rarity + type icons
- [x] 推薦卡片 header is uncluttered: helper sentence and diagnostic summary (target/weight counts, green/exclusion notes, shown/total count, duplicate count) removed from the page
- [ ] Complete PT cost coverage and scenario skills
- [ ] Next: section 4 total PT cost with manual discounts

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

## Publishing on GitHub Pages

The workflow at `.github/workflows/pages.yml` runs on pushes to `main` (and manually via **workflow_dispatch**), but its deploy job is skipped while the repository is private. It checks out the repo, copies only `web/` and `data/` into a temporary `_site/` using their existing sibling layout, adds a tiny root redirect to `./web/`, and deploys that artifact with the official GitHub Pages actions (`pages: write`, `id-token: write`). Raw snapshots, Python source and tests are not included in the public site artifact. Once the repository is made public, a subsequent push (or manual run) can publish at `https://<owner>.github.io/duramente-uma-planner/` (the root redirects to `web/`), provided Pages is enabled for the repository.

## Verified coverage (fresh snapshot)

| Dataset | What works now | Honest limits |
|---|---|---|
| Skills | 1,289 SC-localised definitions with names, descriptions, raw effect slots, rarity/category codes | 730 have an EC PT cost; 559 stay `null`, never zero/free |
| Support cards | 362 SC cards; rarity/type verified; training curves for Lv1–50 and 0–4 limit breaks; **353 cards list event and/or training skills** | 9 cards list no skills in source; event-skill ID `202992` is not in the SC skill definition table; special unique-effect codes ≥100 remain raw |
| Trainees | 278 raw records → 161 costumes with CN names shown by default; learnable skills, growth, rarity stats | 117 raw records have no CN costume name; some skill labels absent from SC table |
| Events | 16,916 distinct raw story IDs, owners + CN names where available; 1,527 SMW facts with option-effect fragments | SMW facts are a subset and five records lack an ID; not a full event guide |
| Scenario skills | — | missing |
| Skill icons | `icon_id` present for every skill; **92 distinct canonical IDs → local 64×64 PNGs**; 1,289 skills reference them. Two additional IDs used only by trainee fallback learnables bring the local asset set to 94 | 92 is the canonical raw ID count; some are rare/special art variants rather than 92 common symbols |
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

All 92 distinct canonical `icon_id` values were resolved through BWIKI `imageinfo` to local
64×64 PNG files. The support-card portraits are 200×267 PNG thumbnails from the
CDN URLs in the saved public SC support-list HTML. Asset hashes are recorded in
`web/assets/manifest.json`; the reproducible downloader is `tools/fetch_assets.py`.

Raw icon IDs include colour/frame variants of the same base symbol. Filter buttons
now show **39 de-duplicated icon families**: for five-digit IDs the first four
digits are the family (e.g. `20011..20016 → 2001`, representative `20011`); the
seven seven-digit IDs are distinct event/evolved art. Every skill tile still uses
its exact icon file.

The skill page is a compact pill grid: search box, class buttons, 39 icon-family
buttons, then property rows derived from raw activation codes:

- running style: 领跑 54, 跟前 98, 居中 93, 后追 62;
- distance: 短距离 57, 英里 80, 中距离 149, 长距离 114;
- ground: 草地 6, 泥地 57;
- race phase: 前期 40, 中期 250, 后期 171, 冲刺 65, 最终弯道 135, 最终直线 84.

Only explicit raw conditions are tagged (a generic skill is not placed into every
bucket); filters combine with AND across dimensions. Page descriptions on the
skill/card/Uma pages were removed. The old overview and event-index routes were
removed from the website; event data remains in the canonical repository.

## Recommender v2 · tier list + planned deck

`#/recommend` is the default homepage and a compact practical workspace with saved local state:

1. **Planned 6-card deck (section 1, 战马配卡 — marked 可选):** the heading carries a visible **可选** badge and its section aria-label says 战马配卡（可选）, making clear the main deck is not required for recommendations. Choose all six cards together in one art-first multi-select picker (filter/search, selection order badges, maximum-six guard, **重置选择** to clear the draft). Clicking a planned thumbnail opens card info. Filled slots show their local **rarity icon** (bottom-left) and **training-type icon** (bottom-right) over the portrait without replacing the selection number or remove button. Picker footers are sticky, opaque, elevated (`z-index:30`) with a shadow so tiles cannot cover the confirm/reset controls.
2. **Tier-list selector (section 2):** T0 必须学会 / T1 高优先级 / T2 不错. Add skills via the same image+name icon grid used by the skill browser. Tiers, planned deck, manual "satisfied" marks and settings persist in `localStorage`. The small `＋` button sits beside T0/T1/T2 on the left; PT costs are not displayed in the tier workspace. Skill rows use a responsive grid: **4 columns by default, 3 at ≤1100px, 2 at ≤760px**; at ≤600px the tier label moves above the grid so the two columns remain usable. Empty tiers show one muted message spanning the row.
3. **Status colours & controls (目標技能):** the second section is titled exactly **目標技能**, with the **智能識辨** button immediately beside that heading. Each compact grid row has **× on the left**, a dedicated **15×15px status square**, the skill name button, the separate **详情** button, then a single drag grip (`⠿`) at the **far right**. Clicking a skill name toggles its manual green confirmation; **详情** opens acquisition info without changing state. The skill button background uses its rarity skin (white/gold/pink/rainbow). Access status is shown only by the square: **red #c24a3e** = 未获得, **blue #2a74c3** = 配卡可覆盖, **green #239164** = 已满足. The square has matching `role="img"` label/title that updates with state. Row borders stay neutral 1px throughout red/blue/green changes, so hover or state colors never paint over an indicator; hover only slightly darkens the inner name button. Rows are draggable between or within T0/T1/T2 blocks (from the right grip or row); dropping keeps manual green confirmation, persists immediately and preserves rarity paint. Hovering the top half of a row shows an insertion bar **before** it, the bottom half **after** it; dropping on the tier background appends to the end. Dropping a row on itself is a no-op.
4. **How to obtain:** UMA sources appear first (featured/intrinsic then learnable) as compact local headshot buttons with only a small `R#` overlay where relevant; names are in hover/aria only. The verbose “可学习 · 最高可得性” label is removed. Support cards follow in descending estimated probability. Card rows show local inline rarity/type icon artwork at badge size (18px-high rarity, 19×19 type) separate from the 29×38 portrait, fixing the prior portrait-rule crop. Cards, UMA portraits and “查看技能详情” are clickable.
5. **Gear / advanced settings — binomial model:** event trigger chance defaults to **10%**; training hints per run defaults to **2** and accepts decimals such as **2.5** (`step=0.1`, stored to two decimals). Both are adjustable.
   - Each hint independently hits the target with probability `1 / pool_size`, where pool is the card's training-skill count.
   - Hint probability of at least one hit in `n` hints: `p_hint = 1 − (1 − 1/pool)^n`.
   - Event probability: `p_event = event_chance` when listed as an event skill.
   - If both sources are listed: `p_total = 1 − (1 − p_hint)(1 − p_event)`.
   - UMA sources rank first. This is a binomial estimate under equal-probability/independent assumptions, not a measured game drop rate.

   Example raised in review: SR 耐力 `[心跳加速的放松运动]目白莱恩` has training pool 3 and lists `中距离直线○`. With 2 hints, the old additive heuristic showed `2/3 = 0.67` (expected count, not probability). The corrected estimate is `1 − (2/3)^2 = 5/9 = 55.6%`, displayed as **0.56**.

   Another example: `[43、8、1]中山庆典` on `不遗余力` lists it as both event and training skill, pool 9. Defaults: `p_hint=1−(8/9)^2=21.0%`, `p_event=10%`, `p_total=1−(1−0.210)(1−0.10)=28.9% → 0.29`. With 4 hints and event 50%: `p_hint=37.6%`, `p_total=68.8% → 0.69`.

The same acquisition list, with clickable cards/umas, is embedded in the general skill info dialog. Support-card event/training skill tags and trainee learnable skills are clickable too.

## Section 3 · 種馬配卡 — weighted card suggestions

The recommender has a third saved section **種馬配卡**:

- The recommendation heading displays only **推荐卡片**. The long explanatory sentence and the per-update diagnostic counts line (targets, total weight, ignored green, exclusions, shown count, deduplicated count) were removed from the UI; filtering, decay, deduplication and warning/empty-state notices still work internally.
- Six empty slots reuse the same `deck-slots` layout as 战马配卡. Slots accept manual picking through the same card selector (default SSR, category/rarity sorted), show portraits in selection order, and support remove/clear/open-detail. Filled 種馬 slots also overlay the same local rarity and type icons as 战马. Its state is the independent `breedingDeck` array; it never modifies the main `deck`.
- Below the slots, cards are ranked by **overall weighted accessibility**. Clicking a suggestion adds it to the next empty slot (or removes it if already selected); a seventh selection is rejected with a notice. The ranking list is scrollable and includes cards with a positive weighted contribution.
- **One Umamusume per card deck:** in the visible recommendation list, cards sharing the same `chara_id` are deduplicated after the rarity filter, keeping only the highest-ranked card for that character. The draw and breeding decks each enforce this independently when loading, in manual selection and on suggestion clicks (a conflicting second card is refused with a same-Uma notice). Previously saved decks containing two cards for the same character are sanitized on load, keeping the first. Existing valid selections are unaffected.
- The list has three independent rarity toggles **SSR / SR / R**, using local rarity icons. **All three are ON by default**. Clicking a rarity turns just that filter OFF and again back ON; any combination is allowed; all OFF shows a prompt. Filters are applied **before** per-character deduplication, so each filter can surface that rarity's best card for a character rather than becoming empty because a higher-rarity card exists. Visible rows are re-ranked from #1 and bars normalized to the top visible card; selected slots survive toggles. Reference set (raw scored cards → deduped rows): all **68 → 32** (SSR 26/SR 6/R 0), SSR only **38 → 30**, SR only **14 → 11**, R only **16 → 16**, SSR+SR **52 → 32**, SR+R **30 → 19**, SSR+R **54 → 31**. For example 爱丽速子's SR `[有关生物体A的实验研究]爱丽速子` is kept while `[特雷森学园]爱丽速子` is removed as a lower-ranked duplicate in the full list.
- **Three optional coverage controls (each OFF by default and persisted):** the first row has **已覆盖技能动态降权**, an adjacent **折减强度** numeric input (default **80%**, range 0–100, step5, one-decimal allowance). For each non-green, non-excluded target compute `q(skill)` = probability that any card in `战马配卡` or selected `種馬配卡` can provide it using current event chance/hints. Each selected card contributes `p(card,skill)` from the same `cardAccessibility` model; cards are independent via `1−∏(1−p)` and a card ID in both decks counts once. Effective weight = tier weight × `(1 − 折减强度 × q)`: at80% and q90%, weight is28% of base; at0% no change; at100% a fully covered target gets zero weight. Decay lowers both numerator and effective denominator weight, inline help reports covered count/discount, chips show `已覆盖 q% ↓`, and hover shows base/effective weight/factor. The second row restores the previous hard exclusions: **排除 战马配卡已覆盖（蓝色）** drops target skills in the main deck's `granted_skills` coverage; **排除 種馬配卡已覆盖** recomputes coverage from the currently selected `breedingDeck` cards and drops those targets. Hard-excluded skills are removed entirely from numerator and weight denominator and reported as `已排除 N 个蓝色技能` / `已排除 N 个種馬已覆盖技能`. **Precedence:** green exclusion always applies first; either hard exclusion then removes its targets before decay, so hard-excluded skills are not counted in decay help/badges. All other active covered targets still decay normally. Changing the number, toggles, event/hints or either deck recomputes immediately; when nothing remains, the notice lists green/exclusion/zero-weight reasons.

For card `c` and the **counted** desired-skill list `S`, with tier weight `w_tier`:

**Green exclusion:** any skill manually marked green (已满足) is excluded from `S` entirely — it contributes nothing to the numerator and its tier weight is also removed from the denominator. This happens immediately when toggling the skill name. Blue/main-deck and 種馬-deck coverage are included by default when both hard exclusions are OFF; the two exclusion checkboxes remove them entirely, while dynamic decay only lowers effective weight probabilistically. If every desired skill is green, no card suggestions are shown and a guidance notice explains how to restore scoring.

```
m(card, skill) = 2 if skill is gold AND this card lists it as an EVENT skill, otherwise 1
raw(c) = Σ [w_eff(skill) × m(card, skill) × p(card, skill)]
score(c) = raw(c) ÷ Σ w_eff(skill), over counted (non-green) skills with positive effective weight
w_eff(skill) = w_tier(skill) × (1 − r × q(skill)) when coverage decay is ON, otherwise w_tier(skill)
```

`p(card, skill)` is the same per-run estimate used by “how to obtain” (binomial training-hint probability combined with event probability; the exponent supports fractional hints). `q(skill)` is the union accessibility from both selected decks under those same current settings. The gold-event multiplier models the **double spark opportunity of a gold skill compared with a white skill**; it affects only section-3 ranking, not the accessibility probability shown in the source popup. Decay uses effective weights in both numerator and denominator, so it changes how strongly covered targets compete with other targets; with only one target the displayed score remains that target's card accessibility. With doubled terms it is a **relative weighted index that may exceed 1**, no longer a probability. It is not the joint probability of obtaining every listed skill in one run.

Example: with default event chance 10% and T0 weight 2, event-only gold skill `全神贯注` has accessibility `0.10`, multiplier `2`, and weighted contribution `2 × 2 × 0.10 = 0.400`. With only that T0 target and coverage decay OFF, its gold-event cards score `0.400 ÷ 2 = 0.200`; its source popup still reports `0.10` accessibility.

- Defaults: **event chance 10%, hints/run 2 (floats accepted), T0 = 2, T1 = 0.5, T2 = 0.25** (tier weights each 0–10, step .05; at least one must be positive). Setting a tier weight to 0 excludes that tier’s skills from scoring. Saving updates toolbar summary, suggestions and breakdown immediately; values persist. Old auto-saved untouched defaults (event20/hints2/weights1/.5/.25) migrate once to the new defaults while customized legacy values are preserved.
- Tie-break order: more distinct desired skills covered → rarer card SSR > SR > R → 速度 › 耐力 › 力量 › 毅力 › 智力 › 友人 › 团队 → card ID.
- Each row shows rank, portrait, rarity/type icons, card name, the weighted score (3 decimals, not a percentage) and a bar scaled relative to the top score. Under the card name, **every relevant desired skill gets its own detail chip**: tier, skill name, source (`启发`, `事件`, or `事件＋启发`), that card's **hint pool size**, and when decay is active a blue `已覆盖 q% ↓` badge for covered targets. The pool shown is the card's full training-skill count, including when the particular target is event-only. Hover gives the numeric contribution breakdown with effective weight; e.g. `T0 全神贯注: 10.0% × 权重2 × 金事件2倍 = 0.400`, or with q10%/80% discount `T0 逆时针○: … × 权重1.84（基础2 × 已覆盖折减0.920）`.
- **Algorithm choice:** exact exhaustive weighted aggregation is used instead of a Threshold Algorithm approximation. With only 362 cards and a modest desired list, computing every score exactly is cheap, deterministic and avoids TA’s sorted-access lists/threshold bookkeeping. It also reuses the same `cardAccessibility` calculation as source popups, so ranking and explanations cannot drift apart.

Worked default example with `T0 逆时针○`, `T1 中距离直线○`, `T2 不遗余力`, event 10%, 2 hints, weights 2 / 0.5 / 0.25 (coverage decay OFF):

1. `[夜风中飞舞的祈愿之花]目白雅丹` → **0.262** (SSR)
2. `[“存在”于此的幸福]爱丽数码` → **0.250** (SSR, covers T0 + T2)
3. `[另一角度看骤雨]无声铃鹿` → **0.226** (SR); followed by `[两抹小小的微笑]胜利奖券` at **0.222**.

Changing weights to `T0=0, T1=2, T2=1` still yields raw57 → **32 unique-character suggestions** and moves `[心跳加速的放松运动]目白莱恩` to #1 at **0.370**, demonstrating live recomputation.

## Bilingual search

Every active search box runs queries through a generated OpenCC `TSCharacters.txt`
character map (`web/t2s.js`, Apache-2.0 source saved in the raw snapshot). SC data
is never rewritten; only the query/haystack comparison is folded. Examples that
work: `順時針◎ → 顺时针◎`, `無聲鈴鹿 → 无声铃鹿`, `特別周 → 特别周`,
`不遺餘力 → 不遗余力`.

## Compact detail dialogs (schema 0.5.0, refined in 0.6.0)

- **Skill table:** `data/skills.json` now carries `display` facts joined from two public BWIKI SMW skill queries (`smw_skill_pages_raw.json`, `smw_skill_pages_details_raw.json`): rarity label, condition limit, icon colour, human-readable trigger/effect/duration/cooldown, total PT, and prerequisite/unlock skill names. Japanese prerequisite names are mapped back to canonical skill IDs; four Carnival-only rows missing from the wiki query fall back to em dashes.
- The skill dialog is a 14-row table matching the reference: 稀有度, 条件限制, 图标颜色, 技能描述, 触发代码, 触发条件, 技能类型, 技能数值, 持续时间, 冷却时间, 技能消耗PT, 共需技能PT, 前置技能, 可解锁技能. **评价分 and PT评价比 are excluded.** Technical codes, EXP/icon IDs, group IDs, raw rarity/category and evaluation rows are removed from the dialog. Prerequisite/unlock chips are clickable. Acquisition sources remain below the table.
- Canonical SC name/description/cost stay authoritative; wiki labels are display metadata and may use wiki wording. For example, 居中直线◎ shows prerequisite 居中直线○, unlock 锐脚一闪, cooldown 500, total PT 270.
- **Skill page / selector:** 清除筛选 sits on the left below the final property-button row and resets search, class, icon-family and all property filters.
- **Card selector:** default rarity **SSR** (185 cards), grouped by 速度 → 耐力 → 力量 → 毅力 → 智力 → 友人 → 团队, then ID. The title/instruction header is removed. **重置筛选** below the rarity/type buttons restores SSR + all types + empty search; **重置选择** in the footer clears pending card picks.
- **Uma detail:** only 可学习技能 remains. 固有 and 继承固有 are highlighted blocks with clickable skill links; other learnable skills follow. Learnable IDs outside the SC skill table get their wiki Chinese name (e.g. 星辉, 行云流水) without dead links. Costume, CV, birthday, height, rarity, taglines, biographies, growth rates and rarity-stat tables were removed from this dialog.
- Support-card dialog also drops raw command/card-kind/unique-effect IDs; its planner-relevant effects and clickable skills remain.

## Sorting, rarity skins and evolution rows (schema 0.6.0)

- **Card sorting:** both the support-card search page and the card selector sort by type **速度 → 耐力 → 力量 → 毅力 → 智力 → 友人 → 团队**, then rarity **SSR → SR → R**, then ID. Both default to the **SSR** filter (185 cards); reset/clear restores SSR. The support page's 清除筛选 and picker's 重置筛选 now reset to SSR rather than 全部.
- **Rarity skins:** prerequisite/unlock chips in the skill table and skill buttons in Uma details use the same background classes: `rarity-skin-white` (silver-lavender), `rarity-skin-gold`, `rarity-skin-evolved` (pink), `rarity-skin-unique` / `rarity-skin-inherited` (rainbow pastel). Skill detail reference data currently contains only white/gold prerequisite/unlock targets; pink/rainbow are exercised by Uma's evolved/unique skills.
- **Uma details:** every skill in 技能点可学习 is an icon+name button with its rarity background; the visible rank text is removed. Fixed/unique and inherited skins remain clickable. `trainees.json` now has `evolution_skills` joined from `skill_upgrade_description` (159 localized trainees, 338 references at Lv3/Lv5); they render in a separate pink 进化技能 row, not mixed into 技能点可学习.
- **Icons:** added the missing icon IDs `2010011` and `10052`; all 94 local skill icon PNGs now cover canonical skills plus trainee learnable/evolution references. Raw `icon_id=0` is resolved via the wiki-readable icon property.
- **Multi-select skill picker:** clicking a skill adds it and keeps the picker open so several skills can be chosen. Clicking an already-selected skill removes it; selecting a skill owned by another tier moves it. The footer shows the target-tier count and a 完成 button. Changes persist immediately and update the underlying tiers behind the dialog.

### Card rarity and type artwork

The reference artwork was matched to GameTora's public support-list icons (the saved list markup labels each type). Ten local PNGs now live in `web/assets/ui/`: rarity `SSR/SR/R` are 88×36 (GameTora `utx_txt_rarity_03/02/01.png`), and seven 70×70 training icons are `speed/stamina/power/guts/wisdom/friend/team` (`utx_ico_obtain_00..06.png`). Source URL, dimensions and SHA-256 are in `web/assets/ui_manifest.json`; `tools/fetch_ui_icons.py` refreshes them.

They visually replace the compact text badges on support-card tiles, card-selector tiles, rarity/type filter buttons, support-card dialog header/info cells, and acquisition card rows (both the skill dialog and recommender popup). Text remains only as accessible `alt`/`aria-label`/`title`, not as visible duplicate captions.

### Reduced selector filters and support-card table (schema 0.7.0)

- **Tier skill selector:** now offers exactly **18 icon filters** matching the reference strip and GameTora's skill filter list, plus the local special road icon `40012` shown in the reference: `10011, 10021, 10031, 10041, 10051, 10061, 40012, 20021, 20011, 20041, 20051, 20061, 20091, 30011, 30021, 30041, 30051, 30071` (representative raw IDs, one per family). The broader skill-search page keeps its 39-family filters.
- **Support-card dialog:** now uses the same green label/value table language as the skill table, with four planner-relevant rows only: 稀有度 (local badge icon), 训练类型 (local type icon), 事件技能 and 训练技能. The header keeps the card name and adds the local card portrait as its icon.
- Skill lists in the card dialog are compact icon chips with name and rarity background (white/gold/pink/rainbow classes). Clicking a known chip opens the skill table. Unresolved reference `202992` now also carries `rarity_class=white`, `icon_id=10011` from the raw definition, so it is styled and iconified without pretending it has a full skill detail page.
- Removed from the support dialog: Japanese name, visible card/skill IDs, 支援角色, training-bonus break tabs, Lv1–50 effect curves, unique-effect section, and the long source explanation. Canonical training-effect data remains available for future planner calculations.

### Popup icon fix, UMA portrait sources and 智能識辨

- **Icon sizing regression fixed:** the old rule `.obtain-card-row img` forced every image—including tiny rarity/type badges—to portrait dimensions 29×38 with `object-fit: cover`. It is now scoped to `.obtain-card-row .obtain-portrait`. Dedicated rules give `.mini-rarity-icon` height 18px with intrinsic aspect and `.mini-type-icon` 19×19px. The same acquisition markup is used in the recommender popup and the general skill dialog.
- **UMA source strip:** both featured and learnable sources render only as real local portraits. A portrait-less raw trainee record borrows the first local portrait for the same `chara_id` (for example raw record `102303` 琵琶晨光 uses `102301.png`); multiple raw records resolving to the same artwork are deduplicated. Records that still have no local portrait art are omitted from this portrait-only strip instead of showing initials. The full UMA detail still keeps its original fallback behaviour. Learnable rows keep only a small corner `R#` overlay. Names remain in `title`/`aria-label`, not visible captions. Labels such as “固有 · 最高” and “可学习 · 最高可得性” were removed. The recommender loads `uma_manifest.json` so this works on a direct visit to 養馬規劃 as well as from the skill dialog.
- **Planner toolbar:** the redundant page-level 養馬規劃 heading was removed (the first nav item keeps that name). A dedicated `.rec-toolbar` section groups the advanced-settings gear, weight summary, and concise status legend **未获得 / 配卡可覆盖 / 已满足**. The old helper sentence and the “目标技能 xx 项” table header/count were removed. Section 1's heading is now **目標技能** (no English “Tier List” suffix), and the smart button sits beside it rather than in the toolbar.
- **智能識辨 button:** immediately to the right of **目標技能** in that section heading; opens a dialog with one textarea each for **T0 / T1 / T2**. Each field accepts a pasted multi-line block; blank lines, bullets/number prefixes, tabs, ASCII semicolons/pipes and enumeration commas are split into candidate names.
- Matching uses the same Traditional→Simplified map plus case/whitespace and middle-dot/circle-width normalization. Exact normalized names win. If the known grade is omitted, the recognizer tries **○ first**, then ◎/×: `顺时针 → 顺时针○`, `春季优俊少女○ → itself`, `比赛的真谛·耐 → itself`. Traditional `逆時針○` also resolves. Same-name inherent/inherited pairs prefer the original inherent skill. Unknown lines are never silently dropped.
- Live preview shows the canonical colored skill chips recognized per tier and red “未识别” lines. **识别并加入 N 项** moves/adds all recognized skills to their respective fields, persists and redraws the tiers. If something remains unresolved the dialog stays open, clears the handled lines, keeps the unresolved text, and reports how many were added versus left.

### Compact skill-selector controls

Only the tier skill-selector modal gets a `.picker-modal` compact layout; the support-card picker and full skill-search page keep their original spacing.

- Header padding drops to 13px/12px, heading to 20px, subtitle to 11.5px; search input padding drops to 6px vertical with a 34px left icon inset.
- Class pills are 28px high with 11.5px text and 5px gaps. The 18 icon filters shrink to 31×31px (28px art) with 5px gaps.
- All 16 property pills now flow in **one `.picker-prop-cloud` flex-wrap container** rather than four separate full-width rows. Pills are 24px high, 11.25px text, 1px×8px padding, 4px gaps. Their approximate total width is ~787px, fitting the ~988px content width of a desktop modal in one row (they wrap gracefully on narrower screens). Each still carries its dimension in title/aria.
- Clear button and result count now share one compact `.picker-filter-footer` directly below the property cloud, with clear still first/left. Picker footer top padding and text were also slightly reduced.

### Site language and server

- The topbar now has two selects. **语言 / 網站語言** allows `简体中文` (default) and `繁體中文`. **服务器 / 遊戲伺服器** has exactly one option, `简体中文服`; attempted values fall back to `zh-CN`. Preferences persist in `localStorage` under `umaplanner.preferences.v1`.
- Choosing `zh-TW` changes UI chrome only: navigation, page headings, buttons, legends, settings/formula labels, placeholders and status text are converted to Traditional Chinese. `document.documentElement.lang` becomes `zh-Hant`. Switching back to `zh-CN` restores all tracked nodes from their original Simplified text.
- **Server language and UI language are independent.** With TC UI + SC server, skill names, card names, character names, descriptions, wiki table data, tier names and recommendation contribution chips all stay in Simplified Chinese. E.g. the heading becomes `戰馬配卡` with badge `可選`, but the skill remains `顺时针○` (not `順時針○`) and `全神贯注` stays unchanged. Dynamic DOM inserted while TC is active (new selector rows, cards, dialogs) is translated through a `MutationObserver`; exact loaded server names/descriptions and raw `.skill-info-table td` data cells are protected.
- Localization data is dependency-free: `web/s2t.js` is generated by `tools/build_s2t_map.py` from OpenCC Apache-2.0 `STCharacters`, `STPhrases` and `TWVariants` saved under `raw/opencc/` (with LICENSE). It contains 3,881 character mappings and a compact set of UI phrases, and applies conventional Taiwan forms such as `為`, `啟`, `裡`.
- Language/server switches do not alter search normalization: Traditional or Simplified queries still work in either UI language through the existing T2S search map.

## Browser verification

- HTTP assets served locally; all JSON loads return 200.
- `web/app.js` passes `node --check`.
- Fresh rebuild succeeds (schema **0.7.0**); all **33 Python tests pass**, including skill-property/display-fact assertions, rarity classes/evolution mappings, support-card skill presentation metadata, all 94 skill-icon assets, the 10 card UI icon assets, PNG integrity, T2S search mapping and S2T UI-localization/option constraints.
- Latest jsdom regression confirms: 養馬規劃 is first and default; 清除筛选 is left-below property buttons and resets; skill dialog has exactly the 14 requested rows with expected 居中直线◎ values and no evaluation/technical rows; card picker defaults SSR185 and is category sorted; filter reset returns SSR; selection reset works; Uma detail keeps/highlights only requested skill information.
- Schema 0.6 regression confirms: both card surfaces default SSR185 and order type then SSR/SR/R; prerequisite white and unlock gold classes; Uma own/inherited rainbow, six white + three gold learnable chips, no rank text, separate two-item pink evolution row; selector keeps modal open for 3 adds, toggles one off, persists, and 完成 closes it.
- Card-icon regression confirms local image badges in support tiles, both filter rows, card dialog, skill-acquisition rows and popup rows; old text-badge spans are gone; SSR default/reset and sorting/binomial checks still pass.
- Schema 0.7 regression confirms the selector has exactly 18 filters in screenshot order and the special road icon returns 大差距领跑; the support dialog has exactly four rows, icons/colored chips for all 11 skills on card 30002, gold chip styling on card 30001, clickable skill links, no visible JP names/IDs, and none of the removed sections or source note.
- Tier-row regression confirms opaque elevated picker footers on both selectors; × leftmost, separate 详情 button, name click toggles green without opening info, detail opens popup without toggling; rarity backgrounds and status-square indicators are CSS-separated; synthetic drag events move a green skill between tiers, persist it, and preserve its green status.
- Popup/smart regression confirms computed badge sizes 18px-auto / 19×19 vs portrait 29×38; three localized UMA sources on 逆时针○ are icon buttons with title-only names and rank overlays; the skill dialog uses the same icons. 智能識辨 exposes exactly three textareas, recognizes `顺时针 → 顺时针○` plus both exact sample lines, handles Traditional input, previews one unknown line while adding four recognized items, keeps the unknown text, moves 逆时针○ from T0 to T2, and persists the resulting T1/T2 lists.
- Portrait/toolbar regression confirms raw source `102303` 琵琶晨光 resolves to local `102301.png`; `准备突围` shows eight unique real portraits with no fallback initials or duplicates in popup and skill dialog. The dedicated toolbar holds smart button, gear, weight summary and exactly `未获得 / 配卡可覆盖 / 已满足`; page-level title, helper sentence, “目标技能 xx 项” and old header row are gone, while gear/smart dialogs still open.
- Section-3 regression confirms six shared-style empty slots and separate persisted `breedingDeck`. With the reference target set, new defaults event10%/hints2/weights2,.5,.25 produce raw68 → **32 unique-Uma suggestions**, top10 `30119,30085,20063,30183,30127,30141,30120,20040,30065,20012` at scores `0.262,0.250,0.226,0.222,0.155,0.153,0.121,0.101,0.091,0.080`. Weight total is2.75. Setting weights `0/2/1` still gives raw57 → unique32 with top `20040` at0.370. Suggestion clicks fill/toggle, seventh rejected, slot/manual picker/clear touch only `breedingDeck`.
- Gold-event math under the new defaults: event-only gold `全神贯注` has accessibility10%, T0 weight2, multiplier2 and contribution `2 × 2 × 0.10 = 0.400`; alone its normalized score is0.200 while its source popup still reports0.10 accessibility. Raising event chance scales both accessibility and contribution; the relative index may exceed1 and the formula documents the multiplier/decay model.
- Recommendation-detail regression confirms old aggregated `命中 T0…` text is gone. Card `20063` shows `T0 逆时针○ · 事件＋启发 · 启发池 8`; `30085` lists both `T0逆时针○` and `T2不遗余力` each with `启发 · 启发池 6`; `30120` shows event-only `T0逆时针○ · 事件 · 启发池 7` next to training-only `T1中距离直线○ · 启发 · 启发池 7`; `30043` shows `T2不遗余力 · 事件＋启发 · 启发池 9`. Gold-event target rows show pool 7 and pool 0 correctly, with `金事件×2` on the matching skill chip.
- Compact-selector computed-style regression confirms 13px/12px header padding, 20px title, 6px/34px compact search padding, 28px class pills, 31×31px icon filters, a single flex-wrap `.picker-prop-cloud` containing all 16 property buttons at 24px height/4px gaps, and one zero-margin clear+count footer before the tiles. Traditional search `後追直` still returns exactly 2 tiles; clear/class+property filtering, multi-select, and the shortened `找到 N 个技能 · 可连续选择` count still work.
- Rarity+dedupe regression confirms exactly three independent rarity toggles (no exclusive 全部 button), all active/aria-pressed by default. Raw scored → visible unique-character rows: all **68→32** (dedupe36), SSR **38→30** (dedupe8), SR **14→11** (dedupe3), R **16→16**, SSR+SR **52→32**, SSR+R **54→31**, SR+R **30→19**. Each visible list has distinct chara_id values, is renumbered from #1 and bars normalized to its top row. Filter is applied before dedupe: default-all 爱丽速子 keeps SR `20012` (removes SR/SSR/R alternatives such as `30101`, `10036`), while SSR-only exposes `30101` as that rarity's best 爱丽速子. All filters OFF shows notice + zero rows; selections survive filters. Summary includes `显示 n/68 · 已去重 k 张同赛马娘卡`.
- Ordered-drag regression confirms synthetic top-half/bottom-half drags reorder T0 from `200022,200512,200511,100011,100101111` to put `100101111` before `200022`, then `200512` after `100011`, preserving the green mark; self-drop is a no-op. Cross-tier drop before `201102` produces `T1=[200511,201102]`; dropping on tier background appends `200511` at the end.
- Status-square regression confirms row control order × / square / skill / 详情 / drag grip. The dedicated 15×15px square computes red `#c24a3e` with label 未获得, green `#239164` with 已满足 after name click, and blue `#2a74c3` with 配卡可覆盖 when planned card 30002 covers the target. Manual green overrides blue then returns to blue; removing coverage returns to red. All three states keep the row's neutral 1px `#d7d0c0` border and `outline:none`; square `role=img`, aria-label/title/data-status update in place, and draggable/rarity styling remain intact.
- Heading/control-placement regression confirms section aria-label and h2 are exactly `目標技能`, no old “目标技能 Tier List” wording remains, and `智能識辨` is the h2's immediate sibling in the heading group (not in `.rec-toolbar`), while gear/summary remain in the toolbar and smart still opens its three-field dialog. Every tier row has exactly five children in order × / status square / name / 详情 / single handle `⠿`; dragstart bubbling from that rightmost handle still marks the row draggable.
- Visual regression confirms the skill table computes to a **3px solid** dark-teal outline with darker dashed row separators. Selector tiles for white/gold/evolved/unique have four distinct computed gradient backgrounds; inherited shares rainbow. Assigning a white skill keeps its white gradient (ownership is an outline/badge only), and the thicker table border was verified in the opened skill detail.
- jsdom regression smoke test checks: default homepage = recommend with overview/events nav removed; 39 icon families; property filters (跟前 98, 跟前+中距离 7); removed page descriptions; traditional queries; clickable skill/card/Uma links; inline rarity/type icons; name opens info only and ✓ toggles green; card picker reset + six-card multi-select; red/blue coverage; binomial scores `0.56` (pool3, 2 hints), `0.37 → 0.69` when settings change; persistence.

- Green exclusion remains always-on and independent of coverage decay: a green skill contributes neither numerator nor denominator; toggling green immediately recomputes suggestions, and all-green state shows the explanatory notice with zero rows. Marking additional skills green while coverage decay is ON never restores them as targets.

- Language/server jsdom regression confirms defaults `zh-CN`, language options exactly `zh-CN,zh-TW`, server only one `zh-CN` option labelled 简体中文服, and `zh-TW` persists with `server:zh-CN`. TC changes nav/deck headings, buttons, legends (`未獲得 / 配卡可覆蓋 / 已滿足`), popup/settings text, skill-table headers (`觸發條件`, `持續時間`…), property pills (`長距離`, `最終直線`) and placeholder text, including newly rendered modal/tier DOM. Throughout, SC server data is unchanged: `顺时针○`, `全神贯注`, newly added `最后冲刺`, SC card names and the raw skill description cells remain Simplified. Switching back restores all tracked chrome, resets `document.documentElement.lang` to `zh-CN`, and preserves skill names. Python now also tests the generated S2T map and allowed select values (33 tests total).

- Same-Uma dedupe/conflict regression confirms default 68 raw cards become 32 rows with 32 distinct `chara_id`, top10 as documented. All rarity combinations retain unique characters with counts above. In the full card picker, choosing SSR `[Q≠0]爱丽速子` marks its SR/SSR/R alternatives `20012`, `20059`, `10036` as `.conflict`/`aria-disabled` with a 同一赛马娘 label; clicking one keeps draft count unchanged and shows a same-Uma warning. Other characters add normally; removing the winner clears conflicts and allows the alternative, which then conflicts with the removed card. For 種馬配卡, manually choosing R `10036` blocks suggestion SR `20012` with the same warning; removing `10036` allows `20012` to be added. A legacy saved state with `deck=[30101,20012,10036,30002,30076]` and `breedingDeck=[10036,20012,20059]` reloads as `[30101,30002]` and `[10036]` respectively.

- Coverage-options/deck-icon regression confirms all three controls default OFF and persist independently across route changes. Main30002 (SSR speed) and breeding30043 (SSR stamina) render correct rarity/type icons. With options OFF both decks leave baseline32 rows/scores unchanged. Hard blue exclusion alone:28 rows, W0.75, top20040/.370, no逆时针○ chips or contribution chips for it. With blue exclusion + decay80:28 rows, W0.692, top20040/.401, help `已覆盖1项` (excluded T0 not decay-counted), only remaining T2 gets a decay badge. Decay-only restores32/W2.532/covered2. Hard breeding exclusion + decay:26 rows, W2.34, top30119/.283, only T0 remains discounted. Both hard exclusions + decay:21 rows, W0.5, top20040/.556, help `已覆盖0项`, no decay badges. Turning decay OFF with both exclusions ON keeps21 rows/W0.5; turning all OFF restores baseline32 exactly. Re-enabling all three persists booleans and re-applies after leaving/returning to the route. Empty-state notice still includes exclusion/decay reasons.
- Latest layout/defaults regression confirms section order `战马配卡 → 目標技能 → 種馬配卡` with steps1/2/3. Tier CSS is a grid: default4 columns,3 at≤1100px,2 at≤760px, and label-above-grid at≤600px. Fresh settings persist version2 with event10, hints2, weights2/.5/.25, decayOFF/strength80. Fractional hints2.5 saves as numeric2.5, recalculates top30119 `.311` /30085 `.300`, and is restored2.5 on reopening settings; reset writes10/2/2,.5,.25, invalid negative hints are rejected. Legacy auto-saved defaults event20/hints2/weights1/.5/.25 migrate once to new defaults while legacy custom55%/4hints/weights3,.75,.1 are preserved and new decay defaults added.

- Optional-deck badge regression confirms the first section's aria-label is `战马配卡（可选）`, its heading group renders `战马配卡` immediately followed by one visible `.deck-optional-tag` reading `可选`, the selection count badge remains present, and the rest of the options/deck controls are unchanged.

- Minimal-header regression confirms `.breeding-suggest-head` reads only `推荐卡片`: `#breeding-score-summary` and the helper sentence are absent. No target/weight/green/exclusion/shown/dedup diagnostic text is rendered initially or after toggling coverage decay; recommendation rows, decay helper, controls and notices still render and recalculate normally.

- Site-icon regression confirms `web/index.html` links local PNG icons at `./assets/favicon-32.png` (32×32), `./assets/favicon-192.png` (192×192) and `./assets/apple-touch-icon.png` (180×180). All three are real RGBA PNGs derived from the supplied 500×500 artwork with LANCZOS resizing and are served from the same `web/assets/` tree as the other local assets.

- Banner regression confirms `.brand-mark` is now an `img` pointing to the local `assets/favicon-192.png` artwork (42×42 desktop, 35×35 mobile), with no old text `U` mark. `.brand-text` contains only the `Duramente - Uma Planner` strong name; the 数据浏览器 · 简体中文 small subtitle and its CSS rule are removed. Component checks confirm the image loads as a real 192×192 RGBA PNG and the favicon/favicon links remain intact.

- Banner-theme regression confirms `.topbar` uses the near-black/deep-burgundy linear gradient with crimson and warm-gold radial accents, a thin warm-gold bottom border and dark red shadow; inactive nav links use warm ivory-rose, the active tab uses a crimson/gold treatment, and language/server select borders and labels use matching rose/gold tones. The artwork `.brand-mark` keeps its size and warm dark shadow.
- Publishing-readiness check confirms `.github/workflows/pages.yml` triggers on `main`/manual dispatch, guards the deploy job with `if: ${{ !github.event.repository.private }}` so a private upload does not attempt to publish, has only `contents:read`, `pages:write`, `id-token:write`, and runs checkout → assemble `_site/web` + `_site/data` + root redirect → configure-pages → upload-pages-artifact → deploy-pages in the `github-pages` environment. Artifact inputs total about 50.5 MB (web 40.3 MB, data 10.2 MB).

## Planned next section (not implemented yet)

- **Section 4 — PT budget:** sum base PT for selected/learned skills with a manual discount amount. Canonical `skills.json` has `pt` as integer or `null`; 559 SC skills are unresolved and must stay explicitly unknown rather than counted as zero.

## Data rules

1. Keep raw snapshots immutable; every derived value must be reproducible.
2. Parse the complete Lua source, not regex-matched fragments. No silent drops.
3. Never label guessed values as game facts. Unknown is `null`, not a made-up code.
4. Keep facts separate from translations so Japanese can be added later.
5. Report missing / unreleased content honestly; never fill gaps with guesses.
