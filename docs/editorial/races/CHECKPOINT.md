# Races: checkpoint for a clean session

Branch `content/races-pilot-54`, draft PR with base `content/seasons-77` (PR #443). No merge, no deploy, no driver articles (Codex).

## State

<!-- state -->
| Decade | Races with facts | Ready | In work | Not written |
|---|---|---|---|---|
| 1950s | 84 | 84 | 0 | 0 |
| 1960s | 100 | 100 | 0 | 0 |
| 1970s | 144 | 124 | 20 | 0 |
| 1980s | 156 | 0 | 14 | 142 |
| 1990s | 80 | 16 | 0 | 64 |
| 2020s | 22 | 22 | 0 | 0 |

**346 of 1,172 ready.** Written but not through every check: 1978 (5); 1979 (15); 1980 (14).
<!-- /state -->

Done and published in the bundles: the pilot (1976, 1994, 2021) 1950-1959 and 1960-1969, through all checks. Branches are stacked: `content/races-pilot-54` (PR #444), `content/races-1950s` (PR #445), `content/races-1960s`, `content/races-1970s`. What is written but not checked shows in `RACES.csv` as `blocked`.

## For the next season of races

1. Facts: `python3 -I scripts/build-race-facts.py .grid-atlas/f1db/v2026.23.0-splitted.zip v2026.23.0 <year>...`; give every race a tier in `tiers.json`.
2. Scout by `.grid-atlas/races/SCOUT.md`, then `python3 .grid-atlas/races/merge.py`; packs: `content-factory.mjs pack <race> > .grid-atlas/races/x-<race>.txt`.
3. Writer, literary editor, checker: `WRITER.md`, `EDITOR.md`, `CHECKER.md` in the same directory, one tier for each agent, two or three agents at a time.
4. Second check: `python3 .grid-atlas/races/sens.py <name> <race>...`, then `.grid-atlas/sens/STEPS.md`. Nobody edits a checker's answer.
5. `python3 scripts/ingest-race-content.py`, `matrix races > docs/editorial/races/RACES.csv`, the ingest again, tests, page check.

Reports of the time: `python3 .grid-atlas/races/msfind.py <first> <last>` finds Motor Sport race reports in the publisher's sitemap, `refetch.sh` stores them slowly, `autosrc.py` and `merge.py` put them on their races, `packs.py` builds the packs. No scout is needed where a race has such a report.

Sentences that a second checker rewrote: `confirm.py <name>` prints them for the next checker. Costs: `cost2.py '<regex of agent descriptions>'`.
