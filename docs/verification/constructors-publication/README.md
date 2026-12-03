# Constructor encyclopedia publication integration

All **187 canonical constructors** are ingested into digest-bound automated editions and rendered by the existing constructor detail routes in **English and Ukrainian**. **Actually deployed: 0/187.** This is local production-build verification, not owner release approval or deployed-origin acceptance.

## Coverage and evidence

- [Machine-readable coverage](coverage.json): every numeric database route, canonical F1DB constructor ID, locale, section count and reference count. The production Next server used the full pinned F1DB import in disposable PostgreSQL, without response fixtures.
- [Real Chromium matrix](browser.json): 12 representative constructor identities, both languages, widths 320/390/834/1440; language switching, keyboard source disclosures, overflow and broken-image checks.
- [Screenshots](screenshots/): Ferrari, original Lotus, Epperly, Krakau, FIRST and Cadillac. These represent major, defunct, Indianapolis, obscure, non-starting and modern constructor records.
- [Original manuscripts and source observations](../../editorial/constructors/encyclopedia-187/README.md): all 187 historical dossiers, preserved original text, consulted source locators and known research limitations.

| Stage | Verified scope | Count |
| --- | --- | ---: |
| Written histories | Canonical constructor identities | 187/187 |
| Ingested editions | Exact-content automatic decisions | 187/187 |
| Public route reader | Real archive constructor records | 187/187 |
| Rendered historical articles | EN and UK, complete paragraphs and citations | 374/374 |
| Statistic parity | Rendered localized summaries against API; race/win counts against pinned profiles | 374/374 |
| SEO and sitemap | Canonical, EN/UK alternates, descriptions, article metadata, unique sitemap URLs | 374/374 |
| New internal navigation | Distinct history sidebar destinations returning HTTP 200 | 868 |
| Actually deployed | No merge or deployment authorized in this task | **0/187** |

The route verifier also checks unique page anchors, one H1, valid fragment targets, source references, unknown/malformed constructor 404s and the exact set of 187 canonical identities. It compares actual visible HTML paragraphs, excluding scripts, rather than accepting source-file presence as rendered coverage. Runtime ingestion-drift and fail-closed tests exercise modified content, duplicate editions, future/invalid dates, missing localization and unsafe source links.

## Implementation and shared-pipeline coordination

`scripts/ingest-constructor-content.py` adapts the accepted manuscripts to the protected-repository automatic-edition architecture already activated for circuits in [PR #425](https://github.com/vlovers/grid-atlas/pull/425). Constructor editions are bound to the SHA-256 of the exact rendered projection, with canonical identity, consulted references, bilingual checks and documented limitations. The reader rejects missing, duplicate, changed or invalid editions. It joins the API's immutable `external_id`, preserving numeric public URLs and separate namesake identities.

There is no database migration, second shared policy engine, driver publication change, circuit modification, image-rights inference or deployment change. The older generic `ContentItem` research projection remains an unverified research interchange; this adapter does not invent snapshot evidence or claim that older strict policy issued a PASS. Existing AI-assisted observations and the owner's accepted content milestone support the constructor repository editions. Source access dates are not human signatures. Date-only observations follow the archive's Europe/Kyiv calendar.

The reader uses existing typography, section headings, media licensing/fallbacks, statistics, API relationships, localized navigation, canonical/hreflang helpers and sitemap enumeration. New styling is limited to the constructor history component. Chapter citations and expandable provenance retain consulted references; qualified historical statements remain visible. Two Ukrainian dates expressed in words are normalized to digits without changing their meaning. A Brabham phrase is clarified as the Repco-powered BT19. Original manuscripts and pinned statistics are unchanged.

Coordination comments: [scope and ownership](https://github.com/vlovers/grid-atlas/pull/425#issuecomment-7360766999), [test-process isolation](https://github.com/vlovers/grid-atlas/pull/425#issuecomment-7361160945). Shared SEO changes in the circuit/release worktree were left untouched. PR #413 also touches constructor discovery and should be considered by the release integrator; this change only inserts the history reader into existing detail pages.

## Reproduction

Use Node 24.21.0, pnpm 10.18.3 and Python 3.13.2. Import pinned F1DB v2026.17.0 using `scripts/import-f1db.sh` into a **disposable** PostgreSQL database. The archive's SHA-256 is `0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8`.

```sh
python3 scripts/ingest-constructor-content.py --check
pnpm check
pnpm lint
pnpm typecheck
pnpm test
python3 -m unittest discover -s tests -v
GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm build
# DATABASE_URL must point only to disposable PostgreSQL.
pnpm test:integration
# Reuse the same production build; equivalent browser runner to test:browser after its build step.
GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm exec playwright test
```

Start the production API on 3468 with that disposable database, then start the production-built web server on 3469 with `GRID_ATLAS_NEXT_DIST_DIR=.next-test`, `API_BASE_URL=http://127.0.0.1:3468` and `SITE_URL=http://127.0.0.1:3469`.

```sh
python3 scripts/verify-constructor-publication.py \
  --web http://127.0.0.1:3469 --api http://127.0.0.1:3468 \
  --output docs/verification/constructors-publication/coverage.json
CONSTRUCTOR_WEB_ORIGIN=http://127.0.0.1:3469 node scripts/capture-constructor-publication.mjs
```

The full configured browser suite uses its existing synthetic archive fixtures in separate disposable schemas. That regression suite is separate from the full real-archive coverage and screenshots above. Initial browser runs were interrupted by another worktree's global `pkill -f next-server`; only this task's orphan server was stopped before rerunning. A temporary local Node preload gave verification APIs, web servers and test runners a unique process title to avoid further cross-worktree shutdowns; request, rendering and assertions were unchanged. The preload is not shipped.

## Release boundary and limitations

Owner approval is required before merge or deployment. No new independent engineering review has been fabricated; the integration PR provides the original diff and evidence for the release reviewer. Human historical/editorial/localization signatures are no longer mandatory under the owner's policy. Existing source checks are scoped observations, not guarantees that every historical unknown has been resolved. Sources with no recorded access date are not presented as newly consulted. No additional photography was licensed; existing archive graphics and honest missing-media states remain.

Deployment must combine the accepted constructor and circuit/release changes, configure the intended public `SITE_URL` and API origin, pass applicable release gates, and rerun the route verifier/smoke against the deployed origin using a release-appropriate read-only verification process. The local verifier deliberately accepts localhost only to prevent accidental production testing. Deployment and production-host SEO have not been accepted by this task.

## Actual validation results

[Machine-readable command results and log fingerprints](validation.json).

The [tested-artifact fingerprints](tested-artifacts.json) identify the exact constructor code and content used by the production build and real-archive checks. The coverage report's base commit is the manuscript handoff `3540b97e`; its explicit working-tree flag means the integration diff was included in the measured run. PR CI validates the subsequent committed handoff separately.

| Command / environment | Actual result |
| --- | --- |
| `python3 scripts/ingest-constructor-content.py --check` | PASS: 187 editions / 374 localized articles, exact reproducibility |
| `pnpm check` | PASS: foundation files; 17 immutable-action workflows |
| `pnpm lint` | PASS: zero warnings |
| `GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm typecheck` | PASS: API and web |
| `pnpm test` | PASS: 908 tests |
| `python3 -m unittest discover -s tests -v` | PASS: 483 tests (final run with `TZ=UTC`) |
| `GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm build` | PASS: API and production web |
| `pnpm test:integration` with disposable PostgreSQL | PASS: 99 tests; 1 existing opt-in driver SQL-publisher test skipped (`RUN_EDITORIAL_PUBLICATION_DB_ACCEPTANCE` unset). Constructor publishing uses the repository edition lane, not that legacy driver publisher. |
| `python3 scripts/audit-doc-links.py` after staging new artifacts | PASS: zero unresolved links |
| Real-archive route verifier | PASS: 374 routes, 187 pinned result-count comparisons, 374 localized statistic strips, 868 internal destinations, metadata/sitemap/404 checks |
| Real Chromium constructor matrix | PASS: 96 viewport/locale cases, 24 language switches, 24 keyboard disclosures; zero browser errors, broken images or page overflow |
| Screenshot framing check | PASS: 12 screenshots, reduced motion; 320px history inspected visually |
| Complete configured Playwright regression suite | PASS: 550 tests in 6.2 minutes (Chromium desktop/mobile and WebKit) |
| `git diff --check` | PASS |

The first foundation CI run exposed host-calendar dependence in the manuscript validator: Kyiv-dated source observations were still tomorrow on the UTC runner. Constructor validation and ingestion now share an explicit Europe/Kyiv calendar, matching the runtime reader. A deterministic midnight-boundary regression also confirms genuinely future observations remain rejected. UTC-host ingestion reproduces the identical artifact; no source dates, content or checks were weakened. The final Node/Python suites were rerun with `TZ=UTC`.
