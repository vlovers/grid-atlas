# Drivers production checkpoint — 25 December 2026

Branch: `content/drivers-production`. Worktree: `/private/tmp/grid-atlas-drivers-production`.
Base: `e16d6ef270b98c713818b99da7f37b95c9b6e75e` (`integration/content-foundation-v1`).
Stopped at the user's explicit request to finish and push with 3% quota remaining.

## Delivered work

- `DRIVERS_917.csv`: all 917 identities in checksum-pinned F1DB v2026.17.0; all 52 pre-existing bilingual draft identities identified. The 2026.23 archive has additional identities; this requested917 census deliberately preserves the earlier scope.
- Tier S: champions plus explicitly curated historical figures. Tier A: winners,100+ source-reported starts or recent participation. Tier B: remaining archive identities. This is an initial prioritisation, not a claim of completed research.
- Existing driver-only drafts captured read-only from the editorial checkout; hashes/origin in `input-snapshot.json`. No constructor/circuit material or shared Content Factory implementation changed. These captured drafts have NOT all been verified.
- Jim Clark: nine new paired, cited paragraphs;21 paired claims,1260 EN/1119 UK words. Childhood, club racing, early fatal accidents, reliability, Indianapolis collaboration, other disciplines and commemoration expanded. This remains below the Tier S1500-word guide; do not pad to reach a number. Native manuscripts regenerated with the existing renderer. Human review fields remain null, publication remains unpublished.
- Confirmed corrections in the first10: Stewart1969 Spain instead of Monaco in both locales; Fangio unsupported school/metalwork wording removed, Hall evidence bound to neck injury and Nürburgring pursuit,1951 paired scope aligned; Clark final start qualified as world-championship; approved UK names restored for Brabham/Hulme/Häkkinen/Hamilton.
- Existing archive audit passed231 typed assertions and130 paired claims against the actual checksum-pinned ZIP;0 human approvals. Full receipt in `batch-01-validation.json`. This checks schema, evidence parity, current native renders and archive fields, NOT source semantics of every paragraph.

## Independent AI review

A separate reviewer read all21 revised Clark EN/UK pairs and all10 cited source snapshots plus F1DB. The nine additions were supported within their cautious stated scope; no originality/neutrality blocker found. Final reviewer disposition: no remaining concrete blocker found for those21 pairs; AI verified is appropriate, explicitly distinct from human approval. Two requested fixes were applied: world-championship start qualifier and approved Hulme name. This is AI review, never HUMAN_APPROVED. Broader first10 review found the concrete corrections above and these unresolved source limits:

- Brabham: `b2-engineering` and preserved-BT19 part of `b2-legacy`: IMechE PDF fetched but not text-extracted/read.
- Häkkinen: `b2-dtm`: source snapshot has no usable article,200 response does not verify the claim.
- Vettel: RB7-specific technical statement in `b2-2011` and `b2-style`: Red Bull/Newey source empty; retirement team-statement attribution in `b2-aston`: Aston401. Cooper supports general adaptation, not all RB7 details.
- Fangio Cultura403; narrowed early claim now uses readable F1 Hall instead. Graham's early-career sources differ on licence/trial ordering; current wording explicitly attributes the museum version.
- Stewart Rolex403 and Mansell Williams500 remain access limits; readable alternatives cover some associated claims. Do not blanket approve the dossiers.

## Resume exactly here

Batch01 remains the existing10 in `docs/editorial/biography-expansion-batch-2/manifest.json`: Fangio, Clark, Graham Hill, Brabham, Stewart, Fittipaldi, Lauda, Mansell, Häkkinen, Vettel. Clark is expanded and independently AI verified; the other nine have not received the requested full Tier S expansion. No ten-biography batch is claimed complete. Start with the unresolved source-dependent claims above, then deepen the nine biographies using compact fact sheets and existing drafts. Keep human review sidecars empty until a real accountable reviewer acts.

Next: local private EN/UK rendering on the actual archive is STILL PENDING. No public biography insertion or publication was performed. Use the existing private preview facility and rendering callback; do not bypass human publication gates. No whole-project regression/build was run for this content checkpoint.

Existing targeted command (from this worktree):

```sh
python3 scripts/audit_driver_biography_batch2.py \
  --archive /private/tmp/grid-atlas-foundation-assets/v2026.17.0/f1db-json-splitted.zip \
  --checksums /private/tmp/grid-atlas-foundation-assets/v2026.17.0/checksums_sha256.txt
```

Resource checkpoint:56 existing source URLs fetched once plus3 Clark additions, using existing Content Factory cache. Raw articles stay ignored; `source-access.json` records outcomes. Exact token usage is unavailable. A meaningful first10 production throughput estimate is pending completion of those10; do not infer throughput from these preparation/review steps.

## Added on 29 December 2026: four drivers of F1DB v2026.23.0

The owner asked for them to join the queue. They are the last four rows of `DRIVERS_917.csv`, which now holds 921 drivers; the file name and the earlier 917 rows are unchanged. No text was written.

- `rafael-camara` (tier A): four race starts for Haas in 2026, from São Paulo to Abu Dhabi.
- `freddie-slater` (Audi), `gabriele-mini` (Alpine), `nikola-tsolov` (Racing Bulls), tier B: first practice sessions only, no race start. Do not describe them as race participants.

They exist only in v2026.23.0, so audits against the v2026.17.0 archive do not know them. SHA-256 of the newer archive: `05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e`.
