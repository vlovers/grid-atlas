# Historical coverage measurement contract

The executable `scripts/audit_historical_coverage.py` reads the official split JSON
ZIP only after the existing checksum/archive integrity audit succeeds. It does
not contact or modify PostgreSQL, the API, editorial manuscripts or the website.
F1DB attribution remains CC BY 4.0; see the [source register](../README.md).

```sh
python3 scripts/audit_historical_coverage.py \
  --archive /private/tmp/grid-atlas-data-assets/f1db-json-splitted.zip \
  --checksums /private/tmp/grid-atlas-data-assets/checksums_sha256.txt \
  --output /private/tmp/historical-coverage.json \
  --entity-matrix /private/tmp/historical-entities.jsonl
```

`--expanded-fields path.json` optionally declares newly implemented import
support as a JSON object mapping source collection names to source field names.
This produces comparable before/after supported populated-cell counts against
the inspected `8df2c219` baseline. Such counts measure implemented import support;
they are **not** measured PostgreSQL occupancy or public API/UI coverage. A raw
source-observation hash does not mean all fields in that record are imported.
Actual database/API/rendering parity needs the existing `audit-encyclopedia.py`
against an imported archive and running application.

Every collection and every top-level source field receives a denominator of all
rows in that collection. The JSONL matrix enumerates the same field set for each
record, preserving missing keys, explicit null, empty string, empty array, empty
object, false, true, numeric zero, and other populated values separately. Objects
and arrays remain structured values; the audit does not pretend that an array
has the same semantics as a scalar. No missing value is converted to zero.
Coverage is the share of nonempty source values, including true/false/zero.
It is not a score of historical accuracy or research completeness.

Race-linked collections include per-season source-row counts, distinct represented
race IDs, and canonical race IDs without rows. A missing row does not prove the
session never occurred. The all-races denominator is useful to inspect availability
and does not assert historical applicability, particularly for sprint sessions,
qualifying formats, lap timing and pit stops.

The validator checks declared foreign-key references, natural identities and
classification display order, ISO dates, birth/death ordering, race date versus
season, and closed year intervals. All undeclared `*Id` fields are listed as
unmapped; unavailable reference targets are explicitly reported as unmeasured.
Shared-car race winners retain separate result rows; tied numeric positions are
not declared duplicates. This audit does not recalculate titles or compare
race-point sums to championship classifications: historical dropped scores,
shared drives, scoring changes, sprint points and deductions require separate
rule-specific reconciliation.

Exit statuses: `0` means no error in the implemented checks; `2` means the report
was written and contains integrity errors; `1` means the audit could not complete.
A successful audit is not independent historical approval, proof of source
freshness, license clearance for images, or deployment acceptance.
