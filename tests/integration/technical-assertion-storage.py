#!/usr/bin/env python3
"""Verify research assertions on an explicitly disposable imported archive."""
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'packages/data-importer'))
import import_technical_assertions as importer


def main():
    if os.environ.get('GRID_ATLAS_TEST_DISPOSABLE_DATABASE') != '1':
        raise SystemExit('Requires GRID_ATLAS_TEST_DISPOSABLE_DATABASE=1 and DATABASE_URL')
    command = ['psql', os.environ['DATABASE_URL'], '-XAt', '-v', 'ON_ERROR_STOP=1']

    def sql(statement, error=None):
        result = subprocess.run(command, input=statement, text=True, capture_output=True)
        if error:
            assert result.returncode != 0 and error in result.stderr, result.stderr
        else:
            assert result.returncode == 0, result.stderr
        return result.stdout.strip()

    records = importer.read_assertions(ROOT / 'data/technical-research/honda-pilot.json')
    digest = sql("SELECT sha256 FROM source_releases r JOIN data_sources s ON s.id=r.source_id WHERE s.slug='f1db' AND release_tag='v2026.17.0' AND artifact_name='f1db-json-splitted.zip';")
    sql(importer.build_sql(records, digest))
    sql(importer.build_sql(records, digest))
    actual = json.loads(sql("""SELECT json_agg(row_to_json(a)) FROM (
      SELECT a.assertion_key,e.external_id,t.entity_kind,a.property,a.value,a.unit,
       a.variant,a.valid_from_year,a.valid_to_year,a.conditions,a.source_url,a.source_locator,
       a.retrieved_on::text,a.evidence_sha256
      FROM technical_specification_assertions a JOIN historical_technical_entities t ON t.id=a.technical_entity_id
      JOIN external_identities e ON e.id=t.external_identity_id
    ) a;"""))
    expected = {importer.sha(r): r for r in records}
    assert len(actual) == len(expected) == 39
    for row in actual:
        source = expected[row.pop('assertion_key')]
        for key, value in row.items():
            assert value == source[key], (key, value, source[key])
    assert sum(row['value'] is None for row in actual) == 6
    target = importer.sha(records[0])
    sql("BEGIN; UPDATE technical_specification_assertions SET conditions='tampered' "
        f"WHERE assertion_key='{target}';\n" + importer.build_sql(records, digest),
        error='Technical assertion revision drift')
    assert sql(f"SELECT conditions<>'tampered' FROM technical_specification_assertions WHERE assertion_key='{target}';") == 't'
    print(json.dumps({'status': 'PASS', 'assertions_compared': 39, 'unknown_sql_null': 6,
                      'checks': ['all subject/property/time/unit/evidence fields', 'repeat idempotency',
                                 'same-key fact drift rejection and rollback']}))


if __name__ == '__main__':
    main()
