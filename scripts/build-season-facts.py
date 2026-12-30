#!/usr/bin/env python3
"""Compact per-season fact lines from an unpacked-in-place F1DB release (read only).

    python3 -I scripts/build-season-facts.py <f1db-json-splitted.zip> <release>

One line a race: pole, podium, fastest lap, what happened to the leading championship drivers and the
standings after it. Writers and checkers read these lines; nothing here is prose for the reader.
"""
import json
from pathlib import Path
import sys
import zipfile
from collections import defaultdict

archive, release = zipfile.ZipFile(sys.argv[1]), sys.argv[2]
DEST = Path(__file__).resolve().parents[1]/'docs/editorial/seasons/archive'/f'f1db-{release}-season-facts.json'


def load(name):
    return json.loads(archive.read(f'f1db-{name}.json'))


def group(rows, *keys):
    out = defaultdict(list)
    for r in rows:
        out[tuple(r[k] for k in keys) if len(keys) > 1 else r[keys[0]]].append(r)
    return out


driver = {d['id']: d['name'] for d in load('drivers')}
maker = {c['id']: c['name'] for c in load('constructors')}
engine = {e['id']: e['name'] for e in load('engine-manufacturers')}
chassis = {c['id']: c['name'] for c in load('chassis')}
motor = {e['id']: e for e in load('engines')}
tyre = {t['id']: t['name'] for t in load('tyre-manufacturers')}
circuit = {c['id']: c['name'] for c in load('circuits')}
prix = {g['id']: g['name'] for g in load('grands-prix')}
short = lambda i: driver[i].split(' ', 1)[-1]
num = lambda x: f'{x:g}' if x is not None else '-'

races, results = group(load('races'), 'year'), group(load('races-race-results'), 'raceId')
grid, fastest = group(load('races-starting-grid-positions'), 'raceId'), group(load('races-fastest-laps'), 'raceId')
sprint, after = group(load('races-sprint-race-results'), 'raceId'), group(load('races-driver-standings'), 'raceId')
final, teams = group(load('seasons-driver-standings'), 'year'), group(load('seasons-constructor-standings'), 'year')
entered, cars = group(load('seasons-constructors'), 'year'), group(load('seasons-entrants-chassis'), 'year')
motors, tyres = group(load('seasons-entrants-engines'), 'year'), group(load('seasons-entrants-tyre-manufacturers'), 'year')
wins, poles, starts = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int)), defaultdict(set)
for rows in results.values():
    for r in rows:
        if r['positionNumber'] == 1:
            wins[r['year']][r['driverId']] += 1
        if r['polePosition']:
            poles[r['year']][r['driverId']] += 1
        if r['positionText'] not in ('DNQ', 'DNPQ', 'DNS', 'EX', 'DNP'):
            starts[r['year']].add(r['driverId'])


def season(year):
    top, lines = [r['driverId'] for r in final[year][:6]], []
    done = [r for r in races[year] if results.get(r['id'])]
    lines.append(f"F1DB {release}: {year}, {len(races[year])} races on the calendar, {len(done)} with results, {races[year][0]['date']} to {races[year][-1]['date']}; {len(starts[year])} drivers started")
    lines.append('drivers final: ' + '; '.join(f"{r['positionText']} {driver[r['driverId']]} {num(r['points'])} pts, {wins[year][r['driverId']]} wins, {poles[year][r['driverId']]} poles{' CHAMPION' if r['championshipWon'] else ''}" for r in final[year][:10]))
    if teams[year]:
        lines.append('constructors final: ' + '; '.join(f"{r['positionText']} {maker[r['constructorId']]}{'' if maker[r['constructorId']] == engine[r['engineManufacturerId']] else '-' + engine[r['engineManufacturerId']]} {num(r['points'])}{' CHAMPION' if r['championshipWon'] else ''}" for r in teams[year]))
    for c in sorted(entered[year], key=lambda c: -c['totalPoints'])[:14]:
        i = c['constructorId']
        names = lambda rows, f: ', '.join(dict.fromkeys(f(r) for r in rows if r['constructorId'] == i))
        spec = lambda r: (lambda e: f"{engine[r['engineManufacturerId']]} {num(e['capacity'])} {e['configuration']} {e['aspiration'] or ''}".strip())(motor[r['engineId']]) if r['engineId'] else engine[r['engineManufacturerId']]
        lines.append(f"team {maker[i]}: starts {c['totalRaceStarts']}, wins {c['totalRaceWins']}, podiums {c['totalPodiums']}, poles {c['totalPolePositions']}; chassis {names(cars[year], lambda r: chassis[r['chassisId']])}; engine {names(motors[year], spec)}; tyres {names(tyres[year], lambda r: tyre[r['tyreManufacturerId']])}")
    for r in done:
        rows = results[r['id']]
        who = lambda x: f"{short(x['driverId'])} ({maker[x['constructorId']]})"
        podium = [f"{x['positionText']} {who(x)}{' shared car' if x['sharedCar'] else ''}{' +' + x['gap'].lstrip('+') if x['gap'] else ''}" for x in rows if x['positionNumber'] and x['positionNumber'] <= 3]
        rest = [f"{short(x['driverId'])} {x['positionText'] if x['positionNumber'] else x['positionText'] + ' (' + (x['reasonRetired'] or '?') + ', ' + str(x['laps']) + ' laps)'}" for x in rows if x['driverId'] in top and not (x['positionNumber'] and x['positionNumber'] <= 3)]
        front = sorted((g for g in grid[r['id']] if g['positionNumber']), key=lambda g: g['positionNumber'])[:3]
        quick = [f for f in fastest[r['id']] if f['positionNumber'] == 1]
        out = [f"R{r['round']} {r['date']} {prix[r['grandPrixId']]} GP, {circuit[r['circuitId']]}, {r['laps']} laps" + (f" of {r['scheduledLaps']}" if r['scheduledLaps'] and r['scheduledLaps'] != r['laps'] else ''),
               'grid ' + ', '.join(short(g['driverId']) + (f" {g['time']}" if g['time'] else '') for g in front), ', '.join(podium)]
        if quick:
            out.append('fastest lap ' + ', '.join(short(f['driverId']) for f in quick))
        if rest:
            out.append('leading drivers: ' + ', '.join(rest))
        if sprint.get(r['id']):
            out.append('sprint ' + ', '.join(short(x['driverId']) for x in sprint[r['id']][:3]))
        out.append('standings after: ' + ', '.join(f"{short(s['driverId'])} {num(s['points'])}" for s in after[r['id']][:4]))
        lines.append('; '.join(out))
    return dict(name=str(year), complete=len(done) == len(races[year]), drivers=sorted(driver[i] for i in starts[year]), lines=lines)


DEST.write_text(json.dumps(dict(release=release, seasons={str(y): season(y) for y in sorted(races)}), ensure_ascii=False, indent=1)+'\n')
print(DEST, len(races))

# Names of everybody and every place in a season, so that the page can turn a first mention into a link.
person, team, place = ({x['id']: x for x in load(n)} for n in ('drivers', 'constructors', 'circuits'))
ENTITIES = DEST.with_name('season-entities.json')
entities = {str(y): dict(
    drivers=[dict(id=i, name=person[i]['name'], page=person[i]['fullName']) for i in sorted(starts[y])],
    constructors=[dict(id=c['constructorId'], name=team[c['constructorId']]['name'], page=team[c['constructorId']]['fullName']) for c in entered[y]],
    circuits=[dict(id=i, name=place[i]['name'], page=place[i]['fullName']) for i in dict.fromkeys(r['circuitId'] for r in races[y])]) for y in sorted(races)}
if '--entities' in sys.argv:
    ENTITIES.write_text(json.dumps(entities, ensure_ascii=False, separators=(',', ':'))+'\n')
