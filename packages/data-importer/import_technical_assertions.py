#!/usr/bin/env python3
"""Stage source-located technical research; never publishes or approves facts.

Evidence hashes refer to the included factual extraction, not remote page bytes.
The canonical subject and release must already exist in the technical catalogue.
"""
import argparse
import csv
from datetime import date
import hashlib
import io
import json
import math
import os
from pathlib import Path
import subprocess

from import_seasons import ASSET, RELEASE, verified_seasons

PROPERTIES = {'architecture', 'displacement', 'power', 'mass', 'length', 'width',
              'height', 'wheelbase', 'aspiration', 'hybrid_system', 'gearbox',
              'designer', 'technical_feature', 'predecessor', 'successor'}
NUMERIC = {'displacement', 'power', 'mass', 'length', 'width', 'height', 'wheelbase'}


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def sha(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def read_assertions(path):
    document = json.loads(Path(path).read_text())
    if document.get('schema_version') != 1 or document.get('status') != 'unapproved_research':
        raise ValueError('Expected unapproved research schema version 1')
    records = document.get('records')
    if not isinstance(records, list) or not records:
        raise ValueError('Expected nonempty assertion records')
    seen = set()
    for r in records:
        if not isinstance(r, dict) or 'value' not in r:
            raise ValueError('Explicit value key required; use null for unknown')
        if r.get('entity_kind') not in ('chassis', 'engine') or r.get('property') not in PROPERTIES:
            raise ValueError('Invalid technical subject/property')
        for key in ('external_id', 'variant', 'conditions', 'source_locator'):
            if not isinstance(r.get(key), str) or not r[key].strip():
                raise ValueError(f'Missing {key}')
        if not isinstance(r.get('source_url'), str) or not r['source_url'].startswith('https://'):
            raise ValueError('HTTPS evidence required')
        if (type(r.get('valid_from_year')) is not int or type(r.get('valid_to_year')) is not int
                or not 1900 <= r['valid_from_year'] <= r['valid_to_year'] <= 2200):
            raise ValueError('Invalid applicability')
        if date.fromisoformat(r['retrieved_on']).isoformat() != r['retrieved_on']:
            raise ValueError('Invalid retrieval date')
        if r.get('property') in NUMERIC and r.get('value') is not None:
            value = r['value']
            if (type(value) not in (float, int) or not math.isfinite(value) or value < 0
                    or not isinstance(r.get('unit'), str) or not r['unit'].strip()):
                raise ValueError('Numeric values require finite nonnegative value and unit')
        evidence = r.get('evidence')
        if (not isinstance(evidence, dict) or sha(evidence) != r.get('evidence_sha256')
                or evidence.get('source_url') != r['source_url']
                or evidence.get('section') != r['source_locator']
                or any(k not in evidence or evidence[k] != r.get(k) for k in
                       ('value', 'unit', 'conditions', 'entity_kind', 'external_id',
                        'property', 'variant', 'valid_from_year', 'valid_to_year'))):
            raise ValueError('Evidence extraction hash/subject mismatch')
        key = sha(r)
        if key in seen:
            raise ValueError('Duplicate assertion')
        seen.add(key)
    return records


def build_sql(records, digest):
    if len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
        raise ValueError('Invalid checksum')
    buf = io.StringIO(newline='')
    csv.writer(buf, lineterminator='\n').writerows((sha(r), canonical(r)) for r in records)
    return f"""\\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(17021951);
CREATE TEMP TABLE assertion_stage(key TEXT,payload JSONB) ON COMMIT DROP;
COPY assertion_stage FROM STDIN WITH (FORMAT csv);
{buf.getvalue()}\\.
CREATE TEMP TABLE resolved_assertions ON COMMIT DROP AS
SELECT st.*,t.id AS subject FROM assertion_stage st
LEFT JOIN data_sources s ON s.slug='f1db'
LEFT JOIN source_releases r ON r.source_id=s.id AND r.release_tag='{RELEASE}'
 AND r.artifact_name='{ASSET}' AND r.sha256='{digest}'
LEFT JOIN external_identities e ON e.source_id=s.id
 AND e.entity_kind=st.payload->>'entity_kind' AND e.external_id=st.payload->>'external_id'
LEFT JOIN historical_technical_entities t ON t.external_identity_id=e.id AND t.release_id=r.id;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM resolved_assertions WHERE subject IS NULL)
 THEN RAISE EXCEPTION 'Missing exact pinned technical subject'; END IF;
END $$;
INSERT INTO technical_specification_assertions(assertion_key,technical_entity_id,property,value,unit,
 variant,valid_from_year,valid_to_year,conditions,source_url,source_locator,retrieved_on,evidence_sha256)
SELECT key,subject,payload->>'property',NULLIF(payload->'value','null'::jsonb),payload->>'unit',
 payload->>'variant',(payload->>'valid_from_year')::integer,(payload->>'valid_to_year')::integer,
 payload->>'conditions',payload->>'source_url',payload->>'source_locator',
 (payload->>'retrieved_on')::date,payload->>'evidence_sha256' FROM resolved_assertions
ON CONFLICT(assertion_key) DO NOTHING;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM resolved_assertions st LEFT JOIN technical_specification_assertions a ON a.assertion_key=st.key
 WHERE a.id IS NULL OR ROW(a.technical_entity_id,a.property,a.value,a.unit,a.variant,
 a.valid_from_year,a.valid_to_year,a.conditions,a.source_url,a.source_locator,a.retrieved_on,a.evidence_sha256)
 IS DISTINCT FROM ROW(st.subject,st.payload->>'property',NULLIF(st.payload->'value','null'::jsonb),st.payload->>'unit',
 st.payload->>'variant',(st.payload->>'valid_from_year')::integer,(st.payload->>'valid_to_year')::integer,
 st.payload->>'conditions',st.payload->>'source_url',st.payload->>'source_locator',
 (st.payload->>'retrieved_on')::date,st.payload->>'evidence_sha256'))
 THEN RAISE EXCEPTION 'Technical assertion revision drift'; END IF;
END $$;
COMMIT;
"""


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--dataset', required=True)
    p.add_argument('--archive', required=True)
    p.add_argument('--checksums', required=True)
    p.add_argument('--dry-run', action='store_true')
    args = p.parse_args()
    records = read_assertions(args.dataset)
    _, digest = verified_seasons(args.archive, args.checksums)
    if not args.dry_run:
        subprocess.run(['psql', os.environ['DATABASE_URL'], '-X', '-v', 'ON_ERROR_STOP=1'],
                       input=build_sql(records, digest), text=True, check=True)
    print(json.dumps({'assertions': len(records), 'unknown': sum(r['value'] is None for r in records),
                      'status': 'unapproved_research', 'database_written': not args.dry_run}))


if __name__ == '__main__':
    main()
