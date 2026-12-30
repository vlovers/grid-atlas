# Technical foundation — 24 December 2026

Base: origin/main 8df2c2194a9fa62459e9f52896bba01494e8c678.
Branch: fix/technical-release-blockers-20261224.

## Delivery contract

Acceptance: search every imported driver, constructor and circuit by source common/full name,
reordered tokens, accent-insensitive fragments, Ukrainian/transliterated variants and bounded
spelling errors; preserve exact identifiers and ranked, stable pagination. Exercise the entire
real archive rather than only famous drivers. Assess all existing searchable endpoints.
Compare checksum-verified stable F1DB releases and preserve content identity/revision bindings.
Fix confirmed dependency advisories without blanket upgrades; retain hydration regression coverage.
Reproduce browser baseline, fix supported behavior and retain genuine empty-state coverage.
Measure full-archive SQL/API/page paths, rehearse isolated backup/restore and verify content/SEO scaling.
Record exact validation and independent diff review before a single draft PR.

Non-goals: editorial/manuscript changes, Content Factory replacement, redesign, duplicate deployment
infrastructure, public content/media approval, merge or deployment. PRs #438 (data expansion), #431
(operations), #430 (design), #422–424/#433/#435 (editorial) remain separate. Reserve migrations
0018/0019 for #438; any new migration here starts at 0020.

Risks: fuzzy identity ambiguity, deterministic order changing previous locale order, pinned-source
upgrade drift, preservation of curated fields/approved revision digests, stale cache and DB locks.
Use targeted tests during implementation; execute the full regression once the package stabilizes.
Only the dedicated disposable PostgreSQL container on 127.0.0.1:55424 may be mutated.

## Implementation and measured verification

The original failure count was reproduced: 551 of 917 source common driver names did not
match the original SQL substring predicate. The new real-archive audits record zero missing
identities: [6,254 queries on .17](search-17.json) and [6,270 on .23](search-23.json).

| Check | Result | Actual command / scope |
| --- | --- | --- |
| Clean frozen install | PASS | `pnpm install --frozen-lockfile`; separate clean clone; all four hydration helpers present |
| Foundation | PASS | `pnpm check`; 17 workflows pinned to immutable actions |
| Lint / types | PASS | `pnpm lint`; `pnpm typecheck` |
| Node | PASS, 1,076 | `pnpm test` |
| Python | PASS, 498, one opt-in skipped | `python3 -m unittest discover -s tests -v` |
| API integration | PASS, 101; one unrelated opt-in publication test skipped | `pnpm test:integration`; random schemas in disposable PostgreSQL |
| Production build + browser regression | PASS, 570 | `pnpm test:browser`; desktop/mobile/WebKit; no retries/assertion suppression |
| Full genuine-archive browser suite | PASS, 276 (16.9 min) | `GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm exec playwright test --config playwright.real-archive.config.ts`; .17 real archive |
| F1DB upgrade | PASS, five including real DB test | `F1DB_BASELINE_ARCHIVE=... F1DB_CANDIDATE_ARCHIVE=... python3 -m unittest tests.test_f1db_upgrade -v`; final fresh-schema run 43.018 s |
| Final importer guard | PASS, six | `python3 -m unittest tests.test_import_race_results -v` after last narrow SQL change |
| Security | PASS, zero advisories | `pnpm audit --json`; [targeted remediation](security.md) |
| Recovery / collation | PASS | 33 table comparisons + ACLs; 32 real response comparisons on en_US.utf8 versus C |
| Documentation | PASS | `python3 scripts/audit-doc-links.py`; no unresolved tracked links |
| Hosted CI | PARTIAL | On implementation `a8d1c1a8`: Foundation, API, visual/accessibility and F1DB import passed; web and real-archive jobs still running at observation. Final documentation head must be checked separately. |

Runtime/toolchain: Node 24.21.0, pnpm 10.18.3, Python 3.13.2, PostgreSQL 17.11;
all database writes were confined to disposable archives and owned test schemas.
The final importer-only change was independently re-reviewed and retested against the
complete archive; it does not modify the API/web code already covered by the browser run.

[Search behavior and limits](search.md), [Content Factory / upgrade contract](compatibility.md),
[performance measurements](performance.md), [dependency fixes](security.md), and
[recovery/collation/timeout evidence](operations.md) describe implementation and limits.

## Independent review and release limits

Agent `/root/independent_review` inspected the original diff against `origin/main` and the
later importer guard diff. Resolved findings: missing reviewed Ukrainian forms, inherited
object-property alias lookup, release/byte mislabeling, partial upgrade and downgrade paths,
real global-kind coverage, candidate standings/title checks, and localized empty-state
assertion. It found no remaining blocking code defect in the reviewed final changes.
This is engineering review, not human historical, editorial or media approval.

Remaining: arbitrary Ukrainian spelling aliases are not exhaustive; default `.17` remains
until an operator deliberately upgrades; #438 technical/session snapshots keep their own
pin; thousands-record compilation is a synthetic unpublishable stress probe, not approval
or production-capacity evidence. Exact unnamed historical CI timeout failures were not
identified/reproduced; documented process/API budget scenarios passed repeated tests.
Remote restore/retention, real-origin SEO/TLS, alert delivery, branch protection and all
applicable #104 gates remain release-owner work. No merge, deployment or publication.

The source implementation and raw measurement receipts are committed; final handoff SHA
is recorded in the draft PR after validation completes. No release acceptance is implied.
