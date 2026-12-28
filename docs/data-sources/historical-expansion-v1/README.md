# Historical Data Expansion V1 — measured delivery

Tracking: [#434](https://github.com/vlovers/grid-atlas/issues/434). Started from
`origin/main` **8df2c2194a9fa62459e9f52896bba01494e8c678**, checked 15 December 2026.
The original checkout's unrelated files were preserved; implementation and agents
used separate worktrees. Open operations #431, design #430 and editorial
#413/#422–424 were inspected and left untouched.

## Outcome and acceptance boundaries

Implemented: exhaustive source coverage, canonical technical identities, temporal
entrant associations, race-session storage, primary technical research, checksum
validation and reproducible integrity tests. The existing import wrapper performs
the new imports in dependency order. No biographies, editorial manuscripts,
design, image assets or production infrastructure changed. Research assertions
have no approval flag or public read route.

This is **not completion of every historical research goal**. In particular,
100 fully enriched historically significant cars, event-specific chassis/engine
fitment, primary scoring-rule definitions, lap-by-lap timing, categorized official
circuit records and new public technical catalogue/API remain outstanding in
[#436](https://github.com/vlovers/grid-atlas/issues/436). Unknowns remain unknown.

## Coverage before and after

The official pinned split archive contains **47 collections, 247,570 source rows,
690 top-level collection/field pairs and 3,906,655 populated source cells**.
Nested array/object values are also measured, with observed-element denominators.

| Measure | Main before | V1 after |
| --- | ---: | ---: |
| Drivers / constructors / entrants | 917 / 187 / 830 | unchanged |
| Circuits / layouts / race-specific circuit facts | 78 / 160 / 1,172 | unchanged |
| Seasons / calendar races / race result rows | 77 / 1,172 / 27,665 | unchanged |
| Canonical chassis | 0 | 1,153 |
| Engine models | 0 | 424 |
| Engine / tyre manufacturers | 0 / 0 | 78 / 9 |
| Seasonal technical associations | 0 | 6,274 |
| Result manufacturer / tyre associations | 0 | 27,665 |
| Session and full result-detail snapshots | 0 | 220,375 |
| Primary technical research assertions | 0 | 39 (33 values, 6 explicit unknowns) |
| Research cards with seasonal evidence | 0 | 100 |
| Public schema columns | 254 | 307 (+53 in five new tables) |
| Declared normalized collection/field support | 74 | 171 (+97) |
| Populated cells covered by that support declaration | 352,871 | 1,183,052 |
| Populated cells retained in new source JSON snapshots | not measured | 3,701,313 |

The last three measures are **implementation support / raw retention**, not
website completeness. Raw and normalized values overlap and must not be added.
`name` retained only in JSON is not counted again when `fullName` becomes the
normalized display name. No source-availability gain is claimed: V1 preserves
more of the same pinned source. New canonical technical identities total **1,664**.
Association/snapshot rows are not new people, teams, races or historical facts.

Evidence: [coverage.json](coverage.json), [storage-before.json](storage-before.json),
[storage-after.json](storage-after.json), [expanded-fields.json](expanded-fields.json)
and [retained-fields.json](retained-fields.json). Before/after storage was measured
on a **populated main database upgraded from migrations 0001–0017 to 0019**,
then fully reimported twice. Existing archive counts were preserved.

The complete per-record/per-field matrix is
[entity-matrix.jsonl.gz](entity-matrix.jsonl.gz). Each line identifies a source
record and records missing/null/empty/zero/false/true/value states, including
nested paths. Digests, pin and upstream release evidence are in
[source-manifest.json](source-manifest.json). The uncompressed SHA-256 is
`63b48678ebff82684a5f75217cfa9561f31f5c6c76f5ef93d68552622a91e6f5`.
Regeneration: [coverage contract](coverage-contract.md).

## Technical catalogue and the first 100

[Full canonical dataset](../../../data/technical-catalog/f1db-v2026.17.0.json)
retains original IDs, names, nullable source engine capacity (litres), architecture,
aspiration, exact source locators/hashes and observed seasonal years. Manufacturer
and constructor references are resolved through canonical identities.

F1DB race results identify **engine manufacturer and tyre manufacturer**, but not
the chassis or engine model. Model associations exist at **season/entrant/
constructor/engine-manufacturer** granularity. V1 stores these separately; exact
race chassis/model columns remain NULL. Co-entrant drivers, engines and tyres
are candidates at the same seasonal granularity, not evidence that every possible
combination raced. No model wins, poles, podiums, debut or lineage are inferred.
Reported starts/entries and shared-car records retain their source semantics.

[100 research cards](../../../data/technical-research/priority100.json) use four
primary-source anchors plus decade-diverse selection, prioritized within each
decade by association with champion-constructor seasons. This is a transparent
research selection aid, not an independently approved historical significance
ranking or proof that each chassis won a championship. The older catalogue's
separate season-count heuristic is also labeled as such; it includes Indy entries.
All unresolved requested specification/statistical fields are explicitly null.

Rebuild the 100 cards:

```sh
python3 scripts/build_technical_research_queue.py \
  --archive "$ARCHIVE" --checksums "$CHECKSUMS" \
  --output data/technical-research/priority100.json
```

[Honda pilot](../../../data/technical-research/honda-pilot.json): 39 assertions for
Honda RA272, McLaren MP4/4, MP4/5 and MP4/6 and their four corresponding engines.
Each assertion binds exact subject, property, variant, year interval, value/null,
unit, measurement conditions, locator, retrieval date and factual-extraction hash.
Evidence hashes cover the **included extraction**, not remote HTML bytes: pages
were inspected with the web reader; direct HTML retrieval returned HTTP 403.
Facts are staged research, not editorial approval or a license to copy imagery.

Primary sources, inspected 15 December 2026:

- [Honda RA272](https://global.honda/en/F1/machine/1965_HondaRA272/)
- [Honda / McLaren MP4/4](https://global.honda/en/F1/machine/1988_McLarenHondaMP44/)
- [Honda / McLaren MP4/5](https://global.honda/en/F1/machine/1989_McLarenHondaMP45/)
- [Honda / McLaren MP4/6](https://global.honda/en/F1/machine/1991_McLarenHondaMP46/)

Do not normalize ambiguous `hp` to PS/bhp. RA121E's table output is a **lower
bound at a stated rpm**, not an exact maximum. RA272E weight includes its gearbox.
Exhibit/table mass does not establish fuel/fluids configuration or every event's
version. Undisclosed dimensions are NULL. Honda table and McLaren narrative power
figures vary; no single universal maximum is manufactured from them.

## Race and circuit depth

Nineteen source collections now retain full payloads: historical qualifying
formats/pre-qualifying, grids, sprint qualifying/grid/results, fastest laps,
pit stops, practice/warm-up, race-by-race standings, driver-of-the-day, and full
race-result detail. These preserve omitted timing/grid/penalty/status fields
without altering existing public statistics or recomputing championships.
Fastest-lap rows are not lap-by-lap timing. Sprints have their own applicability;
absence of rows never means zero results or proof that a session did not exist.

There are **1,166 result-bearing races out of 1,172 calendar entries** in this
mid-season pin. Six scheduled entries have no classifications. Lap-by-lap and
explicit scoring-system collections are absent. Historical dropped-score/shared-
car/half-point rules are not replaced by simple race-point sums.

All 78 circuits, 160 layout identities, event lengths and exact observed years
are covered by the audit. Layout/race circuit references and discontinuous usage
are checked; modern lengths/turn counts are not propagated into historical eras.
No new map rights, official lap-record category or surveyed geometry is claimed.
The existing 160 F1DB SVG outlines remain separate illustration/rights evidence.

## Integrity, compatibility and risks

Migrations **0018/0019 are append-only**; existing migration bytes are unchanged.
API readiness checks include their exact hashes. All writes are transactional,
checksum/source-observation guarded and repeatable; conflicts and relational drift
fail closed. Ordered canonical-result row locks close the edit/attach race;
identity edits invalidate attached source detail. Entity/session source snapshots
are immutable; technical association drift fails reimport. Kind/source/release
foreign-key contracts are enforced.

The coverage validator checks duplicates, mapped references, identity ambiguity,
dates, intervals, race/year/round, chassis/constructor, engine/manufacturer,
layout/circuit, and selected source summary counts. Forty-five signed historical
qualifying deltas and six calendar/held-race differences are informative, not
automatically corrected. No internal-consistency test proves independent history.

Potential operational impact: roughly 220k additional JSON snapshots and indexed
foreign keys; imports hold result locks through commit. Staging tables are
analyzed for the real-volume query plan. Measure capacity/lock duration in a
future authorized deployment. Rollback is application compatibility/read-only
continuation plus backup/restore planning, not destructive down migrations.
No production credentials, deployment, publication, merge or rights approval used.

Latest upstream checked via GitHub release API: **v2026.23.0**, published
6 December 2026. Pin remains **v2026.17.0**. Any upgrade requires separate checksum,
schema/identity/field/statistics and migration audit; newer availability is not
permission to replace the pin.

## Verification

See [verification.json](verification.json) for commands, outcomes and review
dispositions. [Exhaustive existing DB/API/UK-EN audit](encyclopedia-parity.json)
passed: 11,504 API requests, 2,406 pages, 75,558 rendered archive links, all 27,665
result rows and all 1,172 race rows. This checks old public read paths after the
data expansion; it does not claim public exposure of the new technical/session
tables or independent historical/media approval.

The dedicated [historical-data CI](../../../.github/workflows/historical-data.yml)
runs the real pinned import twice, all nine opt-in PostgreSQL contracts, complete
session/assertion parity and byte-for-byte coverage/research-queue reproduction.
It uploads the complete source matrix. Hosted results must be checked on the
candidate SHA; local command evidence is not a claim that hosted CI has passed.

Independent review inspected original main-to-head code/schema/tests and the
Honda pages. The stale concurrent attachment finding and normalized-name coverage
overcount were fixed; real two-connection and hash-preserving corruption tests
pass. Evidence was strengthened to bind subject/property/version/period and to
reject missing `value` keys. Human publication/release approval remains separate.

The standard browser suite is **not green**: 534 passed and 28 failed. An isolated
untouched main worktree reproduces the identical 28 failures across the four
affected specs (44 passed): assertions expect the homepage's season fallback,
while main renders a source-backed race cover for the fixture driver. See
[exact baseline comparison](browser-baseline.json) and
[#437](https://github.com/vlovers/grid-atlas/issues/437). No browser assertion or
UI behavior was weakened. This remains an acceptance limitation, separate from
the passing real-import HTTP/parity and new PostgreSQL contract checks.
