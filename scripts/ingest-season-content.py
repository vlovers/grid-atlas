#!/usr/bin/env python3
"""Turn the checked season dossiers into the digest-bound bundle the season page reads.

Same rules as the constructor bundle: only a dossier whose every sentence has a verdict is published,
EN and UK chapters must carry the same numbers, and the edition is signed by automation, not by a person.
"""
import argparse
from datetime import date
import hashlib
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('constructors', ROOT/'scripts/ingest-constructor-content.py')
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)
DOSSIERS = ROOT/'docs/editorial/seasons/dossiers'
VERDICTS = ROOT/'docs/editorial/fact-store/verdicts/season'
ENTITIES = json.loads((ROOT/'docs/editorial/seasons/archive/season-entities.json').read_text())
GLOSSARY = json.loads((ROOT/'docs/editorial/names/uk-name-glossary.json').read_text())
DEST = ROOT/'apps/web/src/components/editorial/season-encyclopedia.json'


# Names under which a driver is better known than under the one in the archive.
KNOWN_AS = {'nino-farina': ('Giuseppe Farina', 'Джузеппе Фаріна'), 'birabongse-bhanudej': ('Prince Bira', 'Принц Біра')}


# A number may be a figure in one language and a word in the other: `1.5-litre` is naturally `півторалітровий`.
WORDS = {'0': r'zero|нуль|нул', '1': r'one|first|once|single|a (?=second|point|lap|metre|mile|year)|од(?:ин|н[аоуиіе])|перш|півтор|раз', '2': r'two|second|twice|дв[аоіу]|друг|обидв|обо', '3': r'three|third|тр(?:и|ьо|ет)', '4': r'four|чотир|чверт|четвер', '5': r"five|fifth|half|п'ят|пів|половин",
         '6': r'six|шіст|шост|шести', '7': r'seven|сім|сьом|семи', '8': r'eight|вісім|восьм|вісьм', '9': r"nine|ninth|дев'ят", '10': r"\bten|десят", '11': r'eleven|одинадцят', '12': r'twel|дванадцят|dozen|дюжин', '13': r'thirteen|тринадцят', '14': r'fourteen|чотирнадцят',
         '15': r"fifteen|quarter|п'ятнадцят|чверть", '16': r'sixteen|шістнадцят', '17': r'seventeen|сімнадцят', '18': r'eighteen|вісімнадцят', '19': r"nineteen|дев'ятнадцят", '20': r'twent|двадцят', '24': r'twenty-four|day and night|доб|двадцят', '30': r'thirt|half past|тридцят|пів на', '40': r'forty|fortieth|сорок',
         '50': r"fift|half a hundred|п'ятдесят|півсот", '60': r'sixt|шістдесят|годин', '100': r'hundred|сот|сто', '000': r'thousand|тисяч'}


def unmatched(en, uk):
    """Numbers that the other language has neither as a figure nor as a word."""
    a, b = (shared.numbers(shared.joined(x)) for x in (en, uk))
    return sorted(n for n in a ^ b if not (n in WORDS and re.search(WORDS[n], uk if n in a else en, re.I)))


def declined(name):
    """A Ukrainian name in any case: each word without its last vowel, and up to four other letters."""
    words = [re.escape(re.sub(r'[аеєиіїйоуюяь]$', '', w))+r"[а-яіїєґ']{0,4}" for w in re.split(r'[ -]', name)]
    return r"(?<![\w'])"+'[ -]'.join(words)+r"(?![\w-])"


def mentions(year, bodies, loc):
    """The first mention of each driver, team and circuit of this season, by chapter. A name that could mean two things stays plain."""
    people = ENTITIES[year]
    surnames = {d['name'].split(' ')[-1] for d in people['drivers']}
    found = []
    for d in people['drivers']:
        if d['id'] in KNOWN_AS:
            en, uk = KNOWN_AS[d['id']]
            found.append(('driver', d['page'], r'\b(?:'+re.escape(en)+'|'+re.escape(d['name'])+r')\b' if loc == 'en' else '(?i:'+declined(uk)+'|'+declined(GLOSSARY['drivers'][d['id']])+')'))
        elif loc == 'en':
            found.append(('driver', d['page'], r'\b'+re.escape(d['name'])+r'\b'))
        elif d['id'] in GLOSSARY['drivers']:
            found.append(('driver', d['page'], declined(GLOSSARY['drivers'][d['id']])))
    for c in people['constructors']:
        # `Brabham` is also a man and `March` a month; in Ukrainian text only the team keeps Latin letters.
        name, before = c['name'], r'(?<![\w-])(?<!Enzo )(?<!Енцо )'
        if loc == 'en' and (name in surnames or name in ('March', 'Life', 'Eagle', 'Shadow', 'Stewart', 'Hill')):
            before = r'(?<=[Tt]he )(?<![\w-])'
        found.append(('constructor', c['page'], before+re.escape(name)+(r"(?! Grand Prix)(?!\w)(?!-[A-Z])")))
    for c in people['circuits']:
        if loc == 'en':
            found.append(('circuit', c['page'], r'\b(?:'+'|'.join(dict.fromkeys(re.escape(x) for x in (c['name'], c['id'].replace('-', ' ').title(), c['id'].replace('-', ' ').title().replace(' ', '-'))))+r')\b(?! Grand Prix)'))
        elif c['id'] in GLOSSARY['circuits']:
            found.append(('circuit', c['page'], declined(GLOSSARY['circuits'][c['id']])))
    links = [[] for _ in bodies]
    for kind, page, pattern in found:
        for i, body in enumerate(bodies):
            hit = re.search(pattern, body)
            if hit:
                # The page links the first occurrence of the text, so it must be this one, and links must not overlap.
                if body.index(hit[0]) == hit.start() and not any(hit[0] in x['text'] or x['text'] in hit[0] for x in links[i]):
                    links[i].append(dict(text=hit[0], kind=kind, page=page))
                    break
    return links


def article(path):
    dossier = json.loads(path.read_text())
    year, checked = dossier['season_id'], VERDICTS/path.name
    if path.stem != year or not 1950 <= int(year) <= 2026:
        raise ValueError(f'Unknown season {path.name}')
    if not checked.exists():
        return None
    verdicts = json.loads(checked.read_text())['verdicts']
    # A sentence changed after its check has another key, so an unchecked dossier never reaches the page.
    keys = [hashlib.sha256(f"{x['en']}\n{x['uk']}".encode()).hexdigest()[:16] for s in dossier['sections'] for x in s['sentences']]
    if not keys or not all(verdicts.get(k, {}).get('verdict') == 'supported' for k in keys):
        return None
    sections = []
    for i, s in enumerate(dossier['sections']):
        body = {loc: shared.chapter(s['sentences'], loc) for loc in ('en', 'uk')}
        lost = [f"{n}: {x['en'][:60]}" for x in s['sentences'] for n in unmatched(x['en'], x['uk'])]
        if lost:
            raise ValueError(f'EN/UK numeric mismatch: {year} {i+1}: {lost}')
        sections.append(dict(id=f'season-{year}-{i+1}', title=s['title'], body=body, sources=s['sources']))
    for loc in ('en', 'uk'):
        for section, links in zip(sections, mentions(year, [s['body'][loc] for s in sections], loc)):
            section.setdefault('links', {})[loc] = links
    for section, s in zip(sections, dossier['sections']):
        section['rounds'] = sorted({n for x in s['sentences'] for n in x.get('rounds', [])})
    release = 'v2026.23.0' if year == '2026' else 'v2026.17.0'
    text = dict(season=int(year), dataset_release=release, sections=sections, research_limitations=dossier['research_limitations'])
    day = max([dossier['written_on'], *(verdicts[k]['checked_on'] for k in keys), *(verdicts[k].get('sensitive', {}).get('checked_on', '') for k in keys),
               *(x['accessed_on'] for s in dossier['sections'] for x in s['sources'])])
    return text, dict(season=int(year), content_sha256=shared.digest(text), actor='automated', decision='automated_verified', verified_on=day, f1db_release=release)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    ready = [r for r in map(article, sorted(DOSSIERS.glob('*.json'))) if r]
    if any(date.fromisoformat(e['verified_on']) > shared.manuscripts.archive_day() for _, e in ready):
        raise ValueError('Future source check')
    payload = json.dumps(dict(schema_version=1, articles=[a for a, _ in ready], editions=[e for _, e in ready]), ensure_ascii=False, indent=2)+'\n'
    if args.check:
        if not DEST.exists() or DEST.read_text() != payload:
            raise SystemExit('Season ingestion drift; run scripts/ingest-season-content.py')
    else:
        DEST.write_text(payload)
    print(json.dumps(dict(ingested=len(ready), waiting=len(list(DOSSIERS.glob('*.json')))-len(ready))))


if __name__ == '__main__':
    main()
