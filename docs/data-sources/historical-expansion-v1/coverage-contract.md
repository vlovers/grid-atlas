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

The V1 audit also traverses nested arrays/objects. `nested_fields` aggregates
JSON-pointer-style paths (`*` for array elements), with observed-element
denominators; empty arrays contain no element opportunities. The JSONL matrix
retains actual array indices in `nested_states`, so no field is lost when a
collection contains structured values. Top-level and nested counts stay separate.

`--retained-fields retained-fields.json` records exact JSON source payload
retention separately from typed import support. For example, preserving engine
capacity in `source_payload` does not count as a typed normalized engine capacity
column. The checked mappings describe the accompanying technical importer and
are implementation declarations; disposable database reconciliation is separate.

The report's `circuits` section enumerates all 78 circuits and their 160 source
layouts, exact linked race IDs, observed years and event-specific lengths.
Discontinuous observed years are never expanded into uninterrupted validity
intervals. The JSON release does not contain categorized official circuit record
claims or surveyed historical maps, and the report marks both unavailable.
Existing separately licensed SVG artwork is outside this JSON-archive audit.

Additional consistency checks cover seasonal association duplicates, result year
and round versus the race identity, layout ownership, chassis constructor and
engine manufacturer. Negative lap counts, elapsed times and distances are errors;
signed gap/interval timing deltas are informational because historical qualifying
classification order need not equal time order. Circuit reported event totals are
compared both with all race records and with races having result rows, preserving
scheduled-event differences instead of correcting the canonical source.

Measured against official pinned ZIP SHA-256
`0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8`:
47 collections, 247,570 source rows and 690 top-level fields. See `coverage.json`
for exact counters and findings. Regenerate the full per-entity JSONL matrix with
the command above; it is intentionally kept outside Git because it repeats the
field state vector for every source row.

To reproduce the checked V1 aggregate and complete entity matrix with the same
import-support declarations:

```sh
python3 scripts/audit_historical_coverage.py \
  --archive /private/tmp/grid-atlas-data-assets/f1db-json-splitted.zip \
  --checksums /private/tmp/grid-atlas-data-assets/checksums_sha256.txt \
  --expanded-fields docs/data-sources/historical-expansion-v1/expanded-fields.json \
  --retained-fields docs/data-sources/historical-expansion-v1/retained-fields.json \
  --output /private/tmp/coverage.json \
  --entity-matrix /private/tmp/entity-matrix.jsonl
```

The measured source archive has 1,166 races with classification rows out of
1,172 race calendar records. The remaining six are calendar entries without
results in this pinned mid-season release. The audit contains 45 informational
signed qualifying timing deltas and six informational circuit-total/calendar
comparisons reconciled by result-bearing event counts. There are no errors or
warnings in the implemented checks. This is source-internal consistency evidence,
not comprehensive independent historical validation.
