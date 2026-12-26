# Seasons: checkpoint for a clean session

Read this first, then only what the next step needs. Branch `content/seasons-77`, draft PR #443 (base `content/constructors-187`). No merge, no deploy, no driver articles (Codex).

## State, 2026-12-26

**All 77 seasons, 1950-2026, are written in English and Ukrainian and passed both checks** (`SEASONS_77.csv`: 77 `EDITORIAL_READY`). Do not reopen a season without a concrete reason. Totals, costs and corrections: [PACKAGE_2026-12.md](PACKAGE_2026-12.md). Open questions: `OPEN_QUESTIONS.csv`.

## Next

1. The owner decides on the pilot in [PLAN_1172.md](../races/PLAN_1172.md): 1976, 1994 and 2021, 54 races. Nothing for races is built yet.
2. After the encyclopedia is filled: one compact literary reading of 1950-2009 and 2021 (written before the native-language standard), without new research.
3. 2026: the article follows F1DB v2026.23.0, the site tables v2026.17.0; the page says so. When the site moves to the fuller release, the note goes away and the figures are compared once.

## If a season has to change

Edit the sentence in `dossiers/<year>.json`; it loses its verdict and the season leaves the page until it is checked again: `checkpack <year>` and `accept` by a checker who did not write it, or `sensitive pack seasons --keys=<file>` and `sensitive accept` for a sensitive one. Then `zsh .grid-atlas/seasons/save.sh "<subject>"`: ingest, matrix, race facts, tests, commit, push. Nobody edits a checker's answer. Next checker names: `season-checker-20`, `season-sensitive-16`.

Local only (git-ignored, `.grid-atlas/`): packs, page texts, notes, role steps (`WRITER.md`, `EDITOR.md`, `CHECKER.md`, `sens/STEPS.md`) and helper scripts. Fetch with `SOURCE_FETCH_UA='source-check/0.1'`.
