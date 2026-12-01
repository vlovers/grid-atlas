# Constructor record histories — 187 identities

This collection provides English and Ukrainian competition histories and structured profiles for every constructor in pinned F1DB v2026.17.0. It is unpublished research, not completion of the requested historical encyclopedia or authorization to publish. The histories contain concrete source-derived results; they do not establish origins, engineering decisions, personnel motives or legal succession.

Read [English](en.md), [Ukrainian](uk.md), [structured profiles](profiles.json), and the [187-row coverage and research queue](COVERAGE.md).

## Delivery contract and measured coverage

- 187 distinct canonical constructor IDs; every source identity field retained with a canonical record digest.
- 187 source season histories, preserving reported entries, starts, wins and driver podium counts separately from derived result-row counts.
- 374 locale histories with equivalent factual sections, seasonal driver associations, first/last result observations, first shared winning drivers, peak victory seasons and source-marked championship years where available.
- Every driver/race relationship comes from actual pinned race-result rows. FIRST has a 1989 season association with zero entries/starts and no invented race-result history.
- Namesakes remain distinct: ATS / ATS Wheels and Lotus / Lotus F1 / Lotus Racing. Constructor, entrant and engine relationships are stored separately. Source chronology is not imported as approved corporate lineage.
- The existing 22 constructor narrative subjects and three additional identities with only dated 2025 observations are linked without changing their manuscripts. Manuscript references preserve exact section digests and unapproved status. The other 165 constructor identities still lack narrative dossiers in the inspected collections. No generic paragraph is counted as satisfying that gap.

A record history is useful competition content, but statistical depth is not historical biography depth. The coverage table explicitly lists missing narrative research for every affected identity. Source verification does not establish independent editorial truth, native Ukrainian approval, or completeness beyond this pinned release. Historical race names and driver names retain source spelling in both locales.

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

The inspected approved-article pipeline resolves `historical_drivers` and exposes driver articles. The constructor preview accepts the existing twelve-subject founder manuscript format only. Neither accepts this collection. No constructor publication/revocation contract exists in the inspected main branch. These files therefore remain private research under the existing editorial tree and are not automatically ingested or exposed on public routes.

The required next work is historical sourcing and original bilingual narrative for the 165 missing dossier subjects, claim-level reconciliation of preserved manuscripts, independent exact-revision historical and native Ukrainian review, and a separately authorized constructor publication integration. A maintainer/operator must authorize release after review. This change supplies no approval signatures, database writes, migrations, media, frontend changes, circuit edits or driver edits.

## Scope and risk

The constructor branch starts at `f0641a50`. Open PR #413 changes constructor story discovery, but not these files; active circuit PRs #421–424 are separate. Local user files and circuit worktrees were preserved. Principal risks are confusing source aggregates with derived counts, treating season associations as starts, merging namesakes, and presenting research as approved history. Regression tests cover those distinctions. Integration/browser database suites do not establish editorial truth and were not run for these offline files.

## Validation evidence — 2026-12-01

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

Independent AI reviewer inspected the original implementation and re-reviewed corrections, checked archive identities/digests and all season/classification/entrant relationships, attached manuscript digests and Indianapolis-only contexts. The reviewer found no remaining correctness blocker within statistical-record scope and explicitly rejected interpreting this as full historical or publication completion. Human editorial and Ukrainian review remain pending.
