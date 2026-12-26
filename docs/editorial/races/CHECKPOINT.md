# Races: checkpoint for a clean session

Work branch now: `content/races-1970s` (1970s and the start of the 1980s). Draft PRs are stacked on `content/seasons-77` (PR #443). No merge, no deploy, no driver articles (Codex).

## State

<!-- state -->
| Decade | Races with facts | Ready | In work | Not written |
|---|---|---|---|---|
| 1950s | 84 | 74 | 10 | 0 |
| 1960s | 100 | 93 | 7 | 0 |
| 1970s | 144 | 126 | 18 | 0 |
| 1980s | 156 | 0 | 14 | 142 |
| 1990s | 80 | 12 | 4 | 64 |
| 2020s | 22 | 22 | 0 | 0 |

**327 of 1,172 ready.** Written but not through every check: 1950 (1); 1951 (1); 1952 (1); 1953 (2); 1954 (1); 1956 (1); 1957 (1); 1958 (2); 1960 (2); 1963 (1); 1965 (1); 1966 (1); 1968 (1); 1969 (1); 1970 (1); 1971 (1); 1972 (2); 1974 (2); 1976 (1); 1977 (4); 1978 (1); 1979 (6); 1980 (14); 1994 (4).
<!-- /state -->

Branches, each based on the one before: `content/races-pilot-54` (PR #444), `content/races-1950s` (PR #445), `content/races-1960s` (PR #446), `content/races-1970s`. The table above is written by `.grid-atlas/races/save.sh`.

## For the next season of races

1. Facts: `python3 -I scripts/build-race-facts.py .grid-atlas/f1db/v2026.23.0-splitted.zip v2026.23.0 <year>...`; give every race a tier in `tiers.json`.
2. Scout by `.grid-atlas/races/SCOUT.md`, then `python3 .grid-atlas/races/merge.py`; packs: `content-factory.mjs pack <race> > .grid-atlas/races/x-<race>.txt`.
3. Writer, literary editor, checker: `WRITER.md`, `EDITOR.md`, `CHECKER.md` in the same directory, one tier for each agent, two or three agents at a time.
4. Second check: `python3 .grid-atlas/races/sens.py <name> <race>...`, then `.grid-atlas/sens/STEPS.md`. Nobody edits a checker's answer.
5. `zsh .grid-atlas/races/save.sh "<subject>"` after every season: bundles, `RACES.csv`, this table, publication tests, commit, push. After a decade also the full tests, the build and `node .grid-atlas/races/pages.mjs none 1970-1979`.
6. `close.py <race>...` finds sentences too close to a source; `num.py` numbers that differ between the languages.

Reports of the time: `python3 .grid-atlas/races/msfind.py <first> <last>` finds Motor Sport race reports in the publisher's sitemap, `refetch.sh` stores them slowly, `autosrc.py` and `merge.py` put them on their races, `packs.py` builds the packs. No scout is needed where a race has such a report.

Sentences that a second checker rewrote: `confirm.py <name>` prints them for the next checker. Costs: `cost2.py '<regex of agent descriptions>'`.
