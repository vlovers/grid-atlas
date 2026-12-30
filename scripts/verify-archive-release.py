#!/usr/bin/env python3
"""Compare a database with the official F1DB archive it claims to hold. Read-only.

Usage: DATABASE_URL=... python3 scripts/verify-archive-release.py --archive ZIP --release v2026.23.0 [--season 2026] [--ids FILE] [--save-ids FILE]
Checked: every race result, both championship tables, the season's points against the sum of its races and sprints,
the career totals of every driver and constructor against the totals F1DB publishes, and that no page address has changed.
"""
import argparse
import collections
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'packages/data-importer'))
from import_seasons import SUPPORTED_RELEASES  # noqa: E402

KINDS = ('drivers', 'constructors', 'circuits', 'races', 'entrants')


def query(statement):
    out = subprocess.check_output(['psql', os.environ['DATABASE_URL'], '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', f"SELECT coalesce(json_agg(answer),'[]') FROM ({statement}) answer"], text=True)
    return json.loads(out, parse_float=Decimal)


def identities():
    return {kind: {row['e']: row['id'] for row in query(f'SELECT e.external_id e, t.id FROM historical_{kind} t JOIN external_identities e ON e.id=t.external_identity_id')} for kind in KINDS}


def number(value):
    return None if value is None else Decimal(str(value))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--release', required=True, choices=SUPPORTED_RELEASES)
    parser.add_argument('--season', type=int, default=2026)
    parser.add_argument('--ids', type=Path, help='identities saved before an upgrade: each must keep its number')
    parser.add_argument('--save-ids', type=Path)
    args = parser.parse_args()
    problems, report = [], {'release': args.release, 'season': args.season}

    def check(condition, message):
        if not condition:
            problems.append(message)

    current = identities()
    if args.save_ids:
        args.save_ids.write_text(json.dumps(current))
    if args.ids:
        before = json.loads(args.ids.read_text())
        moved = [f'{kind}/{key}' for kind in KINDS for key, number_ in before[kind].items() if current[kind].get(key) != number_]
        check(not moved, f'addresses changed or lost: {len(moved)}, first {moved[:3]}')
        report['addresses_kept'] = sum(map(len, before.values()))
        report['added'] = {kind: sorted(current[kind].keys() - before[kind].keys()) for kind in KINDS if current[kind].keys() - before[kind].keys()}
    if hashlib.sha256(args.archive.read_bytes()).hexdigest() != SUPPORTED_RELEASES[args.release]:
        raise SystemExit('The file is not the audited archive of ' + args.release)
    newest = query("SELECT release_tag tag, sha256 FROM source_releases r JOIN data_sources s ON s.id=r.source_id WHERE s.slug='f1db' ORDER BY release_tag DESC LIMIT 1")
    check(newest == [{'tag': args.release, 'sha256': SUPPORTED_RELEASES[args.release]}], f'the database holds {newest}')
    with zipfile.ZipFile(args.archive) as bundle:
        source = {name: json.loads(bundle.read(f'f1db-{name}.json'), parse_float=Decimal) for name in
                  ('races', 'drivers', 'constructors', 'races-race-results', 'races-sprint-race-results', 'seasons-driver-standings', 'seasons-constructor-standings')}

    rows = {(r['race'], r['o']): r for r in query("""SELECT er.external_id::int race, rr.position_display_order o, ed.external_id d, ec.external_id c, rr.position_number p, rr.position_text t,
      rr.laps, rr.points, rr.shared_car s, rr.reason_retired rr, rr.pole_position pole, rr.fastest_lap fl FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN external_identities er ON er.id=r.external_identity_id
      JOIN historical_drivers d ON d.id=rr.driver_id JOIN external_identities ed ON ed.id=d.external_identity_id JOIN historical_constructors c ON c.id=rr.constructor_id JOIN external_identities ec ON ec.id=c.external_identity_id""")}
    wrong = 0
    for want in source['races-race-results']:
        got = rows.pop((want['raceId'], want['positionDisplayOrder']), None)
        wrong += got is None or (got['d'], got['c'], got['p'], got['t'], got['laps'], number(got['points']), got['s'], got['rr'], got['pole'], got['fl']) != (
            want['driverId'], want['constructorId'], want['positionNumber'], want['positionText'], want['laps'], number(want['points']), want['sharedCar'], want['reasonRetired'], want['polePosition'], want['fastestLap'])
    check(not wrong and not rows, f'race results: {wrong} differ, {len(rows)} unknown')
    report['race_results'] = len(source['races-race-results'])

    for kind in ('driver', 'constructor'):
        table = {(r['year'], r['e'], r['o']): r for r in query(f"""SELECT st.season_year AS year, e.external_id e, st.position_display_order o, st.position_number p, st.points, st.championship_won won
          FROM historical_championship_standings st JOIN historical_{kind}s t ON t.id=st.{kind}_id JOIN external_identities e ON e.id=t.external_identity_id JOIN source_releases r ON r.id=st.release_id
          WHERE st.entity_kind='{kind}' AND r.release_tag='{args.release}'""")}
        listed = source[f'seasons-{kind}-standings']
        differ = [(w['year'], w[kind + 'Id']) for w in listed if (g := table.pop((w['year'], w[kind + 'Id'], w['positionDisplayOrder']), None)) is None or (g['p'], number(g['points']), g['won']) != (w['positionNumber'], number(w['points']), w['championshipWon'])]
        check(not differ and not table, f'{kind} championship: {len(differ)} differ, first {differ[:3]}, {len(table)} unknown')
        report[f'{kind}_standings'] = len(listed)
        season = [w for w in listed if w['year'] == args.season]
        report[f'{kind}_champion'] = [f"{w[kind + 'Id']} {w['points']}" for w in season if w['championshipWon']]
        points = collections.Counter()
        for name in ('races-race-results', 'races-sprint-race-results'):
            for row in source[name]:
                if row['year'] == args.season:
                    points[row[kind + 'Id']] += number(row['points']) or 0
        uneven = [w[kind + 'Id'] for w in season if points[w[kind + 'Id']] != number(w['points'])]
        check(not uneven, f'{args.season} {kind} points do not add up from races and sprints: {uneven[:5]}')
        totals = {r['e']: r for r in query(f"""SELECT e.external_id e, count(DISTINCT rr.race_id) FILTER (WHERE rr.position_number=1) wins, count(DISTINCT rr.race_id) FILTER (WHERE rr.pole_position) poles
          FROM historical_race_results rr JOIN historical_{kind}s t ON t.id=rr.{kind}_id JOIN external_identities e ON e.id=t.external_identity_id GROUP BY 1""")}
        off = [e['id'] for e in source[kind + 's'] if (totals.get(e['id'], {}).get('wins', 0), totals.get(e['id'], {}).get('poles', 0)) != (e['totalRaceWins'], e['totalPolePositions'])]
        check(not off, f'{kind} career wins or poles differ from the totals of F1DB: {off[:5]}')
        report[f'{kind}_totals'] = {'checked': len(source[kind + 's']), 'differ': off}
    report['season_races'] = {'calendar': sum(r['year'] == args.season for r in source['races']), 'with_results': len({r['raceId'] for r in source['races-race-results'] if r['year'] == args.season})}
    report['problems'] = problems
    print(json.dumps(report, ensure_ascii=False, indent=2, default=str))
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
