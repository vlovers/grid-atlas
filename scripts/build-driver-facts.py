#!/usr/bin/env python3
"""Compact career facts of every driver from an F1DB release (read only), for writers and checkers of the biographies.

    python3 -I scripts/build-driver-facts.py <f1db-json-splitted.zip> <release>

Identity, totals, one line a season with every result, team-mates and relatives. Nothing here is prose for the
reader, and none of it proves a motive, a character or a private circumstance.
"""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys
import zipfile

archive, release = zipfile.ZipFile(sys.argv[1]), sys.argv[2]
DEST = Path(__file__).resolve().parents[1]/'docs/editorial/drivers/archive'/f'f1db-{release}-driver-facts.json'
load = lambda name: json.loads(archive.read(f'f1db-{name}.json'))


def group(rows, *keys):
    out = defaultdict(list)
    for r in rows:
        out[tuple(r[k] for k in keys) if len(keys) > 1 else r[keys[0]]].append(r)
    return out


people = {d['id']: d for d in load('drivers')}
name = lambda i: people[i]['name']
maker = {c['id']: c['name'] for c in load('constructors')}
country = {c['id']: c['name'] for c in load('countries')}
prix = {g['id']: g['name'] for g in load('grands-prix')}
races = {r['id']: r for r in load('races')}
rounds = Counter(r['year'] for r in races.values())
results = load('races-race-results')
by_driver, by_race = group(results, 'driverId'), group(results, 'raceId')
sprints = group(load('races-sprint-race-results'), 'driverId')
standing = {(s['driverId'], s['year']): s for s in load('seasons-driver-standings')}
entered = group(load('seasons-entrants-drivers'), 'driverId')
entrant = {e['id']: e['name'] for e in load('entrants')}
kin = group(load('drivers-family-relationships'), 'parentDriverId')
qualified = {(q['raceId'], q['driverId'], q['constructorId']): q['positionText'] for q in load('races-qualifying-results')}
AWAY = ('DNQ', 'DNPQ', 'DNP', 'DNS', 'EX')
num = lambda x: f'{x:g}' if x is not None else '-'
where = lambda r: prix[races[r['raceId']]['grandPrixId']]


def outcome(x):
    text = x['positionText']
    out = f"R{x['round']} {where(x)} {'P' if text.isdigit() else ''}{text}"
    if x['gridPositionText']:
        out += f" (grid {x['gridPositionText']})"
    elif text in AWAY and qualified.get((x['raceId'], x['driverId'], x['constructorId']), '').isdigit():
        out += f" (qualified {qualified[x['raceId'], x['driverId'], x['constructorId']]})"
    if x['reasonRetired'] and text in ('DNF', 'DNS', 'NC', 'DSQ'):
        out += f" {x['reasonRetired']}"
    return out + (' shared car' if x['sharedCar'] else '')


def driver(i):
    d, rows = people[i], sorted(by_driver[i], key=lambda r: (r['year'], r['round'], r['positionDisplayOrder']))
    lines = [f"F1DB {release}: {d['name']} (full name {d['fullName']}), born {d['dateOfBirth']} in {d['placeOfBirth']}, {country[d['countryOfBirthCountryId']]}; nationality {country[d['nationalityCountryId']]}"
             + (f" and {country[d['secondNationalityCountryId']]}" if d['secondNationalityCountryId'] else '') + (f"; died {d['dateOfDeath']}" if d['dateOfDeath'] else '; no date of death in the archive')]
    lines.append(f"totals: entries {d['totalRaceEntries']}, starts {d['totalRaceStarts']}, wins {d['totalRaceWins']}, podiums {d['totalPodiums']}, poles {d['totalPolePositions']}, fastest laps {d['totalFastestLaps']}, laps {d['totalRaceLaps']}, "
                 f"points {num(d['totalPoints'])}, championship points {num(d['totalChampionshipPoints'])}, titles {d['totalChampionshipWins']}, best championship place {d['bestChampionshipPosition'] or '-'}, best result {d['bestRaceResult'] or '-'}, best grid place {d['bestStartingGridPosition'] or '-'}"
                 + (f", sprint starts {d['totalSprintRaceStarts']}, sprint wins {d['totalSprintRaceWins']}" if d.get('totalSprintRaceStarts') else ''))
    started = [r for r in rows if r['positionText'] not in AWAY]
    if rows:
        first, last = rows[0], rows[-1]
        lines.append(f"first entry {first['year']} {where(first)} ({races[first['raceId']]['date']}); last entry {last['year']} {where(last)} ({races[last['raceId']]['date']})")
    if started:
        first, last = started[0], started[-1]
        lines.append(f"first start {first['year']} {where(first)}; last start {last['year']} {where(last)}")
    for title, test in (('wins', lambda r: r['positionNumber'] == 1), ('poles', lambda r: r['polePosition']), ('fastest laps', lambda r: r['fastestLap'])):
        found = [r for r in rows if test(r)]
        if found:
            lines.append(f"{title}: " + ', '.join(f"{k + 1} {r['year']} {where(r)}" for k, r in enumerate({r['raceId']: r for r in found}.values())))
    if kin.get(i):
        lines.append('relatives in F1DB: ' + ', '.join(f"{name(k['driverId'])} ({k['type'].lower().replace('_', ' ')})" for k in kin[i]))
    seasons = group(rows, 'year')
    for y in sorted(set(seasons) | {e['year'] for e in entered[i]}):
        mine, table = seasons.get(y, []), standing.get((i, y))
        teams = list(dict.fromkeys(maker[r['constructorId']] for r in mine))
        cars = list(dict.fromkeys(f"{entrant[e['entrantId']]}{' (test driver)' if e['testDriver'] else ''}" for e in entered[i] if e['year'] == y))
        mates = Counter(o['driverId'] for r in mine for o in by_race[r['raceId']] if o['driverId'] != i and o['constructorId'] == r['constructorId'] and y >= 1958)
        head = f"{y} ({rounds[y]} rounds) {', '.join(teams) or 'no race entry'}"
        if cars:
            head += f" [entrant {', '.join(cars[:5])}]"
        head += f": championship {table['positionText']}, {num(table['points'])} points" if table else ': not in the championship table'
        if mates:
            head += '; same make: ' + ', '.join(f'{name(m)} {n}' for m, n in mates.most_common(4))
        quick = [f"R{s['round']} P{s['positionText']}" for s in sprints.get(i, []) if s['year'] == y]
        lines.append(head + ('. ' + '; '.join(map(outcome, mine)) if mine else '') + (f". sprints: {', '.join(quick)}" if quick else ''))
    return dict(name=d['name'], last_name=d['lastName'], full_name=d['fullName'], born=d['dateOfBirth'], died=d['dateOfDeath'], entries=d['totalRaceEntries'], starts=d['totalRaceStarts'], wins=d['totalRaceWins'], podiums=d['totalPodiums'],
                poles=d['totalPolePositions'], titles=d['totalChampionshipWins'], first=min((r['year'] for r in rows), default=None), last=max((r['year'] for r in rows), default=None),
                races=[f"{r['year']}-{r['round']:02}" for r in {r['raceId']: r for r in rows}.values()], drivers=[name(m) for m, _ in Counter(o['driverId'] for r in rows for o in by_race[r['raceId']] if o['constructorId'] == r['constructorId'] and o['driverId'] != i).most_common(12)], lines=lines)


out = {i: driver(i) for i in sorted(people)}
DEST.parent.mkdir(parents=True, exist_ok=True)
DEST.write_text(json.dumps(dict(release=release, drivers=out), ensure_ascii=False, indent=1)+'\n')
print(DEST.name, len(out))
