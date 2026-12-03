# Unified encyclopedia release — 2026-12-03

The owner explicitly authorized merging and publication in the release-finalization request. Human historical/editorial/localization signatures are not required; no human approval or reviewer identity has been fabricated. Deployment is still **not verified**: no production URL, host/access mechanism, GitHub deployment environment or deployment workflow was available at inspection. The owner has been asked for the missing target while implementation and verification continue.

## Frozen inputs and automated engineering review

- Latest main inspected: `f0641a50f83432870524622656fc6f2ac3a413e6`.
- PR #425: `ee58d5bcea67d9e2f81a8e7cb87bc04ca58f6711`, 78 circuit dossiers.
- PR #427: `a596601494f5c29eda0eb40d6efa4e8009cb2114`, existing release-agent SEO/mobile convergence and final handoff.
- PR #426 original constructor handoff: `e9f9505ec0c12cc5718dd1e8b5e2e875a042a305`, 187 constructor dossiers. The existing branch now contains both other candidates and the conflict resolution. No replacement branch or batch PR was created.

The release agent inspected original base-to-head changes, identity joins, source gates, EN/UK readers, media boundaries, statistics contracts and overlapping metadata. This is an automated engineering assessment, not a fabricated human or independent-agent approval. The main integration conflict was constructor metadata: retained all historical reader wiring and EN/UK descriptions from #426, while preserving #427's season-qualified titles for same-named constructors and canonical/social metadata.

Dependencies: #425 already contains #421–424, #411, #412 and #418. #427 is a real release dependency and is included. #413's optional story-discovery cards are deferred to avoid a new feature; its Time Machine canonical/sitemap fixes are covered by #427 and the small sitemap addition here. #415–417 are not functional dependencies for this release. No driver biographies, circuit histories, images or statistical records were rewritten by the integration.

## Findings and resolution

1. **Release preflight falsely succeeded when sources were unavailable.** In a clean checkout the circuit gate reported 2 eligible / 76 blocked but exited 0. Reused all 614 existing private fetched snapshots after checking their SHA-256 names against actual bytes; the full source gate then reports **78 eligible / 0 blocked / 0 edition mismatches**. `--check` now fails for blocked or mismatched editions, and source reads verify their hashes. A regression exercises missing snapshots. Third-party source text remains private and git-ignored; [snapshot fingerprints](source-snapshot-receipt.json) are retained. CI/unit tests can validate the missing-source failure without pretending private snapshots exist on a fresh runner.
2. **Stale #425 coverage description.** Actual committed Aintree and AVUS dossiers each have four bilingual sections plus a layout timeline; Las Vegas has five plus a timeline. All three have current automatic editions. The PR description was corrected from 75 to 78.
3. **Misleading missing-history copy on public circuit pages.** A valid dossier no longer accompanies a claim that no circuit history exists. The automated verification disclosure is rendered in the production reader. The legacy SQL article status element and its unavailable/withdrawn behavior are preserved, with truthful repository-dossier status when that edition is available.
4. **Metadata collisions and missing social tags.** Reused #427's reviewed fixes, retained constructor article metadata, and fixed absolute localized home titles in the shared social helper. Time Machine is included in the sitemap; its fixture expectation now checks the added route, rather than dropping coverage.
5. **A route-audit false positive for Next streaming.** The initial raw-HTML audit counted Time Machine's temporary `aria-busy` loading heading and its resolved heading as two final H1s. The auditor now excludes temporary busy-section headings. A regression confirms that two real resolved headings still count as two; no duplicate-heading check was removed.

## Actual evidence

- [Dossier receipts](local-dossiers.json): **265 identities / 530 EN/UK pages**, complete historical paragraphs, citations, canonical/hreflang/social tags, sitemap inclusion and pinned constructor/circuit counts. This is a local production build against the full genuine F1DB import, **not public deployment**.
- [All sitemap routes](all-routes.json): **4,890 pages, zero violations**.
- [Whole archive](archive.json): **917 drivers, 187 constructors, 78 circuits, 1,172 races, 77 seasons, 830 entrants and 27,665 result rows**; 11,504 API requests, 2,406 rendered pages, 75,558 archive links; no failures. This audit uses disposable PostgreSQL, never production credentials.
- [Combined screenshots](screenshots.json) and [images](screenshots/): Aintree, AVUS, Las Vegas, Monza, Ferrari, Krakau and FIRST, in EN/UK at mobile/desktop widths. Earlier constructor/circuit snapshots are preserved separately.
- Node, Python, API, trusted-reader, ordinary browser and genuine-archive browser results are recorded in the final validation receipt/PR comment when their final runs complete. A running or failed run is never counted as a pass.

The first ordinary browser run overlapped a final rebuild and is not acceptance evidence. It also found a stale sitemap fixture count, now corrected. A subsequent run uses an unchanged build. Media-registry Node tests must run after the trusted-reader fixture cleans up its temporary public SVG; concurrent fixture writes are not evidence of a real licensed publication. The actual media registry remains unchanged and no photography was licensed by this release.

## Exact merge order

1. Confirm main still equals the reviewed baseline, and all required checks pass on the exact relevant heads.
2. Merge **#425** using a merge commit, matching head `ee58d5bcea67d9e2f81a8e7cb87bc04ca58f6711`.
3. Retarget **#427** from the circuit branch to `main`; merge with a merge commit matching `a596601494f5c29eda0eb40d6efa4e8009cb2114` after its checks pass.
4. Merge **#426** with its exact final combined head after all combined checks pass. It contains both preceding heads, so preserve the already resolved constructor metadata rather than reapplying one branch's file wholesale.
5. Fetch resulting main and compare its Git tree to the validated combined candidate. Record all merge SHAs and the exact release SHA. A merge commit can differ from the validation commit while containing the identical verified tree; record that distinction explicitly.

Owner authorization is present. Do not use `--admin`, bypass protection, fake a reviewer, or interpret a conflict-free merge as deployed acceptance. The existing GitHub review/rules configuration must be respected.

## Production procedure — target information required

The repository's existing [operations runbook](../../operations/phase-1.md) supplies Node/Next process startup and read-only smoke tooling, but explicitly has no configured hosting/deployment automation. GitHub returned zero deployment environments and zero deployments; the workflow inventory contains validation/research jobs, not a production deployment workflow. Issue #104 remains open. A deployment provider, public origin, current deployed SHA, supervisor/release directory, production API/DB connectivity and rollback target must be supplied/verified; this document does not invent them or silently provision new infrastructure.

Once the existing target is known:

1. Record the actual current deployed release and compatible rollback artifact; confirm hosting/TLS, private DB access, secret handling, readiness, backup/restore and observability under #104. Do not run fixture/integration tests against production.
2. Use the existing provider/supervisor mechanism to build or install the exact merged release with Node 24 and the frozen pnpm lockfile. There are no new schema migrations in these PRs. Inspect any pre-existing schema gap before running the existing migration/import procedure; never assume a healthy PostgreSQL process means the schema/archive is current.
3. Inject the real `DATABASE_URL` privately, set API bind/port for the existing topology, and start `node apps/api/dist/main.js` under the existing supervisor. Set explicit `API_BASE_URL` and the actual HTTPS `SITE_URL` for the Next production server. Repository editions do not require enabling the separate legacy SQL publication flags. Preserve existing flags and media-rights controls.
4. Switch traffic through the existing release mechanism only after `/api/ready`, imported archive counts and local-on-host smoke pass. Record the provider deployment ID and exact SHA; do not infer it from source files.
5. Run existing `scripts/smoke-deployment.mjs`, verify TLS/robots/canonical/sitemap on the public origin, then run the **read-only** all-dossier verifier:

```sh
python3 scripts/verify-encyclopedia-publication.py \
  --web https://ACTUAL_PUBLIC_ORIGIN --api http://AUTHORIZED_API_ORIGIN \
  --production --output /tmp/encyclopedia-production-receipts.json
```

Run on the authorized host if its API is private. The command uses GET only, verifies all 530 complete articles and source references, and refuses localhost or implicit origins as production. Its checkout SHA identifies the expected content; separately corroborate the actual running SHA from the provider/release host. Only successful deployed-origin receipts support **265/265 publicly published**. No production receipt exists yet.

## Rollback

Before changing traffic, capture the actual live release SHA/artifact and its startup/configuration reference. On failed readiness, dossier, source, language or SEO verification, restore that previous compatible artifact through the same existing supervisor/provider mechanism, verify readiness and public smoke, and withdraw the failed release's acceptance. Do not reverse append-only SQL migrations or restore a database without explicit data-loss authorization. These PRs add no migrations, so application rollback should not require a data restore once compatibility is confirmed.

If code rollback on main is also needed, create reviewed revert commits for the three actual merge commits in reverse order (#426, #427, #425), preserving other merged work. Do not reset or force-push main. Keep the failed and rollback receipts, deployed SHA and incident notes; do not rewrite them into a successful publication claim.

PR #425 merged with owner authorization as `4d29cba1a4fe2e0a79712975aaf0e2bcfb06414f`. The combined branch includes latest main and PR #427’s final target-size specificity fix (`a5966014`), preserving driver milestone-year layout; no unrelated design reboot is included. The initial genuine-archive browser run was interrupted by the parallel circuit process’s global server cleanup, so it is not recorded as a successful full run. The repeat uses the same tests with manually owned production servers and a temporary config that only disables automatic server spawning; no assertions, projects or test cases are removed.
