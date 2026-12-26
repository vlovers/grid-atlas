# Races: checkpoint for a clean session

Branch `content/races-pilot-54`, draft PR with base `content/seasons-77` (PR #443). No merge, no deploy, no driver articles (Codex).

## State, 2026-12-26

The pilot, 54 races of 1976, 1994 and 2021, is written in both languages and through both checks (`RACES.csv`: 54 `EDITORIAL_READY`). Costs, forecast and lessons: [PILOT_2026-12.md](PILOT_2026-12.md). The other 1,118 races wait for the owner's decision.

## For the next season of races

1. Facts: `python3 -I scripts/build-race-facts.py .grid-atlas/f1db/v2026.23.0-splitted.zip v2026.23.0 <year>...`; give every race a tier in `tiers.json`.
2. Scout by `.grid-atlas/races/SCOUT.md`, then `python3 .grid-atlas/races/merge.py`; packs: `content-factory.mjs pack <race> > .grid-atlas/races/x-<race>.txt`.
3. Writer, literary editor, checker: `WRITER.md`, `EDITOR.md`, `CHECKER.md` in the same directory, one tier for each agent, two or three agents at a time.
4. Second check: `python3 .grid-atlas/races/sens.py <name> <race>...`, then `.grid-atlas/sens/STEPS.md`. Nobody edits a checker's answer.
5. `python3 scripts/ingest-race-content.py`, `matrix races > docs/editorial/races/RACES.csv`, the ingest again, tests, page check.

Next checker names: `race-checker-4`, `race-sensitive-4`.
