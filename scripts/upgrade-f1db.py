#!/usr/bin/env python3
"""Atomic, guarded v2026.17.0 -> v2026.23.0 upgrade; default is a read-only plan.

No editorial tables, canonical names or internal IDs are written. Changed source
facts are updated only when they equal either the verified baseline or target.
A conflicting local correction aborts the complete transaction.
"""
import argparse
import hashlib
import importlib
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "packages/data-importer"))
PINNED = {
    "v2026.17.0": "0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8",
    "v2026.23.0": "05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e",
}
RESULT_FIELDS = {
    "positionNumber": "position_number", "positionText": "position_text",
    "driverNumber": "driver_number", "laps": "laps", "points": "points",
    "reasonRetired": "reason_retired", "sharedCar": "shared_car",
}


def load(path, release):
    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != PINNED[release]:
        raise ValueError("Archive is not the audited release: " + release)
    with zipfile.ZipFile(path) as bundle:
        result = {}
        for name in bundle.namelist():
            if name.endswith('.json'):
                key = Path(name).name
                if key in result:
                    raise ValueError("Duplicate collection: " + key)
                result[key] = json.loads(bundle.read(name))
        return result


def literal(value):
    if value is None:
        return 'NULL'
    if type(value) is bool:
        return 'true' if value else 'false'
    if type(value) in (int, float):
        return str(value)
    if not isinstance(value, str) or '\x00' in value:
        raise ValueError('Unsupported source value')
    return "E'" + value.replace('\\', '\\\\').replace("'", "''") + "'"


def corrections(old, new):
    commands, changes = [], []
    for filename, keys, fields in [
        ('f1db-races.json', ('id',), {'date': 'race_date'}),
        ('f1db-races-race-results.json', ('raceId', 'positionDisplayOrder'), RESULT_FIELDS),
    ]:
        before = {tuple(row[k] for k in keys): row for row in old[filename]}
        after = {tuple(row[k] for k in keys): row for row in new[filename]}
        if not before.keys() <= after.keys():
            raise ValueError('Source removed existing records: ' + filename)
        for key in sorted(before):
            a, b = before[key], after[key]
            if filename.endswith('race-results.json') and any(a[k] != b[k] for k in ('driverId', 'constructorId')):
                raise ValueError('Existing result identity changed')
            changed = {field: column for field, column in fields.items() if a.get(field) != b.get(field)}
            if not changed:
                continue
            race_id = key[0]
            predicate = f"e.external_id={literal(str(race_id))} AND s.slug='f1db' AND e.entity_kind='race'"
            if len(key) == 1:
                target, joins = 'historical_races target', 'JOIN external_identities e ON e.id=target.external_identity_id JOIN data_sources s ON s.id=e.source_id'
            else:
                target, joins = 'historical_race_results target', 'JOIN historical_races r ON r.id=target.race_id JOIN external_identities e ON e.id=r.external_identity_id JOIN data_sources s ON s.id=e.source_id'
                predicate += f' AND target.position_display_order={key[1]}'
            # Cast source literals to the actual column type through row JSON conversion,
            # retaining NULL versus zero and avoiding text/numeric comparison ambiguity.
            def expected(row):
                values = {column: row.get(field) for field, column in changed.items()}
                table = target.split()[0]
                record = f'jsonb_populate_record(NULL::{table}, {literal(json.dumps(values))}::jsonb)'
                return ' AND '.join(f'target.{column} IS NOT DISTINCT FROM ({record}).{column}' for column in changed.values())
            a_match, b_match = expected(a), expected(b)
            assignments = ','.join(f'{column}={literal(b.get(field))}' for field, column in changed.items())
            commands.append(f"""DO $correction$ BEGIN
 PERFORM target.id FROM {target} {joins} WHERE {predicate} FOR UPDATE OF target;
 IF NOT EXISTS(SELECT 1 FROM {target} {joins} WHERE {predicate} AND (({a_match}) OR ({b_match}))) THEN
 RAISE EXCEPTION 'Source correction conflicts with missing or curated data: {filename} {key}'; END IF;
 UPDATE {target.split()[0]} SET {assignments} WHERE id IN (SELECT target.id FROM {target} {joins} WHERE {predicate});
END $correction$;""")
            changes.append({'collection': filename, 'key': key, 'fields': list(changed)})
    return '\n'.join(commands), changes


# Every step doubles some tables; without fresh statistics the planner picks nested loops that run for minutes.
REFRESH = '\nANALYZE external_identities, source_observations, historical_drivers, historical_constructors, historical_entrants, historical_races, historical_race_results;\n'


def transaction_part(sql):
    return sql.replace('\\set ON_ERROR_STOP on', '').replace('BEGIN;', '', 1).rsplit('COMMIT;', 1)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', required=True)
    parser.add_argument('--archive', required=True)
    parser.add_argument('--checksums', required=True)
    parser.add_argument('--report', required=True)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    old, new = load(args.baseline, 'v2026.17.0'), load(args.archive, 'v2026.23.0')
    for filename in ('f1db-drivers.json', 'f1db-constructors.json', 'f1db-circuits.json', 'f1db-races.json'):
        if not {r['id'] for r in old[filename]} <= {r['id'] for r in new[filename]}:
            raise ValueError('Canonical identities removed: ' + filename)
    comparison = {}
    if old.keys() != new.keys():
        raise ValueError('Collection set changed; requires a new compatibility audit')
    for name in sorted(old):
        a, b = old[name], new[name]
        if isinstance(a, list) and a and isinstance(a[0], dict):
            fields_a = set().union(*(row.keys() for row in a))
            fields_b = set().union(*(row.keys() for row in b))
            if fields_a != fields_b:
                raise ValueError('Collection fields changed: ' + name)
            comparison[name] = {'baseline_rows': len(a), 'candidate_rows': len(b), 'fields': sorted(fields_a)}
    correction_sql, changed = corrections(old, new)
    os.environ['F1DB_RELEASE'] = 'v2026.23.0'
    # Load the audited release before importing dependent importer constants.
    seasons = importlib.import_module('import_seasons')
    years, digest = seasons.verified_seasons(args.archive, args.checksums)
    parts = [seasons.build_sql(years, digest)]
    for name, read in [
        ('import_drivers', 'read_drivers'), ('import_teams_circuits', 'read_entities'),
        ('import_races', 'read_races'), ('import_race_results', 'read_results'),
        ('import_identity_details', 'read_details'), ('import_championship_standings', 'read_standings'),
    ]:
        module = importlib.import_module(name)
        rows, checksum = getattr(module, read)(args.archive, args.checksums)
        builder = getattr(module, 'build_sql', None) or module.make_sql
        parts.append(builder(rows, checksum))
    layouts = importlib.import_module('import_circuit_layouts')
    parts.append(layouts.build_sql(*layouts.read_circuit_facts(args.archive, args.checksums)))
    # Release-scoped snapshots: the candidate's own rows are added, those of the baseline stay as they were.
    # Research assertions are not repeated: they stay bound to the exact snapshot their evidence was checked against.
    catalogue = importlib.import_module('import_technical_catalog')
    parts.append(catalogue.build_sql(*catalogue.read_catalog(args.archive, args.checksums)))
    sessions = importlib.import_module('import_race_sessions')
    after = sessions.build_sql(*sessions.read_sessions(args.archive, args.checksums))
    report = {'baseline': 'v2026.17.0', 'candidate': 'v2026.23.0', 'sha256': digest,
              'collections': comparison, 'source_corrections': changed, 'editorial_writes': 0, 'applied': False}
    if args.apply:
        sql = '\\set ON_ERROR_STOP on\nBEGIN;\nSET LOCAL grid_atlas.f1db_atomic_upgrade = true;\nSELECT pg_advisory_xact_lock(17021951);\n' + REFRESH.join(map(transaction_part, parts)) + '\n' + correction_sql + REFRESH + transaction_part(after) + '\nCOMMIT;\n'
        subprocess.run(['psql', os.environ['DATABASE_URL'], '-X', '-v', 'ON_ERROR_STOP=1'], input=sql, text=True, check=True)
        report['applied'] = True
    Path(args.report).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'applied': report['applied'], 'source_corrections': len(changed), 'report': args.report}))


if __name__ == '__main__':
    main()
