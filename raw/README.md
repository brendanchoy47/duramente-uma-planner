# Raw snapshots

## `legacy-import/modules/`

Copied on 2026-12-23 from `UmaTools-old/modules/` (itself copied from the old
local project). These are **unverified inputs**, not fresh official data:

- upstream wiki revision/date was not recorded by the old project;
- file names, envelope keys and SHA-256 hashes are recorded in
  `../reports/audit.json`;
- raw files are never edited. Fixes happen in the parser or in new snapshots;
- `modules_skill_set.json` is malformed and quarantined; the clean
  `modules_uma.json::sg` copy is used instead.

Fresh BWIKI snapshots, when fetched, go in a new versioned folder with
source URL, fetch timestamp and content hash.
