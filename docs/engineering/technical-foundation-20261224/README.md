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

Evidence and remaining limitations are appended as checks finish. No release acceptance is implied.
