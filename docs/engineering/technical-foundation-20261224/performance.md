# Measured performance and scaling

Node 24.21.0, pnpm 10.18.3, PostgreSQL 17.11, local Apple Silicon, genuine full
F1DB `.17` archive plus separately restored/upgraded `.23`. These are local warm
observations, with concurrent verification activity, not production capacity/SLA claims.
No production connection or fabricated historical fixture was used for SQL/API/page timings.

## Confirmed improvements

| Path | Before | After | Method |
| --- | --- | --- | --- |
| Sitemap enumeration | median 645 ms | median 279 ms | Four measured warm samples after warm-up; same 2,445 paths and 97 real API reads; `performance.json` |
| Warm repeat `.23` result import | median 2.337 s | median 2.463 s | Three measured alternating pairs after excluded warm-up; original `origin/main` versus final guard; same 27,797 rows; `repeat-import.json` |

Sitemap now runs at most four independent enumerations concurrently; individual pagination
and fail-closed completeness checks remain unchanged. It emits the same 4,890 localized
URLs. Search and noindex exploration URLs remain outside the map; no fake last-modified
values or private content paths are introduced.

The post-write identity guard now materializes source-ID resolution before comparing
race-result subjects. A fresh-schema regression exposed a prolonged plan in the original
guard (observed query around 60 seconds; complete conflict/repeat test 162.7 seconds).
Materialization preserves all joins, slot matching and both inequality checks while preventing
optimizer reordering across that boundary. The independently reviewed change leaves row locks,
upsert handling and transaction rollback intact. The complete same fresh-schema regression fell from **162.719 s to 43.018 s**; both
runs passed all five tests. `fresh-upgrade.json` records the observed commands and scope.

Warm repeated imports are approximately unchanged, with an observed ~0.13-second cost in
this small sample. This is a deliberate worst-case reliability tradeoff, not a claim that all
imports became faster. A temporary ANALYZE experiment was removed after final comparative
measurements showed its extra work did not pay off with the materialized guard. No persistent
index, extension, new table, weakened check or additional migration was introduced.
The JSON contains alternating original/final psql timing receipts, with the warm-up excluded.

## SQL, API and large tables

`sql-plans.json` contains actual `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` plans for every
career read on Michael Schumacher and Ferrari, plus existing index definitions. Both careers
perform **four SELECTs and two transaction statements**, independently of number of result
rows or related drivers. This is not one round-trip per historical race. Recorded SQL
execution times were 0.09/0.68/10.37/4.13 ms for the driver and
0.07/2.22/18.21/23.41 ms for Ferrari. Existing result driver/constructor/race indexes and
standings indexes already serve these paths; no speculative permanent indexes were added.

`performance.json` records ten measured warm HTTP samples per API after two warm-ups,
covering catalogues, common-name/global search, career profiles, circuit technical history,
large 1960 lineups, History Atlas connection API, Time Machine and lineage. Observed p95:

- Driver/constructor/circuit catalogue: 12.9 / 19.5 / 6.6 ms.
- `Jim Clark` common-name search: 18.8 ms; global `Schumacher`: 43.9 ms.
- Schumacher/Ferrari career: 40.5 / 215.6 ms; Monaco technical history: 20.8 ms.
- 1960 lineups / Ferrari connections / comparison / lineage: 10.2 / 32.9 / 15.1 / 14.1 ms.

Ferrari has much more history and a larger response than a typical identity. Its read remains
bounded in query count; serialize/transfer and two aggregate queries are the main observed
costs. No result/page cache was added that could hide editorial withdrawal or corrected data.
Pure input normalization alone has a 4,096-entry content-keyed cache; corrected rows remain
visible immediately. Broader matching costs more CPU than the old SQL substring query that
returned no result for 551 habitual driver names; this is a correctness tradeoff, not a claim
that the former empty-result query became faster.

Actual rendered HTML requests (three warm samples) for driver, team, circuit, History Atlas
and Time Machine had p95 approximately 133 / 157 / 72 / 136 / 89 ms. These are complete HTML
response times, not browser LCP/INP or remote network measurements. Existing browser tests
separately cover keyboard/mobile and network/error states.

Reproduce HTTP and sitemap measurements against a real imported API/web:

```sh
node scripts/benchmark-foundation.mjs http://127.0.0.1:3350 /tmp/performance.json http://127.0.0.1:3351
```

The before sitemap implementation is read from `origin/main`; the receipt's baseline for
this delivery is `8df2c219`. Preserve that ref when reproducing this comparison later.

## Content build growth

The actual 265 bilingual dossier baseline remains unchanged. To test compile growth without
editing those materials or Content Factory, an isolated temporary source copy replaced only
its constructor JSON payload with clearly synthetic, **unpublishable** entries and no
publication editions. Source worktree files, dossiers and reviews were unchanged. Next
production compilation used the same application, dependencies and dynamic route strategy.

| Constructor records in probe | JSON payload | Build elapsed | Outcome |
| --- | --- | --- | --- |
| 187 baseline | 591 KB | 17.3 s | PASS |
| 1,000 synthetic | 2.78 MB | 16.5 s | PASS |
| 5,000 synthetic | 13.94 MB | 24.7 s | PASS |

`build-scale.json` preserves elapsed/resource receipts. Both languages are present in each
payload. Routes remain dynamic: build does not render thousands of dossier URLs. Public
page JavaScript remains around 103 KB shared; dossiers stay server-side. The probe validates
compilation and payload growth, **not** 5,000 independently approved, unique historical
articles, runtime text quality or production memory headroom. Current loaders still bundle
editorial JSON and perform bounded selected-article checks; measure deployed memory/cold
starts before expanding several orders of magnitude. No speculative CMS/Content Factory
rewrite or competing content infrastructure was introduced.

## SEO and missing-content boundaries

Existing UK/EN canonical/hreflang, structured-data escaping, dynamic metadata, source-ID
joins, 404/outage distinctions and publication gates remain in place. The new search page
is noindex and uses a localized canonical without arbitrary search queries. Sitemap
pagination stays exhaustive and refuses partial/invalid API results. Missing source articles
remain distinct from unavailable API responses; no placeholder is marked as approved prose.
Actual-origin canonicals/robots, remote Web Vitals, TLS and Search Console remain deployment
acceptance under #104, not implied by these local measurements.
