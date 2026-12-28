# Driver publication gate (proposal, OFF by default)

> **Status: proposal and dry-run tooling only. Nothing here is enabled.** No driver becomes publishable through this
> gate. The human-review path (`scripts/editorial_review.py`, `scripts/export_approved_editorial.py`,
> `apps/api/scripts/publish-editorial.cjs`, migration `0012` AI-lane constraint) is unchanged and remains the only
> active path. The 2026-12-01 owner decision (`APPROVED_RELEASE_PIPELINE.md`) covers **circuit editions only**; this
> document does not extend it to drivers. That is a separate owner decision (see the list below).

## What exists

- `scripts/driver_publication_gate.py` — read-only dry run. Prints a JSON report to stdout. It has no output option,
  writes no file, edits no dossier, review record, release file or database. `GATE_ENABLED = False` is a constant;
  `publication_authorized` is always `false`, even when every check passes (`would_pass_if_enabled`).
- `tests/test_driver_publication_gate.py`, fixtures in `tests/fixtures/driver_publication_gate/` (synthetic data, not
  history).
- Run: `python3 scripts/driver_publication_gate.py --en en.json --uk uk.json --assertions assertions.json
  --verification verification.json --facts f1db-facts.json [--revocations log.jsonl] --as-of YYYY-MM-DD [--require-pass]`.
- No real driver is evaluated here: `docs/editorial/drivers/v3-batch-01` is not on `main`. After PR #433 lands, the
  same command can be pointed at its dossiers (the verification record and assertions must still be produced; none
  exist yet).

## Inputs and the revision digest

The reviewed unit is one revision: EN dossier + UK dossier (sources, claims, evidence locators, gaps) + F1DB
assertions. `revision_sha256 = sha256(canonical_json({en, uk, assertions}))` (sorted keys, no whitespace). Any edit
to any claim, source or assertion changes it, so a decision for an earlier revision is reported as stale and blocks.
Whitespace and JSON key order do not matter; text does.

The verification record (written by an automated verifier, not by this tool) holds: the decision
(`actor: automated`, `decision: automated_verified`, bound digest), per-source records (`fetch_status`,
`http_status`, `fetched_on`, `content_sha256`, per-claim `verdict` of `supports`/`contradicts`/`unsupported`),
the pinned `f1db.archive_sha256` and recorded results, gaps, declared EN/UK name pairs, and reviews.

## Checks (all must pass; any failure is a blocker)

1. Both dossiers pass the existing `validate_dossier` (still unapproved drafts).
2. Decision bound to the exact digest, labelled `actor: automated`.
3. Source verification: every dossier source has a record with fetch ok/200, a sha256 content hash and matching URL.
4. Source-to-claim support: every cited supporting source must have verdict `supports`; any `contradicts` or
   contrary evidence blocks. Non-statistical claims need >= 2 distinct `independence_group`s verified; claims covered
   by a passing F1DB assertion need >= 1.
5. F1DB: the archive file hash must equal the pinned hash; every assertion is re-executed against the archive
   (recorded pass/fail is never trusted).
6. Historical-claim heuristics: superlative, first/only/record and causal wording (EN and UK patterns) requires two
   independent supports. Conflicting-source gaps and any open dossier gap block.
7. EN/UK parity: same claim ids, same sources and evidence flags, same numbers/dates, declared name pairs present,
   no Latin-script name only in UK.
8. Sensitive claims (death, accident, family, health, legal; EN and UK patterns, plus topic `death`) need a
   `human`/`person` review bound to the digest; AI or automated review alone blocks.
9. Revocation: a matching revoke/withdraw record blocks that digest.
10. Editorial approval (owner decision 2026-12-29): a review with `actor: human`, `kind: person`, `decision: approved`,
    `claim_ids: all`, bound to this digest. Automated verification never replaces it.
11. Picture rights: `media` lists every picture (empty when there are none). Each needs a `rights_review` by a named
    person, `decision: confirmed`, for the same file hash.
12. Any malformed input fails closed (exit 1).

## Actor labelling

`actor` is `automated` or `human`. `human` requires `kind: person` and a named person whose name does not look like a
model/script; an AI output labelled human is an error. Revocations and reviews use the same rule.

## Revocation / withdrawal format

Append-only JSONL, one record per line, hash-chained (`prev` = sha256 of the previous raw line, first = 64 zeros):
`schema_version, driver_id, revision_sha256, action (revoke|withdraw), actor, by, recorded_on, reason, prev`.
`format_revocation()` only returns the line; an operator appends it. Altering or deleting earlier lines breaks the
chain and fails closed. A revocation is bound to one digest and is permanent for it; republishing requires a new
revision, new digest and new decision. Wiring revocation into the API unpublish path is not done here.

## Threat model

| Threat | Mitigation | Residual |
|---|---|---|
| Edit after verification | Digest binding | None for covered fields; media/rights not covered |
| Verifier or record lies about F1DB | Assertions re-executed; archive hash pinned | Pin must be set by owner |
| AI reviewer posing as human | Label rules; sensitive claims need human | Name heuristics are weak; real identity needs repo review |
| Fabricated source verification | Hash + status recorded | **Not detected here**: the record is trusted input unless the fetch is re-run by independent CI |
| Source says X but claim says Y | Verdict per claim | Verdict quality comes from the verifier (AI); regex checks are only heuristics |
| Missed contested/sensitive claims | Conservative regexes, any open gap blocks | False negatives possible (e.g. euphemism); false positives are intended |
| Tampered revocation log | Hash chain | Tail truncation undetectable without an external anchor |
| Accidental activation | Constant `False`, no write path, no CI hook | Enabling is a separate reviewed change |

## What is NOT enabled

No config, flag, workflow, release file, migration, API or UI change. No driver is marked verified. Migration `0012`
still forbids publishing AI-reviewed content. `export_approved_editorial.py` and the publisher still accept only the
human-validated path. This PR does not touch `docs/editorial/drivers/**` or `docs/editorial/releases/**`.

## Owner decisions required before any rollout

1. Decided 2026-12-29: drivers do not follow the circuit policy. The mechanism may be merged, but editorial approval by
   a person and legal limits stay mandatory, and an unapproved biography is never published automatically.
2. Who/what runs the independent verifier, and whether CI re-fetches sources rather than trusting the record.
3. Where the verification record and revocation log live, and where the pinned F1DB hash is set.
4. A forward migration for an automated review lane (never edit 0012), and how the export/publish scripts consume the
   decision and the revocation log.
5. Public wording on driver pages (as for circuits: checked automatically, no human editorial review).
6. Thresholds: independence groups, the regex vocabulary (needs native-speaker review for UK), gap policy.
7. Media/image rights remain a separate human gate.
8. Pilot scope (e.g. batch of 5) and how revocation is triggered and audited.
