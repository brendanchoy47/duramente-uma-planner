# Data audit — legacy raw module import

Generated: 2026-12-23T10:26:40+00:00

> These files were copied from the old `UmaTools-old/modules` folder. They are
> **unverified snapshots** from BWIKI modules; the wiki revision/date was not recorded
> and release status on the live SC server is not proven by these files.

## 1. Raw inventory (strict parser)

| File | Envelope key | Parsed tables (rows) |
|---|---|---|
| `module_cn_skill_info.json` | `sk_base` | `skill_data` (1268) |
| `module_cn_skill_info.json` | `sk_base2` | `skill_data` (926) |
| `module_cn_skill_info.json` | `sk_cn` | `skill_data` (1289), `text_data_47` (1289), `text_data_48` (1289) |
| `module_cn_skill_info.json` | `evo` | `skill_upgrade_description` (338), `skill_upgrade_condition` (998), `text_data_290` (998) |
| `module_事件数据库2.json` | `事件数据库2` | `single_mode_story_data` (6257) |
| `module_事件简中.json` | `事件简中` | `text_data_181` (14247) |
| `module_技能组.json` | `技能组` | `skill_set` (841), `text_data_48` (2194) |
| `module_换装.json` | `换装` | `cloth` (127) |
| `module_简中别称.json` | `简中别称` | `nickname` (300), `text_data_130` (300), `text_data_131` (300) |
| `module_训练.json` | `训练` | `single_mode_training_effect` (830) |
| `module_进化条件.json` | `进化条件` | `text_cn_290` (881) |
| `modules_card.json` | `db_base` | `available_skill_set` (1902), `single_mode_route_race` (1844), `single_mode_program` (1118), `single_mode_race_group` (1112), `single_mode_skill_need_point` (1179), `single_mode_scout_chara` (535), `card_rarity_data` (841), `card_data` (272) |
| `modules_card.json` | `eff` | `support_card_data` (362), `support_card_effect_table` (3120), `support_card_unique_effect` (258) |
| `modules_skill_set.json` | `sg` | **FAILED:** unescaped newline in quoted string at line 848 |
| `modules_text.json` | `db_cn` | `text_data_28` (2161), `text_data_29` (2156), `text_data_5` (161), `text_data_6` (126), `text_data_7` (126), `text_data_9` (93), `text_data_158` (93), `text_data_157` (109), `text_data_75` (362), `text_data_88` (362), `text_data_163` (111), `text_data_144` (112) |
| `modules_uma.json` | `sg` | `skill_set` (841), `text_data_48` (2194) |

`modules_skill_set.json` fails strict parsing (an unescaped newline inside a quoted value).
Its two apparent copies, `modules_uma.json::sg` and `module_技能组.json::技能组`, parse to the same 841-row skill set.
The broken file is quarantined and not used.

## 2. Skills and names

- Raw skill definitions: `sk_base` **1268**, `sk_base2` **926**, `sk_cn.skill_data` **1289**; union **2194** distinct IDs.
- `sk_cn.skill_data` is a subset of the union (yes); it contains 772/1268 of `sk_base` and 517/926 of `sk_base2`.
- Localised names 1289 and descriptions 1289; their keys equal the `sk_cn.skill_data` IDs. Union coverage: **1289/2194**.
- `sk_base` IDs with a CN name: **772/1268**; without: **496**.
- Empty CN names: 0.
- On the 772 IDs present in both `sk_base` and `sk_cn.skill_data`, **53 rows differ** in at least one field. SC must use the SC snapshot for mechanics, not `sk_base`.
- `unique_skill_id_1` is nonzero for 0 `sk_base`, 273 `sk_base2`, 159 `sk_cn` rows. It never points to itself in `sk_cn`; e.g. [{'id': '900011', 'unique_skill_id_1': '100011', 'category': '5'}, {'id': '900021', 'unique_skill_id_1': '100021', 'category': '5'}, {'id': '900031', 'unique_skill_id_1': '100031', 'category': '5'}, {'id': '900041', 'unique_skill_id_1': '100041', 'category': '5'}, {'id': '900051', 'unique_skill_id_1': '100051', 'category': '5'}]. It is not a `chara_id` field.
- CN rows by raw `rarity/category` code: 1/0: 150, 1/1: 29, 1/101: 6, 1/2: 72, 1/3: 65, 1/4: 83, 1/5: 159, 2/0: 18, 2/1: 19, 2/2: 60, 2/3: 53, 2/4: 48, 3/5: 20, 4/5: 20, 5/5: 142, 6/0: 14, 6/1: 31, 6/2: 117, 6/3: 116, 6/4: 67.

## 3. Requirement coverage

| Requirement | Verdict | Evidence |
|---|---|---|
| 1. Every skill name | **Partial** | Complete CN names for 1289 `sk_cn` skills only. Union has 2194 definitions; 905 have no CN name in this snapshot. |
| 2–3. Character card → skills | **Partial, needs interpretation** | `skill_set` has 841 rows, exactly **one** non-zero skill ref each (292 distinct), 113 of which lack CN text. This is not a list of every learnable skill. |
| 2–3. Character learnable skills | **Available in raw, not in old output** | `available_skill_set`: 1902 rows, 270 sets, 582 distinct skills; 200 referenced skills are absent from `sk_cn`. |
| 2–3. Support card → skills | **Missing** | 362 support cards; 105 distinct `skill_set_id` values, **0 found** in the 841-row `skill_set`. Old output has non-empty skills for 0 cards. |
| Support training/unique effects | **Raw present, unexplained codes** | 3120 effect rows for 362 cards (25 numeric types), plus 258 unique-effect rows. |
| 4. Scenario skills | **Missing** | No scenario-skill table in the imported raw modules. |
| 5. Costume skills | **Partial / logic unproven** | Relation exists only through `card_rarity_data.skill_set` → `skill_set` (one ref per rarity row). Old output has `own_unique` empty for all 841 rows. |
| 6. PT cost per skill | **Partial** | 1179 cost rows, all IDs belong to the skill union. CN: 730/1289 have a cost, **559 missing**. |

### PT cost detail

- Cost range 0–360; zero-cost rows 9; negative 0. `solvable_type` values: {'0': 1170, '1': 9}.
- CN rows **with** cost by `rarity/category`: 1/0: 134, 1/1: 27, 1/2: 72, 1/3: 63, 1/4: 83, 1/5: 159, 2/0: 16, 2/1: 19, 2/2: 60, 2/3: 51, 2/4: 46.
- CN rows **without** cost by `rarity/category`: 1/0: 16, 1/1: 2, 1/101: 6, 1/3: 2, 2/0: 2, 2/3: 2, 2/4: 2, 3/5: 20, 4/5: 20, 5/5: 142, 6/0: 14, 6/1: 31, 6/2: 117, 6/3: 116, 6/4: 67.
- Missing cost is not automatically 'free': several low-rarity categories are affected. Do not display 0 or invent a price for them.

### Support card raw codes

- `rarity`: {'1': 104, '2': 73, '3': 185}
- `support_card_type`: {'1': 344, '2': 14, '3': 4}
- `command_id`: {'0': 18, '101': 77, '102': 68, '103': 71, '105': 65, '106': 63}
- `command_type`: {'0': 15, '1': 347}
- These numeric fields are recorded as-is. In particular, `support_card_type` is mostly `1`; do not label it as speed/stamina until the code meanings are verified.

### Character card joins

- `card_data`: 272 base characters/costumes; `card_rarity_data`: 841 rarity rows across 270 base IDs.
- Rarity rows with missing base card: 0; with `skill_set` missing from `skill_set`: 0.
- Skill references per set distribution: {'1': 841}; levels: {'1': 279, '2': 292, '3': 270}; duplicate refs inside a set: 0.
- Referenced skills missing from the full skill union: 0; not CN-localised: 113.

## 4. Other raw tables (present, not yet integrated)

- Story/event definitions: 6257 rows (['story_id', 'short_story_id', 'card_id', 'card_chara_id', 'support_card_id', 'support_chara_id']).
- Event localised text: 14247 rows (['index', 'text']).
- Training effects: 830 rows.
- Costume cloth mapping: 127 rows, 17 cloth IDs found in `text_data_5`; character names: 126.

## 5. What the old generated outputs actually contain

Checked read-only in `../UmaTools-old/data` (not used by the new project):

| File | Entries | Finding |
|---|---|---|
| `skills.json` | 1268 | 496 names are `?`; 909 have PT; only **571** have both a real name and a PT cost. |
| `support_cards.json` | 362 | **0** cards have any skill; `skills` is `[]` for all. |
| `cards.json` | 841 | every row is sourced from `sk_base` only; skills list length is exactly 1 for all; `own_unique` is empty for all 841. |
| `horses.json` | 135 | `intro` is empty for all 135; tagline present for 101. |

Conclusion: the old outputs are stale/partial and cannot seed the new database. Raw snapshots remain useful as leads.
