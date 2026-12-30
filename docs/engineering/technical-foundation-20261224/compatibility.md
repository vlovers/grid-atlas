# F1DB / Content Factory compatibility contract

The default import remains F1DB **v2026.17.0**. The separately audited upgrade
supports stable **v2026.23.0**; the 2027 alpha is deliberately unsupported.
Official release: https://github.com/f1db/f1db/releases/tag/v2026.23.0.
This does not change the archive version attached to an existing dossier.

## Identity and editorial invariants

- Join by `(source=f1db, entity_kind, external_id)`. Internal IDs of existing drivers,
  constructors, circuits, entrants and races survive; names are not join keys.
- No dossier, claim, edition, review, approval, publication receipt, media registry or
  Content Factory implementation is written. All migration bytes 0001–0017 remain unchanged;
  0018/0019 remain reserved for independent PR #438. No new migration is needed here.
- Keep baseline `.17` source observations and checksums. Add `.23` observations separately.
  Identity details and standings can point at `.23`; a dossier remains bound to its original
  release, revision digest and original source locators. Never relabel its facts as reverified.
- Added `historical_identity_details.fields.common_name` is source F1DB `name`, alongside
  `full_name`. It is an additive search attribute; canonical display names stay intact.
- Search aliases are input hints. They neither approve Ukrainian prose nor assert new
  historical identities. The existing 68 reviewed name entries supply derived input forms;
  no editorial name-table file changes. Regenerate with `node scripts/build-search-names.mjs`.
- Source corrections do not renew an editorial receipt. Content Factory must independently
  revalidate any claims depending on corrected facts before its normal publication gates.

## What changes in the audited stable release

The split JSON collection set and top-level collection field sets are unchanged. Existing
canonical driver/constructor/circuit/race IDs remain present. Four driver IDs are added.
The schedule already contained 1,172 races in `.17`; the improvement is completed result
coverage for all **23** 2026 rounds, rather than increasing the schedule's row count.
There are **27,797** result rows rather than **27,665**, and **921** rather than **917** drivers.

Upstream changes include historical corrections, not only 2026 results. The upgrade plan
lists 45 changes affecting fields stored by this application, including the 2021 Turkish GP
date. Other upstream-only changes, such as qualifying-grid or pit-stop fields outside the
current normalized result model, are not presented as newly supported data. The independent
technical/session expansion in #438 must audit and import its own `.23` snapshots before
changing its pin; this branch does not overwrite that work.

## Operator path

Fresh `.17` installations use the unchanged `scripts/import-f1db.sh`. Every importer CLI
checks exact audited archive bytes, in addition to the supplied upstream checksum file.
Reader helpers still accept checksum-consistent synthetic unit fixtures.

For an existing `.17` installation: take a full backup, restore it to a disposable database,
apply/recheck migrations and dry-run the plan first:

```sh
python3 packages/database/scripts/migrate.py
python3 scripts/upgrade-f1db.py \
  --baseline /tmp/f1db-17/f1db-json-splitted.zip \
  --archive /tmp/f1db-23/f1db-json-splitted.zip \
  --checksums /tmp/f1db-23/checksums_sha256.txt \
  --report /tmp/f1db-upgrade-plan.json
```

The plan validates both fixed audited archives, collection fields, old IDs and all importer
contracts. It writes a report; it does not contact PostgreSQL. Add `--apply` only for the
intended database after inspecting the plan. The user's technical work authorization was
used only on disposable local databases during this delivery.

The apply path holds the existing importer advisory lock and executes every stage plus
historical corrections in **one** PostgreSQL transaction. Each changed field must equal
its exact baseline or candidate value; conflicting local corrections or missing rows abort
all candidate-stage writes. Repetition is supported. Identity/details/standings validators
retain their existing fail-closed checks. Sequences may advance on retries/rollback;
existing row IDs and all relationships remain stable.

`F1DB_RELEASE=v2026.23.0 bash scripts/import-f1db.sh ...` is permitted for a **fresh** database;
a populated baseline is refused and directed to the atomic upgrade. Every individual
importer also refuses `.17` downgrade once `.23` is registered. To return to `.17`, restore
its complete backup into a separate database; never delete release rows or edit migrations.
The atomic-upgrade session marker is an operational consistency guard, not an authentication
boundary against a database owner capable of arbitrary SQL.

API classification finality and title counts follow each standings row's audited release:
`.17`/2026 remains provisional; `.23`/2026 is source-reported final. Neither is independent
FIA verification or a recalculation of historical scoring rules.

## Tests

```sh
F1DB_BASELINE_ARCHIVE=/tmp/f1db-17/f1db-json-splitted.zip \
F1DB_CANDIDATE_ARCHIVE=/tmp/f1db-23/f1db-json-splitted.zip \
python3 -m unittest tests.test_f1db_upgrade -v
```

Requires `DATABASE_URL` to disposable PostgreSQL. The test owns a random schema, imports
`.17`, rejects partial upgrade, injects a conflicting local edit, proves whole-transaction
rollback, restores the source value, upgrades twice, compares all 27,797 normalized result
records, checks existing IDs/claim text, and rejects downgrade. Existing CI real-archive
workflow runs it in a separate owned schema while retaining its original `.17` archive.
