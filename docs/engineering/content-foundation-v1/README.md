# Content / foundation integration candidate

Candidate branch: `integration/content-foundation-v1`.

Frozen inputs:
- PR #440: `5237d2d886fed74c0590d9556b194ebe90c900d3`.
- Completed `content/circuits-completion`: `28f86ce53630b8128c3d3920c24adb64d6db698a`.
- Conflict-free candidate merge: `b5ec5a86de8e67bd7cba26c741a04ecdc4662149`.

Only these committed snapshots were combined. Active Claude worktrees were not read,
modified, rebased or merged. No main merge, production deployment, new editorial approval,
source fetching, manuscript edit or global re-audit was performed.

## Targeted compatibility checks

The standalone disposable database `content_foundation_v1` was populated with the official
`.17` archive, snapshotted, then atomically upgraded to official `.23` using PR #440's
existing upgrade command. Its 45 source-field corrections completed successfully.

[Preservation receipt](preservation.json): **782 protected editorial files** are byte-identical
to the completed content snapshot. All **78 unique circuit dossiers**, source registries,
IDs, publication metadata and sentence verdict files survive. Existing database identity
mappings, race-result slot IDs, baseline releases/observations and every editorial SQL table
match their pre-upgrade counts/digests; new `.23` observations and identities are append-only.
The real circuit prose/verdicts live in the repository, not in the empty SQL article tables;
this receipt does not pretend that 78 manuscripts were imported into SQL.

[Verdict receipt](verdicts.json): 1,521 retained entries, **1,519 current sentence bindings**
across the 39 independently AI-checked circuits, zero missing/unsupported current verdicts,
**78 valid pre-existing edition digests**. Two historical Miami entries no longer bind to
current sentences and remain intact/inactive. All **74 human_review notes** remain intact;
no human review or new approval is inferred.

Content Factory continues to use its immutable `.17` editorial fact-sheet snapshot. Its
`sheet` command and the shared corpus/claim parser work unchanged; the 14 existing focused
factory/bilingual tests pass. Live statistical records use `.23`. Neither an archive upgrade
nor this integration relabels old prose/verdicts as newly checked against `.23`.

The source snapshot already limits sentence review to 39 circuits; the remaining 39 retain
the earlier automated lane. In this cache-free checkout the existing read-only release gate
reports **40 eligible / 38 unresolved / zero edition mismatches**. Its 38 unresolved checks
need the existing fetched-source cache or editorial follow-up before regenerating release
metadata. [Exact existing-gate result](offline-release-check.json). The integration does not
fetch sources, remove these checks or rewrite the preserved 78-edition manifest.

## Confirmed integration fixes

Two technical labels incorrectly forced `.17` assumptions after an actual `.23` upgrade:
- The season page now follows the API's driver/constructor classification finality, with
  conservative missing/unknown fallbacks. `.17` still renders provisional.
- Circuit race-measurement attribution uses the actual API release tags; the 2026 warning
  appears only for circuit events from an unfinished/unknown release. Editorial `.17`
  verification and licensed `.17` artwork provenance remain unchanged.

No dossier, source, sentence verdict or edition was changed to obtain a passing check.

## Observed validation

- Clean frozen install, `pnpm check`, `pnpm lint`, `pnpm typecheck`, API/web production build: PASS.
- Existing focused factory/bilingual tests: **14 passed**.
- Search/season-status targeted unit tests: **11 passed**.
- Dedicated candidate Playwright: **10 passed**, EN/UK desktop/mobile; checks all 78 dossier
  routes/source links per locale/project (312 responses), all 23 completed 2026 rounds,
  nonempty race results, both final source standings, Ukrainian/global identity queries,
  source-release labels and familiar-name keyboard navigation.
- Additional Ukrainian/type search smoke: **2 passed**.
- Snapshot and database preservation checks: PASS; no editorial file drift.
- PR #440's full 570 synthetic / 276 real-archive browser and full unit/API results are reused,
  rather than rerunning a global audit on this integration branch. New changes received only
  the applicable targeted checks above.

Re-run the preservation checks around an upgrade:

```sh
python3 scripts/verify-foundation-state.py \
  --content-snapshot 28f86ce53630b8128c3d3920c24adb64d6db698a \
  --capture /tmp/foundation-before.json --output /tmp/foundation-before-receipt.json
# Run the existing atomic upgrade; then:
python3 scripts/verify-foundation-state.py \
  --content-snapshot 28f86ce53630b8128c3d3920c24adb64d6db698a \
  --verify /tmp/foundation-before.json --output /tmp/foundation-after.json
node scripts/verify-foundation-verdicts.mjs /tmp/foundation-verdicts.json
```

## Reproducible local start

Requirements are unchanged: Node 24, pnpm 10.18.3, Python 3.11+, PostgreSQL 17 and psql.
Use the candidate branch/worktree, not an active editorial checkout.

For the already prepared test database on this workstation, after `pnpm build`:

```sh
DATABASE_URL=postgresql://postgres:foundation_disposable@127.0.0.1:55424/content_foundation_v1 \
  bash scripts/run-content-foundation.sh
```

Open **http://127.0.0.1:3410/uk** or **http://127.0.0.1:3410/en**. The runner binds only
localhost, checks API readiness, starts the existing production API/Next processes, and
cleans up only its own children on exit. It imports/publishes nothing. Ports may be changed
with `FOUNDATION_API_PORT` / `FOUNDATION_WEB_PORT`.

For a completely fresh disposable environment, reuse the existing Compose service with
an isolated project/volume and free port:

```sh
POSTGRES_USER=grid_atlas POSTGRES_PASSWORD=grid_atlas_local POSTGRES_DB=grid_atlas \
  POSTGRES_PORT=55441 docker compose -p grid-atlas-foundation-candidate up -d --wait postgres
export DATABASE_URL=postgresql://grid_atlas:grid_atlas_local@127.0.0.1:55441/grid_atlas
pnpm install --frozen-lockfile
# Download the exact official .17 and .23 split ZIPs plus their published checksums,
# or reuse the verified archives retained by the foundation task:
export F1DB_ASSETS=/private/tmp/grid-atlas-foundation-assets
bash scripts/import-f1db.sh "$F1DB_ASSETS/v2026.17.0/f1db-json-splitted.zip" "$F1DB_ASSETS/v2026.17.0/checksums_sha256.txt"
python3 scripts/upgrade-f1db.py \
  --baseline "$F1DB_ASSETS/v2026.17.0/f1db-json-splitted.zip" \
  --archive "$F1DB_ASSETS/v2026.23.0/f1db-json-splitted.zip" \
  --checksums "$F1DB_ASSETS/v2026.23.0/checksums_sha256.txt" \
  --report /tmp/foundation-upgrade.json --apply
pnpm build
bash scripts/run-content-foundation.sh
```

To run only the candidate smoke against the prepared disposable database:

```sh
pnpm exec playwright test --config playwright.foundation.config.ts
```

## Independent review and remaining boundaries

One existing independent engineering reviewer inspected the narrow integration additions,
passed the season-status unit check, independently confirmed all 782 protected files and
verdict bindings, and found no product/upgrade blocker. Its fail-closed edition-count
suggestion was applied. No large agent team was spawned.

This is an integration candidate, not authorization to publish or deploy. The real remaining
editorial/source-cache limitations above are preserved, not disguised as completed review.
The earlier foundation search-alias and production-operations limitations still apply.
The exact six-workflow result for PR #440 is recorded in `ci-440.json` when all runs finish.
