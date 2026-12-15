# Pinned F1DB importers

Dependency-free Python / psql loaders for official **F1DB v2026.17.0** split JSON. Apply the versioned database migrations first, export `DATABASE_URL`, and run from the repository root using the same archive and checksum file for every stage:

```sh
bash scripts/import-f1db.sh /path/to/f1db-json-splitted.zip /path/to/checksums_sha256.txt
```

Import order follows foreign keys. Expected pinned counts: 77 seasons; 917 drivers; 187 constructors, 830 entrants and 78 circuits; 1,172 races; 27,665 result rows. CI downloads the official assets and imports each stage twice into disposable PostgreSQL. See [measured audit](../../docs/beta-audit.md).

Each loader verifies SHA-256 against the published checksum file, validates the fields it consumes and imports transactionally. The release tag/asset digest is registered and cannot silently change. Driver, constructor, entrant, circuit and race identities retain per-record source observations. Existing result values and curated display names are not overwritten. After migration 0017, repeating the race-result import backfills only source-reported pole/fastest-lap flags and their release/locator/record hashes. It refuses mismatched existing result identities, including concurrent conflicting writes, and repeated identical flags are a no-op. It is not a general reconciliation report or proof that edited result values equal upstream. See [flag semantics and migration](../../docs/data-sources/circuit-result-flags.md).

`audit_silverstone_release.py --archive ... --checksums ...` checks the six named constructor IDs against the pinned archive. `packages/database/scripts/audit-lineage-manifest-identities.py FILE.json` resolves exact source/kind endpoints in an imported database without persistent changes. The separate proposed importer never verifies historical claims; independent editorial review remains mandatory.

Limitations: field validation is narrower than full JSON Schema / historical semantic verification. Source standings, layouts and session snapshots are imported, but historical scoring rules are not independently recomputed. No exact race chassis/model fitment, lap-by-lap source, chronology-to-lineage inference, legal entity reconciliation or multi-release upgrade policy is supplied. Do not change the release pin without a new audit and reviewed reconciliation plan. Checksums prove byte agreement, not historical truth.

## Historical Data Expansion V1

The pinned wrapper now also imports the canonical technical catalogue and
seasonal entrant associations (`import_technical_catalog.py`), 19 race-session
collections (`import_race_sessions.py`), and the explicitly unapproved primary
technical research pilot (`import_technical_assertions.py`). Apply append-only
migrations 0018/0019 first; `scripts/import-f1db.sh` does this automatically.
Exact race chassis/engine-model fitment remains unknown; seasonal links must not
be used to infer it. No new public technical API or approval state is introduced.

See [measured coverage, source semantics, reproduction and limitations](../../docs/data-sources/historical-expansion-v1/README.md).
