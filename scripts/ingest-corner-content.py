#!/usr/bin/env python3
"""Turn the checked corner dossiers into one bundle a circuit, laid out by historical layout, that the circuit page reads.

A circuit is published only when every sentence has a verdict and every sensitive one a second check. A turn number
appears only for the layout whose dated numbered map is named; every other layout keeps the order of the lap.
"""
import argparse
import hashlib
import importlib.util
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('races', ROOT/'scripts/ingest-race-content.py')
races = importlib.util.module_from_spec(spec)
spec.loader.exec_module(races)
seasons, shared = races.seasons, races.shared
BASE = ROOT/'docs/editorial/circuit-corners'
VERDICTS = ROOT/'docs/editorial/fact-store/verdicts/corner'
FACTS = json.loads((BASE/'archive/f1db-v2026.17.0-corner-facts.json').read_text())
DEST = ROOT/'apps/web/src/components/editorial/circuit-corners'
people = {}
for year in seasons.ENTITIES.values():
    for d in year['drivers']:
        people.setdefault(d['id'], d)
DRIVER_ID = {d['page']: d['id'] for d in people.values()}


def mentions(bodies, loc):
    """Links to drivers. Only those whose surname stem occurs at all are tried: the archive holds hundreds."""
    text = ' '.join(bodies)
    def near(d):
        name = d['name'] if loc == 'en' else seasons.GLOSSARY['drivers'].get(d['id'], '')
        return d['id'] in seasons.KNOWN_AS or (name and re.sub(r'[аеєиіїйоуюяь]$', '', re.split(r'[ -]', name)[-1]) in text)
    seasons.ENTITIES['corners'] = dict(drivers=[d for d in people.values() if near(d)], constructors=[], circuits=[])
    return seasons.mentions('corners', bodies, loc)


# `before 2022`, `the 2022 season` and `until 1998` date a rebuilding, not a race
YEAR = r'(?<!before )(?<!until )(?<!since )(?<![Ff]rom )(?<!\d[-–])(?<!before the )(?<!ahead of )(?<!ahead of the )(?<![Ff]or )(?<!to )(?<!winter of )\b(?:19[5-9]\d|20[0-2]\d)\b(?! season| works|[-–]\d{4})'


def approved(verdict, en):
    second = verdict.get('sensitive') or {}
    if verdict.get('verdict') != 'supported' or (second and second.get('checker') == verdict.get('checker')):
        return False
    return second.get('status') == 'AI_VERIFIED' or not ('human_review' in (verdict.get('note') or '') or races.SENSITIVE.search(en))


ROMAN = dict(XI=11, XII=12, XIII=13, XIV=14, XV=15, XVI=16, XVII=17, XVIII=18, XIX=19, XX=20, XXI=21)


def plain(text):
    """For comparing figures only: `5.148 km` and `5,148 км` are one length, and Ukrainian writes centuries in Roman numerals."""
    text = text.replace('’', "'")
    text = re.sub(r'\b(\d{1,2})[.,](\d{3})(?=\s*(?:km|км)\b)', r'\1\2', text)
    return re.sub(r'\b([XVI]+)(?= (?:століт|ст\.))', lambda m: str(ROMAN.get(m[1], m[1])), text)


def labels(points):
    """Moves the number off the line and away from its neighbours, so that a finger can hit it. Deterministic."""
    if not points:
        return []
    cx, cy = (sum(p[i] for p in points)/len(points) for i in (0, 1))
    spots = []
    for i, (x, y) in enumerate(points):
        dx, dy = x-cx, y-cy
        size = math.hypot(dx, dy) or 1
        spots.append([x+dx/size*30+i*.01, y+dy/size*30])
    for _ in range(400):
        for i, a in enumerate(spots):
            for j, b in enumerate(spots):
                if i < j:
                    dx, dy = b[0]-a[0], b[1]-a[1]
                    gap = math.hypot(dx, dy) or .01
                    if gap < 54:
                        push = (54-gap)/2
                        a[0] -= dx/gap*push; a[1] -= dy/gap*push
                        b[0] += dx/gap*push; b[1] += dy/gap*push
            for x, y in points:
                dx, dy = a[0]-x, a[1]-y
                gap = math.hypot(dx, dy) or .01
                if gap < 27:
                    a[0] += dx/gap*(27-gap); a[1] += dy/gap*(27-gap)
        for a in spots:
            a[0], a[1] = min(max(a[0], -12), 512), min(max(a[1], -12), 512)
    return [[round(x), round(y)] for x, y in spots]


def circuit(path):
    data = json.loads(path.read_text())
    name = data['circuit_id']
    entry, dossier_path = f'corners-{name}', BASE/f'dossiers/corners-{name}.json'
    checked = VERDICTS/f'{entry}.json'
    if not dossier_path.exists() or not checked.exists():
        return None
    dossier, verdicts = json.loads(dossier_path.read_text()), json.loads(checked.read_text())['verdicts']
    sections = {s['title']['en']: s for s in dossier['sections']}
    keys = [c['key'] for c in data['corners']]
    if len(set(keys)) != len(keys) or set(sections)-set(keys):
        raise ValueError(f'{name}: sections and corners differ: {sorted(set(sections)-set(keys))}')
    key_of = lambda x: hashlib.sha256(f"{x['en']}\n{x['uk']}".encode()).hexdigest()[:16]
    rows = [x for s in dossier['sections'] for x in s['sentences']]
    if not rows or not all(approved(verdicts.get(key_of(x), {}), x['en']) for x in rows):
        return None
    lost = [f"{n}: {x['en'][:60]}" for x in rows for n in seasons.unmatched(plain(x['en']), plain(x['uk']))]
    if lost:
        raise ValueError(f'EN/UK numeric mismatch: {name}: {lost}')
    layouts = []
    for line in FACTS['corners'][entry]['lines'][1:]:
        order, layout, km, first, last = re.match(r'R(\d+) layout (\S+), ([\d.]+) km, \d+ championship races (\d{4})-(\d{4}):', line).groups()
        held = [(key, f) for key, f in races.FACTS.items() if f['circuit'] == name and first <= key[:4] <= last]
        numbering = data['numbering'].get(layout)
        corners = []
        for c in data['corners']:
            spot = c['at'].get(layout)
            if spot is None:
                continue
            # a bend that the dated map leaves without a number stays without one here too
            if spot['numbers'] and (not numbering or len(spot['numbers']) != len(spot['points'])):
                raise ValueError(f"{layout} {c['key']}: numbers need a dated map, and each its place")
            told = [x for x in sections.get(c['key'], {'sentences': []})['sentences'] if not x.get('rounds') or int(order) in x['rounds']]
            # A sentence bound to a layout and to the year of a race on it tells an event; the rest describes the corner.
            events, rest = [], []
            for x in told:
                year = next(iter(re.findall(YEAR, x['en'])), None) if x.get('rounds') else None
                # a sentence taken over from a race story names its race itself
                race = next(((key, f) for key, f in held if (key == x['race'] if x.get('race') else year and key[:4] == year) and on_layout(key, layout)), None)
                (events if race else rest).append((x, race))
            events.sort(key=lambda e: e[1][0][:4])  # by year; within a year the order of the text
            parts = [dict(en=' '.join(x['en'] for x, _ in rest), uk=' '.join(x['uk'] for x, _ in rest))] if rest else []
            parts += [dict(en=x['en'], uk=x['uk'], race=dict(key=r[0], page=str(r[1]['id']), year=int(r[0][:4]))) for x, r in events]
            for loc in ('en', 'uk'):
                for part, found in zip(parts, mentions([q[loc] for q in parts], loc)):
                    part.setdefault('links', {})[loc] = [dict(text=m['text'], driver=DRIVER_ID[m['page']]) for m in found]
            urls = list(dict.fromkeys(e['url'] for x in told for e in [*verdicts[key_of(x)].get('evidence', []), *(verdicts[key_of(x)].get('sensitive') or {}).get('evidence', [])]))
            corners.append(dict(key=c['key'], name=spot.get('name', c['name']), place=c.get('place') if spot.get('name', c['name']) is None else None, aliases=c['aliases'] if numbering or 'name' not in spot else [],
                                numbers=spot['numbers'], points=spot['points'], parts=parts, sources=urls))
        if not corners:
            continue  # a historical layout nobody has marked yet: the page does not offer it
        numbers = [n for c in corners for n in c['numbers']]
        if numbering and sorted(numbers) != list(range(1, len(numbers)+1)):
            raise ValueError(f'{layout}: turn numbers {numbers}')
        spots = labels([p for c in corners for p in c['points']])
        for c in corners:
            c['labels'] = [spots.pop(0) for _ in c['points']]
        length = float(km)
        length = int(length) if length.is_integer() else length  # JavaScript reads 10.0 as 10, and the digests would differ
        layouts.append(dict(id=layout, km=length, first=int(first), last=int(last), numbering=numbering, corners=corners))
    text = dict(circuit_id=name, dataset_release=FACTS['release'], layouts=layouts[::-1], research_limitations=dossier['research_limitations'])
    day = max(v['checked_on'] for v in verdicts.values())
    return dict(text, edition=dict(content_sha256=shared.digest(text), actor='automated', decision='automated_verified', verified_on=day))


LAYOUT_OF = FACTS['layout_of']


def on_layout(race, layout):
    return LAYOUT_OF.get(race) == layout


for race, f in races.FACTS.items():
    f['id'] = FACTS['race_page'].get(race)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    paths = sorted((BASE/'layouts').glob('*.json'))
    want = {f"{c['circuit_id']}.json": json.dumps(c, ensure_ascii=False, indent=1)+'\n' for c in map(circuit, paths) if c}
    want['index.json'] = json.dumps(sorted(n[:-5] for n in want))+'\n'
    have = {p.name: p.read_text() for p in DEST.glob('*.json')} if DEST.exists() else {}
    if args.check:
        if want != have:
            raise SystemExit('Corner ingestion drift; run scripts/ingest-corner-content.py')
    else:
        DEST.mkdir(parents=True, exist_ok=True)
        for old in set(have)-set(want):
            (DEST/old).unlink()
        for file, payload in want.items():
            (DEST/file).write_text(payload)
    print(json.dumps(dict(ingested=len(want)-1, waiting=len(paths)-len(want)+1)))


if __name__ == '__main__':
    main()
