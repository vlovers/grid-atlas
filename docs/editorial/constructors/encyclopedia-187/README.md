# Constructor encyclopedia — 187 identities

This collection now combines the completed pinned F1DB foundation with historical manuscripts for all 187 constructor identities: 22 preserved dossiers and 165 newly authored bilingual histories. These are historical manuscripts awaiting shared-pipeline publication, with depth adjusted to surviving evidence. Some small Indianapolis builders have concise historical notices with explicit unknowns; this is not evidence that their workshop origins or closure have been established.

Read the consolidated historical books in [English](historical.en.md) and [Ukrainian](historical.uk.md), [new authored histories](historical.json), and the [verification queue](VERIFICATION_QUEUE.json). The [minimal checkpoint](checkpoint.json) partitions the exact 22 preserved / 165 newly drafted IDs; no identities remain undrafted. “Completed” in that checkpoint means drafted, never published.

The earlier [English record histories](en.md), [Ukrainian record histories](uk.md), [structured profiles](profiles.json), and [foundation coverage snapshot](COVERAGE.md) are unchanged. The old coverage snapshot records the starting 165-dossier gap; the checkpoint and human queue supersede its narrative status.

## Delivery contract and measured coverage

- 187 distinct canonical constructor IDs; every source identity field retained with a canonical record digest.
- 187 source season histories, preserving reported entries, starts, wins and driver podium counts separately from derived result-row counts.
- 374 locale histories with equivalent factual sections, seasonal driver associations, first/last result observations, first shared winning drivers, peak victory seasons and source-marked championship years where available.
- Every driver/race relationship comes from actual pinned race-result rows. FIRST has a 1989 season association with zero entries/starts and no invented race-result history.
- Namesakes remain distinct: ATS / ATS Wheels and Lotus / Lotus F1 / Lotus Racing. Constructor, entrant and engine relationships are stored separately. Source chronology is not imported as approved corporate lineage.
- The existing 22 constructor narrative subjects and three additional identities with only dated 2025 observations are linked without changing their manuscripts. Manuscript references preserve exact section digests and unapproved status. All 165 previously missing subjects now have original EN/UK historical text in `historical.json`. The 22 preserved dossiers are projected verbatim from their exact-digest manuscript sections; the source files are unchanged.

A record history is useful competition content, but statistical depth is not historical biography depth. The foundation coverage table retains its original missing-dossier assessment; the new queue records the current manuscript revisions and their unresolved research limitations. Source verification does not establish independent editorial truth, native Ukrainian approval, or completeness beyond this pinned release. Historical race names and driver names retain source spelling in both locales.

## Reproduction and validation

From the repository root, using the official pinned release ZIP and checksum list:

```sh
python3 scripts/build-constructor-encyclopedia.py \
  --archive /private/tmp/constructor-f1db/f1db-json-splitted.zip \
  --checksums /private/tmp/constructor-f1db/checksums_sha256.txt
python3 scripts/build-constructor-encyclopedia.py \
  --archive /private/tmp/constructor-f1db/f1db-json-splitted.zip \
  --checksums /private/tmp/constructor-f1db/checksums_sha256.txt --check
python3 -m unittest discover -s tests -p test_constructor_encyclopedia.py -v
```

The generator only rewrites this collection's derived profiles, two locale manuscripts and coverage table. It preserves the input manuscripts. Hand-authored narrative content belongs in separately reviewed manuscripts, never inside generated outputs. `--check` verifies byte-for-byte regeneration, not external historical truth.

Evidence selectors in each structured profile specify the exact dataset and canonical constructor filter. The archive SHA-256 and release URL are recorded at collection level. The full source identity contains career figures; season source records and championship classifications are kept separately. Driver-result point sums are never relabeled official championship points. Driver podiums are not podium races, and shared-driver winning rows are not separate winning races.

## Integration and release boundary

The owner policy update of 2026-12-01 permits AI-assisted historical, editorial and localization verification plus deterministic F1DB checks; human signatures are **not required**. No human approvals have been invented. Legacy `review: pending` metadata in preserved manuscripts describes its original workflow, not a current publication requirement.

Claude owns the shared automatic publication pipeline in [PR #425](https://github.com/vlovers/grid-atlas/pull/425). This branch contains **no parallel publisher, release gate, route renderer, database migration or public manifest**. The overlapping constructor-specific human-gated prototype was removed before commit when the owner changed policy. Constructor content must enter the shared pipeline, not be disguised as driver or circuit content.

At inspected remote revision `d4331abee85a29b1380f6bd2688edf11af3f85cc`, the shared contract is `packages/editorial-policy/src/model.ts` (`ContentItem`, bilingual blocks, source/dataset evidence, exact-revision verification and publication decisions). Source snapshots need real retrieved bytes and hashes; a URL pointer or writer assertion is not a captured snapshot or a policy PASS. The later inspected PR tip `ee58d5bc` now releases 78 circuit editions through `scripts/circuit-release-gate.mjs` and renders their dossiers. That executable gate and reader are circuit-specific: no constructor ingestion or public constructor reader is present. Constructor activation therefore needs a thin integration with the shared pipeline owner; copying the circuit gate would duplicate that work.

```sh
python3 scripts/prepare-constructor-content.py --books \
  --output docs/editorial/constructors/encyclopedia-187/VERIFICATION_QUEUE.json \
  --pipeline-input docs/editorial/constructors/encyclopedia-187/publication-input.json
python3 scripts/prepare-constructor-content.py --constructor cooper --extract \
  --output /tmp/cooper.research.json
python3 -m unittest discover -s tests -p test_constructor_historical_content.py -v
```

The books contain actual EN/UK prose, source locators and explicit research limitations. The [publication input](publication-input.json) contains 187 constructor `ContentItem` objects with bilingual blocks and source requests. Its claims deliberately remain unverified until the shared pipeline supplies actual evidence and decisions. The 187 items pass the real `schemaGate()` imported from PR #425 at `ee58d5bc`; this proves shape compatibility, not historical verification or eligibility.

The verification queue covers all **187** exact revisions and distinguishes new source-checked text from the 22 preserved manuscripts. All 22 now also have supplementary primary-source checks of their central historical anchors, with explicit scope and real access dates; their original pointers remain separately unrenewed where not reopened. The 22 original manuscripts remain byte-for-byte unchanged; their source access dates are deliberately null where unknown. The new 165 histories record consulted sources without pretending those writer checks came from an independent person or a separate agent run.

Supplementary historical-anchor checks are stored in `historical.json` under `preserved_source_checks`; they are not blanket approval of every original citation, snapshot capture or a shared-policy PASS. Source corrections must preserve valid prose and disclose substantive conflicts. Prioritize Epperly/Salih attribution, Krakau/AFM, Nacke/Holbein, FIRST's failed programme and Derrington-Francis/ATS. Small American builders have specific Indianapolis context with unsupported founding, design or closure details explicitly withheld. A last recorded race is not a closure date. Activity periods and supported drivers/seasons remain in the unchanged canonical profiles. Numeric EN/UK checks supplement semantic comparison; they do not prove language quality.

**Actual published count: 0.** A manuscript or prepared pipeline input is not a publication receipt. The requested 187/187 published outcome is still pending shared constructor ingestion/route support, actual content verification decisions and real-origin confirmation. No merge, deployment or deployed acceptance is claimed.

### Verification performed before the owner policy update

Under Node 24.21.0 / Python 3.13.2: `pnpm check`, `pnpm lint`, `pnpm typecheck` passed; 485 Python tests and 907 JavaScript tests passed. The subsequently removed human-gated prototype also passed its focused consumer compatibility checks, but those are **not evidence for PR #425's automatic publisher**. No circuit files or driver files were modified. Initial runs selected Python 3.9 or lacked localhost permission; correcting PATH / execution permission made the unchanged full suites pass. Final content-only checks are recorded with the handoff commit.

## Scope and risk

The constructor branch starts at `f0641a50`. Open PR #413 changes constructor story discovery, but not these files; active circuit PRs #421–424 are separate. Local user files and circuit worktrees were preserved. Principal risks are confusing source aggregates with derived counts, treating season associations as starts, merging namesakes, and presenting research as approved history. Regression tests cover those distinctions. Integration/browser database suites do not establish editorial truth and were not run for these offline files.

## Foundation validation evidence — commit 10b894e1

Executed in the isolated constructor worktree. JavaScript commands used Node v24.21.0 and pnpm 10.18.3 explicitly on PATH.

| Command | Result |
| --- | --- |
| Generator with pinned ZIP/checksums | 187 identities, 187 profiles, 374 locale histories |
| Generator `--check` | Exact reproduction passed |
| `python3 scripts/audit-constructor-research-identities.py --archive … --checksums …` | Passed; 2 old pins verified, 10 old manifest entries still pending manual disposition; new collection contains all exact source IDs |
| `python3 -m unittest discover -s tests -p test_constructor_encyclopedia.py -v` | 6 passed |
| `python3 -m unittest discover -s tests -v` | 477 passed |
| `pnpm check` | Passed |
| `pnpm lint` | Passed |
| `pnpm typecheck` | Passed |
| `pnpm test` | 904 passed under Node 24 with localhost access |
| `pnpm build` | Passed; existing CSS cache warnings emitted |
| `python3 scripts/audit-doc-links.py` | 0 unresolved local links |
| `git diff --check` | Passed |

An initial shell-selected Node 20 run failed on TypeScript imports; it is not the reported passing run. The subsequent Node 24 sandbox run hit `listen EPERM` in review-server tests. Rerunning the unchanged suite outside the sandbox passed all 904 tests. No checks were disabled or converted to mocks.

Before this continuation, an independent AI reviewer inspected the statistical foundation implementation and re-reviewed corrections, checked archive identities/digests and all season/classification/entrant relationships, attached manuscript digests and Indianapolis-only contexts. The reviewer found no remaining correctness blocker within statistical-record scope and explicitly rejected interpreting this as full historical or publication completion. Human editorial and Ukrainian review remain pending.

## Current content checks — 2026-12-03

`python3 -m unittest discover -s tests -p 'test_constructor*py' -v`: **32 passed**, including exact preserved section digests, the 187-identity partition, source provenance, EN/UK numeric parity, the corrected Merkel/Krakau entry and Epperly/Salih disclosure. Shared `schemaGate()`: **187 items, 0 schema failures**. Documentation links: **0 unresolved**. No current automatic publication PASS or real-origin receipt exists for constructors.
