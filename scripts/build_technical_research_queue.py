#!/usr/bin/env python3
"""Build 100 evidence-located chassis research cards, not a historical ranking.

Champion-constructor season association is a selection aid, never evidence that
an individual chassis won a race/title or used a particular engine at an event.
"""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import sys
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'packages/data-importer'))
from import_seasons import verified_seasons

UNKNOWN_FIELDS = ('power', 'mass', 'dimensions', 'gearbox', 'designers', 'debut',
                  'season_results', 'wins', 'podiums', 'poles', 'technical_features',
                  'predecessor', 'successor')
ANCHORS = ('honda-ra272', 'mclaren-mp4-4', 'mclaren-mp4-5', 'mclaren-mp4-6')


def build_queue(collections, digest):
    chassis = {r['id']: r for r in collections['chassis']}
    links = defaultdict(list)
    for i, r in enumerate(collections['seasons-entrants-chassis']):
        links[r['chassisId']].append((i, r))
    champions = {(r['year'], r['constructorId']) for r in collections['seasons-constructor-standings'] if r.get('championshipWon') is True}
    scores = {key: len({(r['year'], r['constructorId']) for _, r in rows} & champions) for key, rows in links.items()}
    ranked = sorted(links, key=lambda key: (-scores[key], min(r['year'] for _, r in links[key]), key))
    eras = defaultdict(list)
    for key in ranked:
        eras[(min(r['year'] for _, r in links[key]) // 10) * 10].append(key)
    selected = [key for key in ANCHORS if key in chassis]
    while len(selected) < min(100, len(ranked)):
        for era in sorted(eras):
            while eras[era] and eras[era][0] in selected:
                eras[era].pop(0)
            if eras[era] and len(selected) < 100:
                selected.append(eras[era].pop(0))
    candidate_indexes = {}
    for collection in ('engines', 'drivers', 'tyre-manufacturers'):
        index = defaultdict(list)
        for i, r in enumerate(collections[f'seasons-entrants-{collection}']):
            key = (r['year'], r['entrantId'], r['constructorId'], r['engineManufacturerId'])
            index[key].append({'source_locator': f'f1db-seasons-entrants-{collection}.json#/{i}', 'source_fields': r})
        candidate_indexes[collection] = index
    cards = []
    for key in selected:
        row = chassis[key]
        periods = []
        for i, r in links[key]:
            join = (r['year'], r['entrantId'], r['constructorId'], r['engineManufacturerId'])
            periods.append({'source_locator': f'f1db-seasons-entrants-chassis.json#/{i}', 'source_fields': r,
                            'co_entrant_candidates': {kind: index.get(join, []) for kind, index in candidate_indexes.items()}})
        cards.append({'id': key, 'source_identity': row, 'source_locator': f'f1db-chassis.json#id={key}',
                      'observed_years': sorted({r['year'] for _, r in links[key]}),
                      'champion_constructor_season_association_count': scores.get(key, 0),
                      'seasonal_evidence': periods, 'unresolved': {field: None for field in UNKNOWN_FIELDS},
                      'status': 'research_queue_not_approved_or_fully_enriched'})
    return {'schema_version': 1, 'release': 'v2026.17.0', 'archive_sha256': digest,
            'attribution': 'F1DB, CC BY 4.0',
            'selection': 'Four primary-source pilot anchors; round-robin first-observed decades, sorting within decade by count of champion-constructor season associations, then first observed year and canonical ID. Research selection, not an objective historical top 100.',
            'semantics': 'Every new value is a pinned-source identity or observed seasonal association. Co-entrant candidates do not prove a driver/chassis/engine pairing at any race. Null unresolved fields mean unknown; primary assertions are separate honda-pilot.json research. No inferred debut, wins, poles or lineage.',
            'cards': cards}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--archive', required=True)
    p.add_argument('--checksums', required=True)
    p.add_argument('--output', required=True)
    args = p.parse_args()
    _, digest = verified_seasons(args.archive, args.checksums)
    names = ('chassis', 'seasons-entrants-chassis', 'seasons-entrants-engines',
             'seasons-entrants-drivers', 'seasons-entrants-tyre-manufacturers', 'seasons-constructor-standings')
    with zipfile.ZipFile(args.archive) as bundle:
        collections = {name: json.loads(bundle.read(f'f1db-{name}.json')) for name in names}
    report = build_queue(collections, digest)
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'research_cards': len(report['cards']), 'fully_enriched_claim': False}))


if __name__ == '__main__':
    main()
