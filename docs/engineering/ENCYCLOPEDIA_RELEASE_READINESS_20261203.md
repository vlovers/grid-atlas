# Encyclopedia release readiness — 3 Dec 2026

Scope: circuit dossiers (PR #425), the driver and constructor archive, and every public route in EN and UK. Evidence comes from a disposable PostgreSQL 17 database loaded twice from the pinned F1DB v2026.17.0 archive (checksum verified), the production API and web builds, and Playwright Chromium. Nothing was deployed or merged. This PR is stacked on `release/circuit-content-78`; retarget it to `main` after #425 merges.

## Result
**Not yet releasable.** The archive routes pass every automated check. Release is blocked by the items under "Blockers", none of which is a defect in this PR.

## What was audited and how
| Area | Method | Result |
|---|---|---|
| Archive vs F1DB | `scripts/audit-encyclopedia.py` (existing) over every entity, season API and EN/UK profile; API circuits vs pinned facts (78) | passed; 78/78 circuit name, race count, first and last season match |
| Routes | `scripts/audit-encyclopedia-routes.py` over all 4,888 sitemap URLs (2,444 per locale) | 0 violations after fixes |
| Routes outside the sitemap | 6,208 linked targets (explorer 6,184, moment stories 20, atlas 2, time machine 2) | all return 200 |
| Internal links | 3,000 random links with query strings, from 30,602 unique | 3,000 return 200, no soft 404s |
| Language switch | every one of 11,096 crawled pages | links to its counterpart page |
| Layout | 23 routes × 6 widths (320, 375, 390, 430, 768, 1280) × EN/UK = 552 loads | 0 horizontal overflow, 0 console or page errors, 0 duplicate requests, at most 28 requests per page |
| Performance | slow 4G, 4× CPU, 390px, 12 routes | LCP 0.65–1.6 s, CLS 0 after fix, 247–371 KB transferred, JS ≤ 176 KB |
| Real-archive browser suite | `playwright.real-archive.config.ts`, desktop and mobile projects | 136/136 each (19 mobile tests were re-run after the machine slept and passed) |

## Defects found and fixed in this PR
1. **No Open Graph or Twitter tags on any page** (4,888 of 4,888). Added `withSocial` in `lib/seo.ts`, used by entity, list, circuit, story, home and time-machine metadata. Tags carry the page title, description, canonical URL and locale.
2. **2,092 explorer driver and constructor pages were indexable** with one shared title and description and no canonical. They are now `noindex, follow`.
3. **Moment stories lacked a canonical and used relative hreflang**; time machine had neither. Both now use `routeMetadata`. The existing robots rule for moments is unchanged.
4. **Two constructors named "Racing Bulls"** (F1DB `racing-bulls` and `rb`) had identical titles and descriptions. Constructor titles now carry the season span, in both the layout and page metadata.
5. **Five driver stories shared one description.** Each now names its driver.
6. **Undersized link targets**: up to 320 links per circuit page were under 24px (WCAG 2.2 AA 2.5.8). Links in tables, lists, navigation and external source links now have a 24px minimum.
7. **Layout shift on Ukrainian pages**: CLS 0.197 on a circuit page under the slow profile, caused by the brand fonts swapping in. Metric-matched fallback faces and `font-display: optional` bring it to 0.

## Regression tests added
- `tests/test_audit_encyclopedia_routes.py`: the route audit passes a correct site and reports each of ten defect classes.
- `tests/seo-social-metadata.test.mjs`: social tag content, locale, canonical URL and the no-origin case.
- `tests/real-archive/encyclopedia-release.spec.ts`: tags and hreflang on seven route types, distinct constructor titles, explorer noindex, language switching, reflow at six widths with no console errors, 24px targets, and CLS. On the unfixed code 6 of its 8 tests failed; on the fixed code all pass.
- CI: `real-archive.yml` now runs the route audit in the existing server step and uploads its report.

## Compatibility
- **Circuit dossiers and drivers:** circuit pages link to driver, constructor, season and race pages, and every link resolves. Dossier text renders on all 78 circuit routes and uses the same automated edition gate as the rest of #425.
- **Constructor editorial dossiers:** not on this branch. `/editorial/constructors` is development-only and returns 404 in production, so constructor dossiers cannot be checked here. They should reuse the circuit pattern: digest-bound automated edition, `withSocial` metadata, and the shared styles.
- **Files this PR shares with the constructor work:** `lib/seo.ts`, `lib/entity-seo.ts`, `constructors/[id]/page.tsx` (title only), `app/styles.css`, `fonts.css`, `tokens.css`. No constructor dossier or manuscript file is touched.

## Remaining blockers and risks
1. PR #425 is not merged; this PR depends on it.
2. Constructor dossiers are not integrated or audited.
3. 830 entrant pages are indexable but have no inbound links and are not in the sitemap (the sitemap includes entrants only through published lineage edges, and none exist). They are orphans by design; consider `noindex` until lineage is published.
4. Invalid explorer evidence URLs (for example without a year) return HTTP 200 with a not-found view, because the segment streams. They are `noindex`, but they are soft 404s.
5. Server-rendered HTML for `/atlas` and `/time-machine` contains a second `<h1>` from the loading fallback; it is replaced on hydration (one `<h1>` afterwards).
6. The archive CI job failed once on the F1DB download (`curl` error 618) and passed on re-run; it depends on GitHub release availability.
7. Release gates in `RELEASE_CHECKLIST.md` and issue #104 (real-origin smoke, hosting, TLS, secrets, backups, observability) are not covered here.
8. Numbered-turn guides stay hidden without a dated numbered map, as in #425.
