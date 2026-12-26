# Races: checkpoint for a clean session

Branch `content/races-pilot-54`, stacked on `content/seasons-77` (PR #443). No PR yet, no merge, no deploy, no driver articles.

## State, 2026-12-26

Pilot approved by the owner: 1976, 1994, 2021, 54 races, short notes of 80-150 words allowed. All 54 are written, edited and through the first check. Tier C (12) is finished. The last second check (agent `race-sensitive-3`: packs `.grid-atlas/sens/rB1.txt`, 37 items of tier B, and `rN.txt`, 18 open items of tier A) was running when the usage limit came.

## Next

1. See what is still open: `node scripts/content-factory.mjs matrix races` (status `blocked`). If `rB1.out.txt` or `rN.out.txt` is missing or not accepted, give that pack to a new second checker by `.grid-atlas/sens/STEPS.md`; never edit a checker's answer.
2. `python3 scripts/ingest-race-content.py`, `matrix races > docs/editorial/races/RACES.csv`, `node --test tests/*.test.mjs`, python tests, lint, typecheck, `pnpm check`, `check:docs`, build, page check of all 54 stories in two languages and two widths.
3. Costs by tier: `python3 .grid-atlas/races/cost.py`. Before the last second check, output tokens a race: A 12,311, B 6,574, C 4,493.
4. Report to the owner: links to stories of each tier, costs, forecast for the other 1,118 races; draft PR with base `content/seasons-77`. Update `PLAN_1172.md`.

Lessons: a second-check pack now prefers the race's own pages; headlines must not be `Place: phrase`; two or three agents at a time, one tier each.
