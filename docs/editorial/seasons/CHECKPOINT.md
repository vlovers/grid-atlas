# Seasons: checkpoint for a clean session

Read this first, then only what the next step needs. Do not reread finished seasons. Branch `content/seasons-77`, draft PR #443 (base `content/constructors-187`). No merge, no deploy, no driver articles (Codex), no race articles before all 77 seasons are done.

## State, 2026-12-26

| Seasons | State |
|---|---|
| 1950-2009, 2021 (61) | done, both checks; do not touch without a concrete reason |
| 2010 | written, claim-checked; sensitive check open |
| 2011-2017 | written; literary edit, claim check, sensitive check open |
| 2018, 2019 | written; literary edit and both checks open |
| 2020 | pack ready, not written |
| 2022, 2023, 2026 | sources collected, not packed |
| 2024, 2025 | sources not collected |

`node scripts/content-factory.mjs matrix seasons` shows the live state.

## Order of work for a season

1. Scout: `.grid-atlas/season-sources-<n>.json`, merged into `.grid-atlas/season-sources.json`; notes `.grid-atlas/seasons/scout-<n>.txt`.
2. `pack --cap=85000 <year>` to `p<year>.txt`; writer (`WRITER.md`) writes `w<year>.txt` and builds.
3. Literary editor (`EDITOR.md`), then the first checker (`CHECKER.md`; `checkpack`, `accept <file> <name>`), then the second checker of sensitive sentences (`.grid-atlas/sens/STEPS.md`, `CHECK.md`; pack with `sens.py`). Four different roles; nobody checks their own text, and nobody edits a checker's answer.
4. `zsh .grid-atlas/seasons/save.sh "<subject>"`: ingest, matrix, race facts, tests, commit, push.

Never run `build` or `fixref.py` for a season that is being checked. A changed sentence loses its verdict. Next checker names: `season-checker-17`, `season-sensitive-13`.

Local only (git-ignored, `.grid-atlas/`): packs, page texts, notes and helper scripts. Fetch with `SOURCE_FETCH_UA='source-check/0.1'`.

## Notes

- 2026 uses F1DB v2026.23.0; everything else the pinned v2026.17.0.
- Open questions: `OPEN_QUESTIONS.csv`. Package report and token costs: `PACKAGE_2026-12.md`.
- After the last season: full tests, lint, typecheck, build, page check of all 77 in both languages, PR description, then the plan for the 1172 race stories.
