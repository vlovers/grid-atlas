# Search contract

`GET /api/drivers`, `/api/constructors` and `/api/circuits` retain their existing envelopes,
limits and paging. Search uses source `name`, `fullName`, canonical display name and external
ID; circuit previous names and place names are additional hints. History Atlas and Time
Machine already use these endpoints and inherit the fixes.

`GET /api/search?q=...&limit=50&offset=0` searches drivers, constructors, circuits, entrants,
races and seasons. Results contain `kind`, `id`, `name`, `external_id`; kinds disambiguate
separate identity spaces. `/uk/search` and `/en/search` provide keyboard-operable links,
locale-preserving forms and pagination. Search results are noindex with a query-free
localized canonical; no dossier bodies, private claims or draft text are indexed.

Ranking: normalized exact name/ID/alias, phrase prefix, phrase fragment, unordered token
prefixes, phonetic equivalence, then bounded spelling suggestions **only when no direct
match exists**. Spelling suggestions allow one edit at four characters and two at eight,
including adjacent transposition; short terms are not fuzzed. Returned names remain source
names. The UI does not silently redirect to a fuzzy match. Matching is literal rather than
SQL wildcard interpretation; `%` and `_` still find actual punctuation when used alone.

Normalization uses Unicode NFKD, diacritic removal, explicit Latin ligatures, punctuation
separation and Ukrainian transliteration. Existing reviewed Ukrainian names, surname cases,
and a small input-only spelling-variant list augment this. This is **not** a claim that
all conventional Ukrainian spellings for all 917 drivers are known. Ambiguous surnames or
transliterations return multiple labeled identities. Further attested aliases can be added
without changing canonical IDs, prose or name approval states.

Catalogue ordering is UTF-8 byte order (`COLLATE "C"` in PostgreSQL and `Buffer.compare`
in Node), then stable ID. Global ties also use kind. Matching runs in the server with a
small identity projection, independently of PostgreSQL's database locale, ICU version or
OS locale. No locale extension/index is required. Consequently all installations, including
existing databases, use the same catalogue and ranked-search ordering after API rollout.
This intentionally replaces environment-dependent linguistic alphabetical order.

Catalogue stats are still computed only for the selected page. Query results and database
projections are not cached. A 4,096-entry cache stores only pure normalized strings, keyed
by every current source field and input hint; corrected names take effect on the next query.
Tests exercise correction visibility and eviction. The current full archive has only a few
thousand searchable identities. Projection and scoring are linear in identity count: measure
again before orders-of-magnitude catalogue growth; thousands of editorial articles do not
increase this search projection.

`node scripts/audit-archive-search.cjs ARCHIVE CHECKSUMS API_ORIGIN OUTPUT` validates the
checksum-verified source archive. It checks every driver/constructor/circuit common/full name,
reverse token order and stripped accents through the catalogue APIs, plus every canonical
identity in all six global-search kinds. Existing real-archive CI publishes its JSON receipt.
Reviewed Ukrainian forms, typo boundaries, literal punctuation, relevance, live corrections,
prototype-named IDs and cache eviction have separate unit/integration/browser coverage.
