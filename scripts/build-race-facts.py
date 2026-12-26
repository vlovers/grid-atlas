#!/usr/bin/env python3
"""Compact facts of single races from an F1DB release (read only), for writers and checkers of the race stories.

    python3 -I scripts/build-race-facts.py <f1db-json-splitted.zip> <release> <year>...

The classification with grid places, gaps, stops and causes of retirement, qualifying, and the standings before
and after. Nothing here is prose for the reader. Years already in the file are kept.
"""
import json
from pathlib import Path
import sys
import zipfile
from collections import defaultdict

archive, release, years = zipfile.ZipFile(sys.argv[1]), sys.argv[2], {int(y) for y in sys.argv[3:]}
DEST = Path(__file__).resolve().parents[1]/'docs/editorial/races/archive'/f'f1db-{release}-race-facts.json'


def load(name, whole=False):
    rows = json.loads(archive.read(f'f1db-{name}.json'))
    return rows if whole else [r for r in rows if r.get('year') in years]


def group(rows, key):
    out = defaultdict(list)
    for r in rows:
        out[r[key]].append(r)
    return out


driver = {d['id']: d['name'] for d in load('drivers', True)}
maker = {c['id']: c['name'] for c in load('constructors', True)}
circuit, prix = ({x['id']: x for x in load(n, True)} for n in ('circuits', 'grands-prix'))
every = load('races', True)
results, grid = group(load('races-race-results'), 'raceId'), group(load('races-starting-grid-positions'), 'raceId')
quick, stops = group(load('races-fastest-laps'), 'raceId'), group(load('races-pit-stops'), 'raceId')
qualifying, sprint = group(load('races-qualifying-results'), 'raceId'), group(load('races-sprint-race-results'), 'raceId')
after, teams = group(load('races-driver-standings'), 'raceId'), group(load('races-constructor-standings'), 'raceId')
short = lambda i: driver[i].split(' ', 1)[-1]
num = lambda x: f'{x:g}' if x is not None else '-'


def standing(rows, name, n=6):
    return ', '.join(f"{name(r)} {num(r['points'])}" for r in rows[:n])


def race(r, before):
    i, rows = r['id'], results[r['id']]
    c, g = circuit[r['circuitId']], prix[r['grandPrixId']]
    lines = [f"F1DB {release}: {r['officialName']}, round {r['round']}, {r['date']}, {c['fullName']} ({c['placeName']}), {num(r['courseLength'])} km, {r['laps']} laps"
             + (f" of {r['scheduledLaps']} scheduled" if r['scheduledLaps'] and r['scheduledLaps'] != r['laps'] else '')]
    venue = [x for x in every if x['circuitId'] == r['circuitId'] and x['date'] <= r['date']]
    named = [x for x in every if x['grandPrixId'] == r['grandPrixId'] and x['date'] <= r['date']]
    lines.append(f"championship race number {len(venue)} at this circuit, number {len(named)} of the {g['name']} Grand Prix")
    if r['driversChampionshipDecider'] or r['constructorsChampionshipDecider']:
        lines.append('decided: ' + ', '.join(t for t, k in (("drivers' title", 'driversChampionshipDecider'), ("constructors' title", 'constructorsChampionshipDecider')) if r[k]))
    front = [x for x in qualifying[i] if x['positionNumber']][:10]
    time = lambda x: x.get('q3') or x.get('q2') or x.get('q1') or x.get('time') or '-'
    if front:
        lines.append('qualifying: ' + ', '.join(f"{x['positionNumber']} {short(x['driverId'])} {time(x)}" for x in front))
    out = [x['driverId'] for x in qualifying[i] if x['positionText'] in ('DNQ', 'DNPQ', 'EX')] or [x['driverId'] for x in rows if x['positionText'] in ('DNQ', 'DNPQ')]
    if out:
        lines.append('did not qualify: ' + ', '.join(short(d) for d in dict.fromkeys(out)))
    fines = [f"{short(x['driverId'])} {x['gridPenalty'] or x['gridPenaltyPositions']}" for x in grid[i] if x['gridPenalty'] or x['gridPenaltyPositions']]
    if fines:
        lines.append('grid penalties: ' + ', '.join(fines))
    if sprint.get(i):
        lines.append('sprint: ' + ', '.join(short(x['driverId']) for x in sprint[i][:5]))

    def row(x):
        spot = f"{x['positionText']} {driver[x['driverId']]} ({maker[x['constructorId']]}) grid {x['gridPositionText'] or '?'}"
        end = x['gap'] and '+' + x['gap'].lstrip('+') or x['reasonRetired'] or ''
        return spot + (f", {end}" if end else '') + (f", {x['laps']} laps" if x['laps'] is not None and x['laps'] != r['laps'] else '') + (f", {x['pitStops']} stops" if x['pitStops'] else '') + (f", time penalty {x['timePenalty']}" if x['timePenalty'] else '') + (', shared car' if x['sharedCar'] else '')
    lines.append('classification: ' + '; '.join(row(x) for x in rows if x['positionText'] not in ('DNQ', 'DNPQ', 'DNP')))
    lines.append(f"winner's time {next((x['time'] for x in rows if x['positionNumber'] == 1), None) or '-'}; retired or not classified {sum(1 for x in rows if x['positionText'] in ('DNF', 'NC', 'DSQ'))}")
    best = [x for x in quick[i] if x['positionNumber'] == 1]
    if best:
        lines.append('fastest lap: ' + ', '.join(f"{short(x['driverId'])} {x['time'] or '-'}{' on lap ' + str(x['lap']) if x['lap'] else ''}" for x in best))
    top = [x['driverId'] for x in rows if x['positionNumber'] and x['positionNumber'] <= 6]
    if stops.get(i):
        by = group(stops[i], 'driverId')
        lines.append('stops on laps: ' + '; '.join(f"{short(d)} {', '.join(str(s['lap']) for s in sorted(by[d], key=lambda s: s['stop']))}" for d in top if d in by))
    if before:
        lines.append('standings before: ' + standing(after[before['id']], lambda s: short(s['driverId'])))
    lines.append('standings after: ' + standing(after[i], lambda s: short(s['driverId'])))
    if teams.get(i):
        lines.append('constructors after: ' + standing(teams[i], lambda s: maker[s['constructorId']], 5))
    terms = dict.fromkeys(t for t in (g['fullName'], g['fullName'].replace('Grand Prix', 'GP'), g['name'], c['name'], c['placeName']) if t)
    entry = {x['driverId'] for x in rows}
    return dict(name=f"{r['year']} {g['fullName']}", date=r['date'], round=r['round'], circuit=r['circuitId'], grand_prix=r['grandPrixId'], drivers=sorted(driver[d] for d in entry), terms=list(terms), lines=lines)


races = json.loads(DEST.read_text())['races'] if DEST.exists() else {}
for y in sorted(years):
    last = None
    for r in sorted((x for x in every if x['year'] == y), key=lambda x: x['round']):
        if results.get(r['id']):
            races[f"{y}-{r['round']:02}"] = race(r, last)
            last = r
DEST.parent.mkdir(parents=True, exist_ok=True)
DEST.write_text(json.dumps(dict(release=release, races=dict(sorted(races.items()))), ensure_ascii=False, indent=1)+'\n')
print(DEST.name, len(races))
