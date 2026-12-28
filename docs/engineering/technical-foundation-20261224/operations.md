# Local operations evidence and reproduction

All mutations used the dedicated disposable PostgreSQL 17.11 container
`grid-atlas-foundation-20261224`, localhost port 55424. No user/production database,
Claude worktree, remote host, release workflow or public service was accessed.
The existing deployment/backup implementation in PR #431 was inspected and left separate;
this delivery does not introduce competing backup infrastructure.

## Backup and restore

A full custom-format `pg_dump` of the genuine `.17` archive was restored using PostgreSQL
17 `pg_restore --exit-on-error` into a newly created disposable database. The comparison
covered row count and deterministic whole-row checksum for **all 33 public tables**,
table ACLs and all **17 migration records**. Zero differences; see `recovery.json`.
The backup's SHA-256 is included as an integrity receipt. The backup itself is intentionally
not committed. A separate restored copy underwent the `.23` upgrade tests.

Reproduction with the same dedicated test container:

```sh
docker exec grid-atlas-foundation-20261224 pg_dump -U postgres -d foundation -Fc > /tmp/foundation.dump
docker exec grid-atlas-foundation-20261224 createdb -U postgres foundation_recovery
docker exec -i grid-atlas-foundation-20261224 pg_restore -U postgres -d foundation_recovery --exit-on-error < /tmp/foundation.dump
```

Use new disposable database names on a repeat. Never restore over an existing database.
The original archive's editorial tables were empty; the opt-in upgrade integration separately
inserts and preserves a synthetic claim and checks existing identity IDs. This rehearsal is
not proof of off-host backup retention, production-role secret recovery or deployed RPO/RTO.
Those remain #104 / #431 operator acceptance gates.

## Collation parity

A further full restore used a database created from `template0` with UTF-8 encoding and
`--locale=C`. `scripts/verify-collation.cjs` compared real API controller responses against
the original `en_US.utf8` database: **32 cases, zero differences** across catalogue sorting,
Latin/Unicode/Ukrainian queries, punctuation and global search. `collation.json` records
both actual database collations. API SQL explicitly selects `COLLATE "C"`; Node performs
normalized matching and byte-order ties, so development, CI and production no longer
inherit incompatible catalogue ordering from database creation defaults.

```sh
# DATABASE_URL and COLLATION_DATABASE_URL must refer to two separately restored,
# identical disposable archives with genuinely different database collations.
node scripts/verify-collation.cjs /tmp/collation-report.json
```

## Timeout investigation

No timeout values, assertions or retries were increased. The existing process-startup cases
`local preview requires its ephemeral path...` and `private historical review serves real...`,
plus `the request budget bounds waiting for headers and JSON body`, passed five repeated
runs each while other verification ran. `timeout-repeats.json` records the commands and
outcomes. Complete Node suites also passed without disabling checks. This is observed local
reliability, not a claim that unnamed historical CI flakes cannot recur; a future recurrence
should retain its exact test name, trace and environment.

## Release boundary

No merge, deploy, publication, hosting purchase, production credential access or rule change
was performed. Local checks and a draft PR do not close #104, independent historical/media
review, actual-origin SEO/TLS checks, remote restore or alert-delivery acceptance.
