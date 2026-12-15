#!/usr/bin/env python3
"""Reproducible, offline field coverage of a checksum-verified F1DB archive.

Reports source availability, never database/display parity. Optional JSONL matrix
contains a state for every observed field on every record, including missing keys.
No unknowns become zero and no scoring rules or historical starts are inferred.
"""
import argparse
from collections import Counter
from datetime import date
import json
from pathlib import Path
import sys
import zipfile

try:
    from scripts.audit_f1db import audit as integrity_audit
except ModuleNotFoundError as exc:
    if exc.name != 'scripts':
        raise
    from audit_f1db import audit as integrity_audit

STATES = ('missing', 'null', 'empty_string', 'empty_array', 'empty_object', 'false', 'true', 'zero', 'value')
REFERENCES = {
    'driverId': ('f1db-drivers', 'id'),
    'parentDriverId': ('f1db-drivers', 'id'),
    'constructorId': ('f1db-constructors', 'id'),
    'parentConstructorId': ('f1db-constructors', 'id'),
    'entrantId': ('f1db-entrants', 'id'),
    'circuitId': ('f1db-circuits', 'id'),
    'circuitLayoutId': ('f1db-circuits-layouts', 'id'),
    'grandPrixId': ('f1db-grands-prix', 'id'),
    'raceId': ('f1db-races', 'id'),
    'engineManufacturerId': ('f1db-engine-manufacturers', 'id'),
    'engineId': ('f1db-engines', 'id'),
    'chassisId': ('f1db-chassis', 'id'),
    'tyreManufacturerId': ('f1db-tyre-manufacturers', 'id'),
    'countryId': ('f1db-countries', 'id'),
    'countryOfBirthCountryId': ('f1db-countries', 'id'),
    'nationalityCountryId': ('f1db-countries', 'id'),
    'secondNationalityCountryId': ('f1db-countries', 'id'),
    'continentId': ('f1db-continents', 'id'),
    'year': ('f1db-seasons', 'year'),
}

# Explicit main-baseline contract, inspected at 8df2c219. This is implementation
# support, not a claim that a particular running database has imported these rows.
BASELINE_FIELDS = {
    'f1db-drivers': 'id name fullName abbreviation permanentNumber dateOfBirth dateOfDeath placeOfBirth nationalityCountryId secondNationalityCountryId countryId',
    'f1db-constructors': 'id name fullName countryId',
    'f1db-entrants': 'id name',
    'f1db-circuits': 'id name fullName placeName type direction latitude longitude previousNames countryId',
    'f1db-seasons': 'year',
    'f1db-races': 'id year round circuitId officialName date circuitLayoutId courseLength turns laps distance scheduledLaps scheduledDistance direction',
    'f1db-races-race-results': 'raceId positionDisplayOrder driverId constructorId positionNumber positionText driverNumber laps points reasonRetired sharedCar polePosition fastestLap',
    'f1db-seasons-driver-standings': 'year positionDisplayOrder driverId positionNumber positionText points championshipWon',
    'f1db-seasons-constructor-standings': 'year positionDisplayOrder constructorId positionNumber positionText engineManufacturerId points championshipWon',
    'f1db-circuits-layouts': 'id circuitId effective length turns',
}
BASELINE_FIELDS = {key: set(value.split()) for key, value in BASELINE_FIELDS.items()}
MISSING = object()


def state(value):
    if value is MISSING:
        return 'missing'
    if value is None:
        return 'null'
    if value == '':
        return 'empty_string'
    if value == []:
        return 'empty_array'
    if value == {}:
        return 'empty_object'
    if value is False:
        return 'false'
    if value is True:
        return 'true'
    if type(value) in (int, float) and value == 0:
        return 'zero'
    return 'value'


def record_key(row, index):
    if 'id' in row:
        return {'id': row['id']}
    keys = ('year', 'raceId', 'positionDisplayOrder', 'driverId', 'constructorId',
            'engineManufacturerId', 'entrantId', 'lap', 'stop')
    values = {key: row[key] for key in keys if key in row}
    # Index disambiguates legitimate multiple records such as shared cars.
    return {'row_index': index, **values}


def load_collections(archive):
    result = {}
    with zipfile.ZipFile(archive) as bundle:
        for member in bundle.infolist():
            if member.is_dir() or not member.filename.endswith('.json') or member.filename.endswith('.schema.json'):
                continue
            rows = json.loads(bundle.read(member))
            if isinstance(rows, list):
                key = Path(member.filename).stem
                if key in result:
                    raise ValueError(f'Duplicate collection: {key}')
                result[key] = rows
    return result


def check_quality(collections):
    findings, references = [], []
    targets = {(name, key): {json.dumps(row[key], sort_keys=True) for row in collections.get(name, [])
                           if isinstance(row, dict) and row.get(key) is not None}
               for name, key in set(REFERENCES.values())}
    for name, rows in sorted(collections.items()):
        records = [r for r in rows if isinstance(r, dict)]
        fields = set().union(*(r.keys() for r in records)) if records else set()
        for field in sorted(fields & REFERENCES.keys()):
            target, target_key = REFERENCES[field]
            if field == 'year' and name == 'f1db-seasons':
                continue
            if target not in collections:
                references.append({'collection': name, 'field': field, 'target': target, 'status': 'not_checked_missing_target'})
                continue
            orphans = [record_key(row, index) for index, row in enumerate(rows)
                       if isinstance(row, dict) and row.get(field) is not None
                       and json.dumps(row[field], sort_keys=True) not in targets[(target, target_key)]]
            references.append({'collection': name, 'field': field, 'target': target,
                               'checked_nonnull': sum(row.get(field) is not None for row in records),
                               'orphan_count': len(orphans), 'examples': orphans[:10], 'status': 'checked'})
            if orphans:
                findings.append({'severity': 'error', 'check': 'orphan_reference', 'collection': name,
                                 'field': field, 'count': len(orphans), 'examples': orphans[:10]})
        key_fields = None
        if 'id' in fields:
            key_fields = ('id',)
        elif 'positionDisplayOrder' in fields:
            if 'raceId' in fields:
                key_fields = ('raceId', 'positionDisplayOrder')
            elif 'year' in fields:
                key_fields = ('year', 'positionDisplayOrder')
            elif 'parentConstructorId' in fields:
                key_fields = ('parentConstructorId', 'positionDisplayOrder')
        elif name == 'f1db-seasons':
            key_fields = ('year',)
        if key_fields:
            counts = Counter(tuple(json.dumps(r.get(k), sort_keys=True) for k in key_fields) for r in records)
            duplicate_count = sum(n - 1 for n in counts.values() if n > 1)
            if duplicate_count:
                findings.append({'severity': 'error', 'check': 'duplicate_natural_key', 'collection': name,
                                 'fields': list(key_fields), 'count': duplicate_count})
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                findings.append({'severity': 'error', 'check': 'non_object_record', 'collection': name, 'row_index': index})
                continue
            parsed_dates = {}
            for key, value in row.items():
                if value is None or not (key == 'date' or key.endswith('Date') or key in ('dateOfBirth', 'dateOfDeath')):
                    continue
                try:
                    parsed = date.fromisoformat(value)
                    if parsed.isoformat() != value:
                        raise ValueError('Noncanonical date')
                    parsed_dates[key] = parsed
                except (ValueError, TypeError):
                    findings.append({'severity': 'error', 'check': 'invalid_date', 'collection': name,
                                     'key': record_key(row, index), 'field': key, 'value': value})
            if 'dateOfBirth' in parsed_dates and 'dateOfDeath' in parsed_dates and parsed_dates['dateOfBirth'] > parsed_dates['dateOfDeath']:
                findings.append({'severity': 'error', 'check': 'death_before_birth', 'collection': name, 'key': record_key(row, index)})
            if name == 'f1db-races' and 'date' in parsed_dates and parsed_dates['date'].year != row.get('year'):
                findings.append({'severity': 'error', 'check': 'race_season_date_mismatch', 'collection': name, 'key': record_key(row, index)})
            if row.get('yearFrom') is not None and row.get('yearTo') is not None:
                if type(row['yearFrom']) is not int or type(row['yearTo']) is not int or row['yearFrom'] > row['yearTo']:
                    findings.append({'severity': 'error', 'check': 'invalid_year_range', 'collection': name, 'key': record_key(row, index)})
    unmapped = sorted({field for rows in collections.values() for row in rows if isinstance(row, dict)
                       for field in row if field.endswith('Id') and field not in REFERENCES})
    findings.extend(check_consistency(collections))
    return {'references': references, 'unmapped_reference_fields': unmapped, 'findings': findings,
            'not_checked': ['Independent historical truth and row-level primary citations',
                            'Recomputation of changing championship/drop-score rules',
                            'Live PostgreSQL/API/UK-EN rendering parity',
                            'Source staleness relative to newer releases (pin preserved)',
                            'Engine/chassis inferred from constructor or season alone']}


def nested_states(value, prefix='', *, wildcard=False):
    """Describe every nested value without treating missing array items as zero."""
    output = {}
    if isinstance(value, dict):
        for key, item in value.items():
            path = prefix + '/' + key.replace('~', '~0').replace('/', '~1')
            if prefix:
                output.setdefault(path, []).append(state(item))
            for child, states in nested_states(item, path, wildcard=wildcard).items():
                output.setdefault(child, []).extend(states)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            path = prefix + '/' + ('*' if wildcard else str(index))
            output.setdefault(path, []).append(state(item))
            for child, states in nested_states(item, path, wildcard=wildcard).items():
                output.setdefault(child, []).extend(states)
    return output


def check_consistency(collections):
    """Source-internal contradictions only; never rebuild historical scoring."""
    findings = []
    races = {r['id']: r for r in collections.get('f1db-races', []) if isinstance(r, dict) and 'id' in r}
    layouts = {r['id']: r for r in collections.get('f1db-circuits-layouts', []) if isinstance(r, dict) and 'id' in r}
    chassis = {r['id']: r for r in collections.get('f1db-chassis', []) if isinstance(r, dict) and 'id' in r}
    engines = {r['id']: r for r in collections.get('f1db-engines', []) if isinstance(r, dict) and 'id' in r}
    for name, rows in sorted(collections.items()):
        records = [r for r in rows if isinstance(r, dict)]
        if name.startswith('f1db-seasons-entrants') and records:
            keys = sorted(set().union(*(r.keys() for r in records)) - {'rounds', 'roundsText', 'testDriver'})
            counts = Counter(tuple(json.dumps(r.get(k), sort_keys=True) for k in keys) for r in records)
            if any(n > 1 for n in counts.values()):
                findings.append({'severity': 'error', 'check': 'duplicate_seasonal_association', 'collection': name,
                                 'count': sum(n - 1 for n in counts.values() if n > 1)})
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            problems = []
            race = races.get(row.get('raceId'))
            if race:
                for field in ('year', 'round'):
                    if row.get(field) is not None and row[field] != race.get(field):
                        problems.append('race_' + field + '_mismatch')
            layout = layouts.get(row.get('circuitLayoutId'))
            if layout and layout.get('circuitId') != row.get('circuitId'):
                problems.append('layout_circuit_mismatch')
            model = chassis.get(row.get('chassisId'))
            if model and row.get('constructorId') != model.get('constructorId'):
                problems.append('chassis_constructor_mismatch')
            engine = engines.get(row.get('engineId'))
            if engine and row.get('engineManufacturerId') != engine.get('engineManufacturerId'):
                problems.append('engine_manufacturer_mismatch')
            for field in ('laps', 'timeMillis', 'pitStops', 'points', 'courseLength', 'length', 'turns'):
                value = row.get(field)
                if type(value) in (int, float) and value < 0:
                    problems.append('negative_' + field)
            for field in ('gapMillis', 'intervalMillis'):
                value = row.get(field)
                if type(value) in (int, float) and value < 0:
                    findings.append({'severity': 'info', 'check': 'signed_timing_delta', 'collection': name,
                        'key': record_key(row, index), 'field': field, 'value': value,
                        'semantics': 'Signed timing differences can reflect classification order or historical qualifying formats; not an automatic data error.'})
            for check in problems:
                findings.append({'severity': 'error', 'check': check, 'collection': name, 'key': record_key(row, index)})
    counts = Counter(r.get('circuitId') for r in races.values())
    result_races = {r.get('raceId') for r in collections.get('f1db-races-race-results', []) if isinstance(r, dict)}
    classified_counts = Counter(r.get('circuitId') for r in races.values() if r['id'] in result_races)
    for row in collections.get('f1db-circuits', []):
        if not isinstance(row, dict) or 'id' not in row:
            continue
        if row.get('totalRacesHeld') is not None and row['totalRacesHeld'] != counts[row['id']]:
            findings.append({'severity': 'info' if row['totalRacesHeld'] == classified_counts[row['id']] else 'warning', 'check': 'circuit_total_races_disagrees', 'circuit_id': row['id'],
                             'source_total': row['totalRacesHeld'], 'observed_race_records': counts[row['id']],
                             'races_with_result_rows': classified_counts[row['id']],
                             'semantics': 'Recorded races may include scheduled events; investigate before changing source totals.'})
    return findings


def circuit_coverage(collections):
    races = [r for r in collections.get('f1db-races', []) if isinstance(r, dict)]
    layouts = [r for r in collections.get('f1db-circuits-layouts', []) if isinstance(r, dict)]
    result = []
    for circuit in collections.get('f1db-circuits', []):
        if not isinstance(circuit, dict) or 'id' not in circuit:
            continue
        selected = [r for r in races if r.get('circuitId') == circuit['id']]
        configurations = []
        for layout in layouts:
            if layout.get('circuitId') != circuit['id']:
                continue
            events = [r for r in selected if r.get('circuitLayoutId') == layout['id']]
            configurations.append({'layout_id': layout['id'], 'source_length_km': layout.get('length'),
                'race_ids': [r['id'] for r in events], 'observed_years': sorted({r['year'] for r in events}),
                'event_lengths_km': sorted({r['courseLength'] for r in events if r.get('courseLength') is not None}),
                'source_locator': 'f1db-circuits-layouts.json#id=' + layout['id']})
        result.append({'circuit_id': circuit['id'], 'race_rows': len(selected),
            'race_ids_without_layout': [r['id'] for r in selected if r.get('circuitLayoutId') is None],
            'configurations': configurations, 'categorized_official_records': 'not_present_in_pinned_archive',
            'surveyed_historical_maps': 'not_present_in_json_archive',
            'semantics': 'Observed years are not continuous validity periods. Event lengths stay event-specific; no modern dimensions applied historically.'})
    return result


def build_report(collections, digest, *, matrix=None, expanded_fields=None, retained_fields=None):
    expanded_fields = expanded_fields or {}
    retained_fields = retained_fields or {}
    report = {'schema_version': 1, 'source': {'name': 'F1DB', 'release': 'v2026.17.0',
              'asset': 'f1db-json-splitted.zip', 'sha256': digest, 'license': 'CC BY 4.0',
              'url': 'https://github.com/f1db/f1db/releases/tag/v2026.17.0'},
              'measurement': 'source_archive_availability_and_declared_import_support',
              'semantics': {'denominator': 'all rows in each collection; fields are top-level source fields',
                            'nested_values': 'objects/arrays remain structured source values; no inferred scalar facts',
                            'populated': 'value, zero, false or true; empty containers are separate',
                            'import_support': 'declared field allowlist, not measured database rows',
                            'display_parity': 'not measured; run audit-encyclopedia.py against a real imported archive',
                            'matrix_states': list(STATES)},
              'collections': {}, 'circuits': circuit_coverage(collections),
              'unavailable_source_datasets': {
                  'lap_by_lap_timing': 'not present in pinned split archive; fastest-lap classifications are separate',
                  'point_scoring_rule_definitions': 'not present; points and championship standings are source-reported outcomes',
                  'categorized_official_circuit_records': 'not present; quickest observed race lap is not automatically an official circuit record',
                  'chassis_exact_race_fitment': 'not present; chassis and engine models have seasonal entrant associations only'}}
    race_years = {r['id']: r.get('year') for r in collections.get('f1db-races', []) if isinstance(r, dict) and 'id' in r}
    for name, rows in sorted(collections.items()):
        records = [r for r in rows if isinstance(r, dict)]
        fields = sorted(set().union(*(r.keys() for r in records))) if records else []
        field_report = {}
        for field in fields:
            counts = Counter(state(r.get(field, MISSING)) if isinstance(r, dict) else 'missing' for r in rows)
            populated = sum(counts[k] for k in ('value', 'zero', 'false', 'true'))
            baseline = field in BASELINE_FIELDS.get(name, set())
            expanded = baseline or field in expanded_fields.get(name, [])
            field_report[field] = {'states': {k: counts[k] for k in STATES}, 'populated': populated,
                                   'coverage_ratio': populated / len(rows) if rows else None,
                                   'import_support_before': baseline, 'import_support_after': expanded,
                                   'source_payload_retained_after': field in retained_fields.get(name, []),
                                   'display_parity': 'not_measured'}
        nested_counts = {}
        for row in records:
            for path, states in nested_states(row, wildcard=True).items():
                nested_counts.setdefault(path, Counter()).update(states)
        if matrix:
            for index, row in enumerate(rows):
                matrix.write(json.dumps({'collection': name, 'key': record_key(row, index) if isinstance(row, dict) else {'row_index': index},
                                         'states': {field: state(row.get(field, MISSING)) if isinstance(row, dict) else 'missing' for field in fields},
                                         'nested_states': nested_states(row)},
                                        sort_keys=True, ensure_ascii=False) + '\n')
        season_counts = Counter(str(r.get('year', race_years.get(r.get('raceId')))) for r in records
                                if 'year' in r or r.get('raceId') in race_years)
        represented_races = {r['raceId'] for r in records if r.get('raceId') in race_years}
        report['collections'][name] = {'rows': len(rows), 'fields': field_report,
            'season_row_counts': dict(sorted(season_counts.items())),
            'nested_fields': {path: {'observed_elements': sum(counts.values()), 'states': {k: counts[k] for k in STATES},
                'denominator': 'observed nested values only; missing or empty arrays add no elements'}
                for path, counts in sorted(nested_counts.items())}}
        if 'raceId' in fields:
            report['collections'][name]['race_availability'] = {
                'represented_races': len(represented_races), 'canonical_races': len(race_years),
                'race_ids_without_rows': sorted(set(race_years) - represented_races),
                'semantics': 'No rows is source absence, not proof the session did not occur; all races denominator does not imply historical applicability (e.g. sprints).'}
    report['quality'] = check_quality(collections)
    report['summary'] = {'collections': len(collections), 'rows': sum(len(rows) for rows in collections.values()),
                         'fields': sum(len(c['fields']) for c in report['collections'].values()),
                         'populated_source_cells': sum(f['populated'] for c in report['collections'].values() for f in c['fields'].values()),
                         'supported_populated_cells_before': sum(f['populated'] for c in report['collections'].values() for f in c['fields'].values() if f['import_support_before']),
                         'supported_populated_cells_after': sum(f['populated'] for c in report['collections'].values() for f in c['fields'].values() if f['import_support_after']),
                         'raw_retained_populated_cells_after': sum(f['populated'] for c in report['collections'].values() for f in c['fields'].values() if f['source_payload_retained_after'])}
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--checksums', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--entity-matrix', type=Path, help='Optional full entity/field JSONL matrix (can be large)')
    parser.add_argument('--expanded-fields', type=Path, help='JSON mapping collection names to newly imported source fields')
    parser.add_argument('--retained-fields', type=Path, help='JSON mapping of raw source_payload retention, separate from typed import support')
    args = parser.parse_args()
    try:
        integrity = integrity_audit(args.archive, args.checksums)
        expanded = json.loads(args.expanded_fields.read_text()) if args.expanded_fields else {}
        if not isinstance(expanded, dict) or any(not isinstance(k, str) or not isinstance(v, list) or any(not isinstance(f, str) for f in v) for k, v in expanded.items()):
            raise ValueError('Expanded fields must map collection names to lists of field names')
        retained = json.loads(args.retained_fields.read_text()) if args.retained_fields else {}
        if not isinstance(retained, dict) or any(not isinstance(k, str) or not isinstance(v, list) or any(not isinstance(f, str) for f in v) for k, v in retained.items()):
            raise ValueError('Retained fields must map collection names to lists of field names')
        matrix = args.entity_matrix.open('w', encoding='utf-8') if args.entity_matrix else None
        try:
            report = build_report(load_collections(args.archive), integrity['sha256'], matrix=matrix, expanded_fields=expanded, retained_fields=retained)
        finally:
            if matrix:
                matrix.close()
        report['archive_integrity'] = integrity
        args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True) + '\n', encoding='utf-8')
        print(json.dumps(report['summary'], sort_keys=True))
        return 2 if any(f.get('severity') == 'error' for f in report['quality']['findings']) or any('error' in f for f in integrity['findings']) else 0
    except (OSError, ValueError, zipfile.BadZipFile) as exc:
        print(f'Coverage audit failed: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
