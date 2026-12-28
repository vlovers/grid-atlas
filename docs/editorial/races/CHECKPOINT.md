# Races: checkpoint for a clean session

All 1,172 stories are ready; the work moved on to the corner reference in `content/circuit-corners` (see `docs/editorial/circuit-corners/PLAN.md`). Draft PRs are stacked on `content/seasons-77` (PR #443). No merge, no deploy, no driver articles (Codex).

## State

<!-- state -->
| Decade | Races with facts | Ready | In work | Not written |
|---|---|---|---|---|
| 1950s | 84 | 84 | 0 | 0 |
| 1960s | 100 | 100 | 0 | 0 |
| 1970s | 144 | 144 | 0 | 0 |
| 1980s | 156 | 156 | 0 | 0 |
| 1990s | 162 | 162 | 0 | 0 |
| 2000s | 174 | 174 | 0 | 0 |
| 2010s | 198 | 198 | 0 | 0 |
| 2020s | 154 | 154 | 0 | 0 |

**1172 of 1,172 ready.** Written but not through every check: none.
<!-- /state -->

Branches, each based on the one before: `content/races-pilot-54` (PR #444), `content/races-1950s` (PR #445), `content/races-1960s` (PR #446), `content/races-1970s` (PR #447), `content/races-1980s` (PR #448), `content/races-1990s` (PR #449; also holds 2000 and first drafts of 2001-2002), `content/races-2000s` (PR #450; also holds 2010 and a draft of 2011), `content/races-2010s` (PR #451), `content/races-2020s` (PR #452). The table above is written by `.grid-atlas/races/save.sh`.

## For the next season of races

1. Facts are complete: 1950-2025 from F1DB v2026.17.0 (the release the site is pinned to), 2026 from v2026.23.0, one file each in `archive/`. Until 2026-12-28 the first file wrongly bore the name v2026.23.0; its content never changed. To rebuild: `python3 -I scripts/build-race-facts.py <f1db-json-splitted.zip> <release> <year>...`; compare the archive's sha256 with the one on the release page; give every race a tier in `tiers.json`.
2. Scout by `.grid-atlas/races/SCOUT.md`, then `python3 .grid-atlas/races/merge.py`; packs: `content-factory.mjs pack <race> > .grid-atlas/races/x-<race>.txt`.
3. Writer, literary editor, checker: `WRITER.md`, `EDITOR.md`, `CHECKER.md` in the same directory, one tier for each agent, two or three agents at a time.
4. Second check: `python3 .grid-atlas/races/sens.py <name> <race>...`, then `.grid-atlas/sens/STEPS.md`. Nobody edits a checker's answer.
5. `zsh .grid-atlas/races/save.sh "<subject>"` after every season: bundles, `RACES.csv`, this table, publication tests, commit, push. After a decade also the full tests, the build and `node .grid-atlas/races/pages.mjs none 1970-1979`.
6. `close.py <race>...` finds sentences too close to a source; `num.py` numbers that differ between the languages.

Reports of the time: `python3 .grid-atlas/races/msfind.py <first> <last>` finds Motor Sport race reports in the publisher's sitemap, `refetch.sh` stores them slowly, `autosrc.py` and `merge.py` put them on their races, `packs.py` builds the packs. No scout is needed where a race has such a report.

Sentences that a second checker rewrote: `confirm.py <name>` prints them for the next checker. Costs: `cost2.py '<regex of agent descriptions>'`.
