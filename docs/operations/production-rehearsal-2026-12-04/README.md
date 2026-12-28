# Local production-container rehearsal — 4 December 2026

Full-stack verified implementation: `29fed0e98e67a891480f551c076f07f47cd72974`, based on unified
encyclopedia main `8df2c219`. Previous image set:
`aba8c63aa960b3e2ebfe3c5e8355ce0236294d8e`. Later receipt/documentation commits do not
change the tested application implementation. A subsequent PostgreSQL bootstrap-only
hardening commit is tested separately on another fresh volume below. All origins here are **localhost**, not public
hosting. Actual public deployments: **zero**.

See the [architecture, cost comparison, exact commands and owner checklist](../production-containers.md).
Coordination with redesign [PR #430](https://github.com/vlovers/grid-atlas/pull/430#issuecomment-7408457843)
confirmed disjoint file ownership; no frontend redesign was incorporated.

## Acceptance evidence

| Check | Actual result |
| --- | --- |
| Clean container deployment | Four built, revision-labelled images; private PostgreSQL 17, Next standalone, Nest, HTTPS proxy, encrypted backup worker and monitor healthy. No host database port. |
| Encyclopedia | [265 identities / 530 EN/UK pages](encyclopedia.json); 78 circuits + 187 constructors, exact checked dossier prose/source references, numerical relationships, canonical/hreflang and 4,890 sitemap entries. No missing dossier or source-reference failure. Public-origin verification remains false. |
| Runtime security | [Receipt](container-acceptance.json): headers, 405 on attempted POST, 127 rate-limited burst requests returning 429 despite spoofed X-Forwarded-For; runtime writes/CREATE/private principals/private publication functions denied. |
| Fresh bootstrap hardening | [Separate receipt](bootstrap-security.json), revision `917b2c84`: another fresh PostgreSQL volume created all three scoped roles, and real TCP runtime authentication confirmed read-only/no-superuser/no-role-or-database-creation privileges. Role passwords are read through psql environment variables, absent from argv. The Node image used for this authentication-only probe is the previously verified unchanged application image. |
| Imported archive | 917 drivers, 187 constructors, 78 circuits, 1,172 races, 27,665 results, 17 migrations. Existing importers and published checksum list plus fixed ZIP hash. |
| Persistence / recovery | [Receipt](recovery.json): database-container recreation preserved logical fingerprints; encrypted 2,230,504-byte backup restored into a fresh database; effective table/function ACLs and data matched; overwrite refused; repeat import unchanged. |
| Deployment / rollback | [Image receipt](release-rollback.json): activated `29fed0e9`, then rolled back to `aba8c63a`; actual running API/web/database/backup/monitor image IDs match the recorded previous set. HTTPS smoke and data/effective ACL fingerprints unchanged, using the same verifier revision before and after. |
| Actual Chromium | [Browser receipt](browser/browser.json): Ferrari EN at 320px, AVUS UK at 1440px, Senna UK at 320px; no horizontal overflow/page errors, correct canonical/language alternates; driver archive synopsis present. |
| Driver functionality | Actual driver pages, search, constructor search and standings successful; existing fixture browser/API suites additionally exercise published-article and unavailable-article behavior. No unpublished biography is presented as approved. |

Screenshots: [constructor, 320px](browser/constructors-en-320.png),
[circuit, desktop](browser/circuits-uk-1440.png),
[driver, 320px](browser/drivers-uk-320.png).

## Exact regression commands and outcomes

Host commands used Node **24.21.0**, pnpm **10.18.3**, Python **3.13**. PostgreSQL
fixtures used a separate disposable `grid-atlas-infra-api-tests` container, not the
imported archive or production credentials. The local Docker Linux/aarch64 engine
had 5 CPUs and 8,320,163,840 bytes RAM.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | PASS |
| `pnpm check` | PASS; 19 workflows, immutable action pins |
| `pnpm lint` | PASS; zero warnings |
| `pnpm typecheck` | PASS |
| `pnpm test` | **1,065 passed**, no skips |
| `python3 -m unittest discover -s tests -v` | **499 passed**, including 8 operational safety boundaries |
| `pnpm build` | PASS on Node 24; additionally both Docker production builds passed |
| `pnpm test:integration` with disposable `DATABASE_URL` | **99 passed / 1 opt-in skipped** |
| `RUN_EDITORIAL_PUBLICATION_DB_ACCEPTANCE=1 node --test apps/api/test/editorial-publisher.integration.cjs` after migrations, same disposable DB | **1 passed**; all 100 API cases executed across the two commands |
| `GRID_ATLAS_NEXT_DIST_DIR=.next-test pnpm exec playwright test` with disposable `DATABASE_URL` | **562 passed**, desktop/mobile/WebKit; this is the browser execution portion of `pnpm test:browser` after its build |
| `python3 scripts/audit-doc-links.py --json` | PASS; 0 broken links |
| `git diff --check` | PASS |
| `python3 infra/recovery-drill.py --env /private/tmp/grid-atlas-release-test/config.env --output /private/tmp/grid-atlas-release-receipts/recovery.json` | PASS |
| `python3 infra/verify.py --env /private/tmp/grid-atlas-release-test/config.env --output /private/tmp/grid-atlas-release-receipts` | PASS; all 530 localized dossier routes through real HTTPS |
| `node infra/browser-smoke.mjs https://localhost:18445 /private/tmp/grid-atlas-release-receipts/browser` | PASS; real imported archive, no fixture server |

Initial host tests were retried with Node 24 and localhost socket permission, rather
than suppressing sandbox failures. The first browser attempt lacked its required
disposable DATABASE_URL; configuring it and rerunning the existing suite passed.
The first restore fingerprint compared raw ACL representation; PostgreSQL correctly
normalizes explicit owner-only ACLs to default ACLs. The final drill compares sorted
effective defaults and explicit ACLs, including private SECURITY DEFINER functions.
Backups preserve ACLs; `--no-acl` is deliberately not used.

## Resource observations and boundaries

[Twelve bounded resource samples](resource-samples.json) during the deployment/import
sequence observed a maximum summed ~349 MiB across sampled stack/maintenance
containers. Per-service sampled maxima: web ~133 MiB, API ~54 MiB, PostgreSQL ~88 MiB;
one database sample used ~100% of one CPU. The post-route-check snapshot in
`container-acceptance.json` was ~478 MiB total, including web ~251 MiB and DB ~106 MiB.
These are observations on a local ARM VM, not a peak-load benchmark, amd64 acceptance,
capacity guarantee or justification to eliminate operational memory headroom.

## Remaining release gates

No infrastructure was purchased/provisioned and no domain registered. Public DNS,
trusted CA issuance/renewal, selected-host amd64 rehearsal, external uptime/TLS
monitoring, alert delivery, off-host object-storage credentials/retention and a
remote restore drill remain owner tasks. The local backup explicitly records
`offsite_copied: false`; no off-host delivery is claimed.

Independent engineering/security review has not been fabricated or completed by
the implementer. The PR requires that review and owner approval before merge.
Deployment remains disabled pending the redesign and applicable issue #104 gates.
No mandatory human historical-text approvals are introduced.
