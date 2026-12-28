# Production containers and operational readiness

Step-by-step commands for staging and production: [RELEASE-COMMANDS.md](RELEASE-COMMANDS.md).

Status: implementation and **local** rehearsal for the unified encyclopedia baseline
`8df2c219`. No public deployment, infrastructure purchase or domain registration is
authorized by this work. The parallel redesign remains outside this PR. Do not
enable the release workflow until its owner approves the final redesign and release.
See [release checklist](../engineering/RELEASE_CHECKLIST.md),
[approved content policy](../editorial/APPROVED_RELEASE_PIPELINE.md) and
[issue #104](https://github.com/vlovers/grid-atlas/issues/104). Automated text
verification remains acceptable; this configuration does not create human approvals
or relax media rights, trusted SQL publication or operational gates.

## Existing configuration and scope

The existing root `compose.yaml` remains the developer PostgreSQL service. Existing
checksum-locked SQL migrations, eight F1DB importers, API readiness/draining,
structured API logging, editorial bundles and publication verifiers are reused.
There was no complete production application/proxy/backup deployment to extend.
`infra/compose.yaml` is the single operational stack; there is no duplicate content
pipeline or database schema. The only web change enables Next standalone packaging
when explicitly requested during image builds. No UI, dossier or media is rewritten.

```mermaid
flowchart TD
  Internet[Future visitors HTTPS] --> Edge[Nginx TLS / security headers / rate limits]
  Edge --> Web[Next.js standalone EN / UK]
  Edge --> API[NestJS read-only archive API]
  Web --> API
  API --> PG[(PostgreSQL 17 private network)]
  Tools[One-shot migrations / pinned F1DB imports] --> PG
  Archive[(Checksum-pinned archive volume)] --> Tools
  PG --> Backup[Read-only pg_dump / age encryption]
  Backup --> Local[(14 local encrypted backups)]
  Backup --> Offsite[Owner-configured off-host object storage]
  Local --> Recovery[Explicit isolated recovery drill]
  Recovery --> PG
  Monitor[Health / backup age / filesystem monitor] --> API
  Monitor --> Web
  Monitor --> Local
  Monitor --> Alert[Optional HTTPS alert webhook]
```

Only proxy ports are published, loopback by default. Web, API and database have
separate internal networks. Maintenance/backup can reach the Internet; the database
cannot. Staging and production use distinct Compose project names, directories,
passwords, age identities, volumes and ports. Prefer a separate staging VPS; project
isolation on the same Docker daemon is not an independent security/failure boundary.

## Hosting choice and cost (checked 2026-12-03)

Recommend an **x86 Linux VPS, 4 shared vCPU, 8 GB RAM, at least 80 GB SSD**, Ubuntu
24.04 LTS/Debian 13, Docker Engine with Compose v2. Prebuild images in GitHub Actions;
do not run Next builds alongside production traffic. The stack limits PostgreSQL to
2 GB, web to 1.5 GB, API to 768 MB, backups to 256 MB, proxy/monitor to 128 MB each;
one-shot imports have 1 GB. This leaves memory for the OS, filesystem cache and
bursts. CPU quotas are ceilings, not reserved dedicated cores. Start without Redis,
Kubernetes or a paid observability stack. See the checked-in rehearsal receipt for
measured local use; it is not a capacity or traffic guarantee.

| Option | Monthly planning estimate | Tradeoff |
| --- | --- | --- |
| Hetzner CX33-class single VPS | €8.49 compute + €0.50 IPv4 + ~€1.70 provider backups + €6.49 object storage = **~€17.18 excluding VAT** | Lowest cost; operator owns OS, PostgreSQL patching, recovery and uptime. Budget €18–25; capacity/region availability must be checked before ordering. |
| Hetzner CPX32 fallback, same CPU/RAM with 160 GB SSD | €35.49 compute + €0.50 IPv4 + ~€7.10 provider backups + €6.49 object storage = **~€49.58 excluding VAT** | Budget ~€50 if the cheaper cost-optimized range is unavailable; compare current regional offers before choosing. |
| DigitalOcean Basic 4 vCPU / 8 GiB / 160 GiB | **$48 compute**, plus backup/offsite charges | More expensive VPS alternative; same operational duties. |
| Render managed apps + Postgres | **~$96** example: two $25/2 GB services, $40/2 GB DB, 20 GB DB storage at $0.30/GB | Less host administration; separate import jobs, backup/export, egress, team plan and staging costs may add to this estimate. Confirm PostgreSQL 17 availability and role/extension restrictions before choosing. |

Prices are estimates, not a quote. Domain, VAT, excess egress and engineering time
are excluded. A separate small staging VPS adds roughly €7–10/month to the first
option. Provider snapshots supplement encrypted logical backups; they do not replace
tested database restoration. Remote retention must be configured on the backup
bucket (for example 30 daily copies); local pruning deliberately cannot delete remote
objects. Put off-host backups in a separate account/provider when practical.

Primary pricing references: [Hetzner June 2026 adjustment](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/),
[IPv4](https://docs.hetzner.com/general/infrastructure-and-availability/ipv4-pricing/),
[backup billing](https://docs.hetzner.com/cloud/billing/faq/),
[DigitalOcean](https://www.digitalocean.com/pricing/droplets),
[Render](https://render.com/pricing).

## Reproduce the complete local deployment

Prerequisites: Git, Python 3.11+, OpenSSL, curl, Docker/Compose, 8 GB free Docker RAM
and ~15 GB free disk for builds. No production credentials are used. Choose unused
ports/directories/project names; initialization refuses to overwrite a directory.

```sh
git switch ops/production-readiness
python3 infra/ops.py init /tmp/grid-atlas-local --project grid-atlas-local --port 18443
python3 infra/ops.py --env /tmp/grid-atlas-local/config.env validate
python3 infra/ops.py --env /tmp/grid-atlas-local/config.env build
python3 infra/ops.py --env /tmp/grid-atlas-local/config.env keygen
python3 infra/ops.py --env /tmp/grid-atlas-local/config.env bootstrap
python3 infra/verify.py --env /tmp/grid-atlas-local/config.env --output /tmp/grid-atlas-receipts
python3 infra/recovery-drill.py --env /tmp/grid-atlas-local/config.env --output /tmp/grid-atlas-receipts/recovery.json
python3 infra/ops.py --env /tmp/grid-atlas-local/config.env status
docker compose --env-file /tmp/grid-atlas-local/config.env -f infra/compose.yaml down
```

The TLS origin is `https://localhost:18443`; the generated 30-day certificate is
self-signed. Scripts explicitly trust that certificate; do not disable TLS checks.
`down` preserves the database/archive/backup volumes. Never add `--volumes` on a
persistent environment. The private initialization directory contains generated
credentials and the recovery identity: preserve it outside Git. Never publish it as
a CI artifact. CI uploads only sanitized verification receipts.

Bootstrap applies all existing migrations and brings the archive to **v2026.23.0**:
the v2026.17.0 baseline is imported once, then `scripts/upgrade-f1db.py` applies the
newer release in one transaction. Never import v2026.23.0 into an empty database: page
addresses contain database ids, and a direct import gives 616 drivers other addresses.
For each release both the published checksum list and a hard-coded archive SHA-256 are
checked, and `scripts/verify-archive-release.py` compares results, standings and career
totals with the official file. Repeat imports are checksum/idempotency
checked. Imports run only as the owner, not the runtime user. Archive/data volume
paths are independent of release images. Text dossiers remain versioned in the
standalone web image, with source references and uncertainties unchanged.

## Secrets, roles and service hardening

`config.env` has nonsecret settings only. `secrets/` is mode 0700; mounted files are
0600. Runtime UID/GID are the non-root deploying user's IDs, so Docker's local
file-secret bind mounts remain readable without making them world-readable. Compose
file secrets are **not encrypted at rest**: protect the host/disk, private operator
backup and SSH access. Docker socket/group access is effectively host-root access.
There is no Docker socket in any application container, and no credentials in images
or workflow inputs. Do not pass password URLs in command lines or CI output.

| Database role | Scope |
| --- | --- |
| `grid_reader` | API-only mounted password; SELECT on archive/public driver content; trusted circuit public view/function only. No writes, CREATE, role membership or private editorial principals. 10-second statement timeout. |
| `grid_owner` | One-shot migrations/imports and scoped grants. Owns application objects; no superuser/role creation/database creation. |
| `grid_backup` | Read-all-data for complete encrypted backups. No application writes. |
| `postgres` | Bootstrap and explicit recovery profile only; never given to the API. |

No PostgreSQL host port is published. SCRAM is used for network authentication.
Inter-container database traffic is private to this host; it is not TLS-encrypted.
Encrypt host disks/backups and use TLS+verification if moving the DB to another host.
App/proxy/tools are non-root, read-only, have bounded tmpfs, dropped capabilities,
PID/memory/CPU limits, no-new-privileges and restart policies. Only the one-shot volume
initializer gets CHOWN; PostgreSQL uses its official root bootstrap/drop-user model.
Use a host firewall/provider firewall allowing SSH from operator addresses and public
80/443 only after authorization. Docker-published ports require firewall rules at the
provider/DOCKER-USER layer; do not assume UFW alone filters Docker port publishing.

Nginx limits HTML to 10 requests/second and API to 20, with 40-request bursts and 429
responses. Asset files are exempt. Limits use the TCP peer, ignoring spoofed forwarded
addresses. With `EDGE=cloudflare` the ranges in `infra/cloudflare-ips.txt` are trusted to
name the reader, and any other source gets 403. GET/HEAD only at this public read-only edge.
HSTS, frame denial, nosniff, referrer/permissions policy and a same-origin CSP are set
on responses including errors. Existing Next inline scripts/styles require
`unsafe-inline`; this is not claimed as a nonce-based CSP. No security feature is
silently disabled for the encyclopedia.

## Future host activation: owner steps, not executed

1. Approve the redesign/candidate and close applicable issue #104 gates; obtain an
   independent engineering/security review of this PR. No human text approvals are
   added. Confirm media rights separately where required.
2. Select a host/region and existing domain; owner provisions it, applies updates,
   firewall, SSH key restrictions and disk encryption policy. Install Docker/Compose,
   Git, Python, OpenSSL, curl and certbot. Create `/srv/grid-atlas/{repository,releases}`
   for the deploying non-root user and clone this repository into `repository`.
3. Initialize separate environment directories with `ops.py init`; build/pull images,
   generate a separate recovery identity per environment. Move an encrypted copy of
   that identity/password directory to the operator's offline password vault before
   relying on backups. The backup service receives only the public age recipient;
   the private identity is mounted only during explicit recovery.
4. Configure `ATLAS_ENVIRONMENT`, canonical `SITE_URL`, unique project name/ports,
   GHCR `IMAGE_PREFIX`, exact `RELEASE_SHA`, off-host rclone destination/config and
   alert webhook. Keep editorial flags at their established defaults unless an
   independently verified trusted-SQL content deployment requires them. Production
   refuses an empty off-host destination. Staging adds noindex/nofollow and disallows
   crawling; use IP restrictions/VPN for private staging.
5. Obtain a real TLS certificate using the owner's existing DNS. Example initial
   HTTP-01 command **before the proxy occupies port 80**:

```sh
sudo certbot certonly --standalone -d archive.example.org --email OWNER_EMAIL --agree-tos --no-eff-email
# Set SITE_URL=https://archive.example.org, HTTPS_PORT=443 and HTTP_PORT=80 in config.env.
# Copy certificate files securely to operator-readable private temporary files first,
# then install as the deployment owner; never chmod private keys world-readable.
python3 infra/tls-install.py --env /srv/grid-atlas/production/config.env --certificate /PRIVATE/fullchain.pem --key /PRIVATE/privkey.pem
```

For renewal, configure certbot webroot `/srv/grid-atlas/production/acme` and its
standard systemd timer; the Nginx HTTP challenge location remains available. Add an
operator-owned deploy hook that securely copies the renewed chain/key and runs
`tls-install.py` as the deploying user. It checks hostname, key match and at least
seven days of validity before testing/reloading Nginx. Rehearse `certbot renew
--dry-run` and alert on certificate expiry externally. No ACME request was made in
this task. Public TLS chain/renewal cannot be accepted using the local certificate.

6. Only after authorization set `BIND_ADDRESS=0.0.0.0`,
   `ALLOW_PUBLIC_DEPLOYMENT=PUBLISH_AFTER_REDESIGN_APPROVAL` and create private
   `owner-release-gates.json`, with the exact candidate `release_sha` and truthful
   booleans `owner_authorized`, `redesign_approved`, `issue_104_gates_passed`,
   `media_rights_verified`, `restore_drill_passed`, `monitoring_configured`. These are
   attestations, not automated proof of operational acceptance. No example file marks
   any gate passed. Run `ops.py ... bootstrap` for the first imported deployment.

## Repeat deployment and rollback

`.github/workflows/deploy.yml` is **manual only**, with no push deployment. Repository
variable `DEPLOYMENT_ENABLED` must equal `true` before even publishing images. Use
protected GitHub `staging` and `production` environments; configure environment vars
`DEPLOY_HOST`, `DEPLOY_USER` and secrets `DEPLOY_SSH_PRIVATE_KEY`,
`DEPLOY_SSH_KNOWN_HOSTS` (verified out of band). No `ssh-keyscan` trust-on-first-use.
Preauthenticate the host for read-only GHCR pulls if images are private. Workflow
builds are linux/amd64; choose x86 hosting. Local ARM images test ARM portability,
not an amd64 production performance guarantee.

Dispatch an exact reviewed **main ancestor SHA** and environment. Candidate images
are SHA-tagged and OCI-labelled; activation checks matching revision labels and
records actual image IDs. Base images/actions are digest/SHA pinned. OS packages are
resolved at build time: rebuilding a tag is not claimed byte-for-byte reproducible.
Promote the already tested image digests; retain current and previous images. Never
retag/rebuild a previously released SHA. Patch base digests through reviewed PRs.

The remote host checks out the exact candidate in a detached release worktree,
pulls images, takes an encrypted backup, reapplies checksum-locked migrations,
recreates services, re-resolves proxy upstreams and performs HTTPS smoke checks.
Release operations use a lock. This is a restart deployment with brief interruption,
**not zero downtime**. Do not prune current/previous images or persistent volumes.

```sh
# Manual equivalent after images are built/pulled and config.env RELEASE_SHA updated:
python3 infra/ops.py --env /srv/grid-atlas/staging/config.env deploy
python3 infra/ops.py --env /srv/grid-atlas/staging/config.env rollback
```

`rollback --with-database` returns the previous code together with the backup taken before
that deployment; the replaced database is kept. `infra/release-rehearsal.py` rehearses it.

New/different migration files block automatic deployment unless the operator has
rehearsed backward compatibility/restoration and explicitly uses `deploy
--allow-migrations`. Automatic application rollback is permitted only with an
identical schema fingerprint. A schema-changing failure stops for recovery; it does
not run down migrations, destroy data or falsely claim rollback. PostgreSQL major
upgrades require a separate dump/restore/compatibility operation.

## Archive upgrade

```sh
python3 infra/ops.py --env /srv/grid-atlas/production/config.env upgrade-archive
```

It takes an encrypted backup and prints its name, imports the pinned releases, checks
the result against the official archive, checks that page addresses are unchanged and
runs the HTTPS smoke test. The site keeps serving meanwhile. The web cache holds API
answers for up to 60 seconds, so old figures may remain that long after the commit.

- Failure before the commit: the release transaction rolls back and the previous
  release keeps serving. Migrations and the repeated baseline import commit separately.
- Failure in the check **after** the commit: the new data is already being served.
  Restore the printed backup and promote it, as described below.

## Backup, recovery and monitoring

Backups run on startup and every 24 hours. `pg_dump -Fc --no-owner` streams
through age authenticated encryption. Completed files get SHA-256 sidecars; a success
manifest is written only after all configured off-host copies succeed. Failures
retry in five minutes. Only successful backups prune the local 14-copy retention.
Monitor checks API readiness, UK web availability, backup age (25 hours), filesystem use
(over 80%), the served certificate (14 days), the last restore check (8 days, not in the
local environment) and server errors: nginx reports every 5xx to it over the private
network, and more than five in five minutes is a problem. It records JSON. The webhook gets
one message after two failed probes, a reminder every six hours and one on recovery. After
every healthy probe it calls the optional heartbeat address, so an outside service notices
a dead server. `.github/workflows/uptime.yml` probes the public site; it is off by default.
The proxy and application stdout are JSON records; PostgreSQL retains native stderr
diagnostics through bounded Docker logs. Host disk/inodes, SSH, OS updates and public
uptime/TLS expiry still need operator/external monitoring. No paid monitoring service
was provisioned. A full host disk can prevent delivery: configure external checks.

```sh
python3 infra/ops.py --env /srv/grid-atlas/production/config.env backup
# Obtain FILE from the private backup manifest; restore never overwrites an existing DB.
python3 infra/ops.py --env /srv/grid-atlas/production/config.env restore FILE.dump.age grid_restore_YYYYMMDD
docker compose --env-file /srv/grid-atlas/production/config.env -f infra/compose.yaml logs --tail 100
docker stats --no-stream
```

Before restoring a remote backup, copy the encrypted file **and its SHA sidecar**
into the private backup volume using the maintenance profile. Restore targets must
be new `grid_restore_*` databases; checksum, decryption and pg_restore errors fail
closed. Compare logical fingerprints, counts and source releases. Promotion of a
restored database is deliberately an explicit incident operation:

```sh
python3 infra/ops.py --env /srv/grid-atlas/production/config.env promote-restore grid_restore_YYYYMMDD
```

It stops the services, checks that the copy is complete, swaps both names in one
transaction and starts the services again. The replaced database is kept as
`grid_replaced_<time>`; nothing is dropped. Aim for **RPO ≤24h**;
RTO depends on off-host fetch/host replacement and must be timed on the selected host.
`restore-check` proves the backup without touching the live database: it takes the off-host
copy, restores it into a temporary database, compares the row count of every table with
the counts stored at backup time and drops only that temporary database.
`infra/systemd` holds a weekly timer.

## Photographs

Page addresses stay `/media/...`. With `MEDIA_ORIGIN` nginx reads them from object storage
and falls back to the copy in the web image. `media-sync` uploads only files that the
published registry lists with the same checksum, and never deletes. Rights approval is
unchanged: an unapproved photograph is not in the registry, so it cannot be uploaded.

## Restore measurements

Local restore measurements are evidence of functionality, not a production RTO SLA.

After any future public activation run the existing verifier against the **actual
public origin**, not localhost or build files:

```sh
python3 scripts/verify-encyclopedia-publication.py --production --web https://archive.example.org --api https://archive.example.org --requests-per-second 6 --output /PRIVATE/production-coverage.json
```

The local receipt always reports zero publicly published dossiers. Production
acceptance additionally needs real TLS, external reachability, source/media gates,
backup destination/restore drill, alert delivery and the approved redesign. This PR
does not claim those owner actions occurred.

Recorded local results, image IDs, restoration checks and browser captures:
[4 December rehearsal](production-rehearsal-2026-12-04/README.md).
