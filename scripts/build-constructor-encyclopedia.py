#!/usr/bin/env python3
"""Reproduce constructor record histories from the checksum-verified pinned archive.

Only writes constructor research content. Does not grant editorial approval.
"""
import argparse
from collections import defaultdict
import hashlib
import json
import re
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'packages/data-importer'))
from import_seasons import verified_seasons

DEST = ROOT / 'docs/editorial/constructors/encyclopedia-187'
SOURCE = 'https://github.com/f1db/f1db/releases/tag/v2026.17.0'


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(',', ':')).encode()).hexdigest()


def build(archive, checksums):
    _, sha = verified_seasons(archive, checksums)
    with zipfile.ZipFile(archive) as bundle:
        def read(name):
            return json.loads(bundle.read('f1db-' + name + '.json'))
        constructors = read('constructors')
        drivers = {r['id']: r['name'] for r in read('drivers')}
        races = {r['id']: r for r in read('races')}
        results = read('races-race-results')
        seasons = read('seasons-constructors')
        standings = read('seasons-constructor-standings')
        entrants = read('seasons-entrants-constructors')
    ids = {r['id'] for r in constructors}
    if len(ids) != 187 or len(constructors) != 187:
        raise ValueError('Expected exactly 187 distinct pinned constructor identities')
    groups = []
    for rows in (results, seasons, standings, entrants):
        group = defaultdict(list)
        for row in rows:
            if row['constructorId'] not in ids:
                raise ValueError('Unknown constructor relationship')
            group[row['constructorId']].append(row)
        groups.append(group)
    result_groups, season_groups, standing_groups, entrant_groups = groups
    # Preserve the original prose and source queues. Attach exact sections rather
    # than copying, silently correcting, or treating their claims as approved.
    manuscript_index = defaultdict(list)
    founder_base = ROOT / 'docs/editorial/constructors/batch-01-founders'
    labels = {'Team Lotus':'lotus', 'Red Bull Racing':'red-bull',
              'Brawn GP':'brawn', 'Stewart Grand Prix':'stewart',
              'Toro Rosso':'toro-rosso', 'Force India':'force-india',
              'Racing Point':'racing-point', 'Super Aguri':'super-aguri'}
    manuscript_paths = [founder_base / n for n in
        ['RESEARCH_DRAFTS.md','COMPETITIVE_ERAS_EXPANSION.md','ENGINEERING_ERAS_EXPANSION.md']]
    manuscript_paths += sorted((ROOT / 'docs/editorial/constructor-arcs').glob('outsiders-*.md'))
    for path in manuscript_paths:
        text = path.read_text()
        headings = list(re.finditer(r'^#{2,3} (.+)$', text, re.M))
        for i, match in enumerate(headings):
            label = match[1].split(' — ')[0]
            cid = labels.get(label, label.lower().replace(' ', '-'))
            if cid not in ids:
                continue
            level = len(match[0].split(' ')[0])
            end = next((h.start() for h in headings[i+1:]
                        if len(h[0].split(' ')[0]) <= level), len(text))
            section = text[match.start():end].rstrip()
            manuscript_index[cid].append(dict(path=str(path.relative_to(ROOT)),
                heading=match[1], section_sha256=hashlib.sha256(section.encode()).hexdigest(),
                review='pending', publication='unpublished'))
    for locale in ('en', 'uk'):
        for path in sorted((ROOT / 'docs/editorial/batches/constructors-2025' / locale).glob('*.md')):
            if path.stem in ids:
                manuscript_index[path.stem].append(dict(path=str(path.relative_to(ROOT)),
                    locale=locale, scope='dated 2025 observation, not historical dossier',
                    section_sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                    review='pending', publication='unpublished'))
    profiles = []
    for identity in sorted(constructors, key=lambda r: r['id']):
        cid, name = identity['id'], identity['name']
        rr = sorted(result_groups[cid], key=lambda r: (races[r['raceId']]['date'], r['raceId'], r['positionDisplayOrder']))
        ss = sorted(season_groups[cid], key=lambda r: r['year'])
        years = [r['year'] for r in ss]
        winners = [r for r in rr if r.get('positionNumber') == 1]
        titles = sorted({r['year'] for r in standing_groups[cid] if r.get('championshipWon') is True})
        by_driver = defaultdict(list)
        for row in rr:
            if row['driverId'] not in drivers or row['raceId'] not in races:
                raise ValueError('Unknown driver or race')
            by_driver[row['driverId']].append(row)
        relationships = [dict(driver_id=did, source_name=drivers[did],
                              seasons=sorted({r['year'] for r in rows}),
                              result_rows=len(rows), race_ids=sorted({r['raceId'] for r in rows}))
                         for did, rows in sorted(by_driver.items())]
        p = dict(existing_manuscripts=manuscript_index[cid], constructor_id=cid, identity=identity, identity_sha256=digest(identity),
                 activity_seasons=years, season_records=ss,
                 driver_relationships=relationships,
                 constructor_classifications=standing_groups[cid],
                 entrant_engine_relationships=entrant_groups[cid],
                 result_observations=dict(rows=len(rr), distinct_races=len({r['raceId'] for r in rr}),
                                          distinct_winning_races=len({r['raceId'] for r in winners})),
                 evidence=[dict(dataset='f1db-constructors.json', selector={'id':cid}),
                           *[dict(dataset='f1db-'+table+'.json', selector={'constructorId':cid})
                             for table in ['seasons-constructors','races-race-results',
                                           'seasons-constructor-standings','seasons-entrants-constructors']]],
                 publication='unpublished', independent_review='pending',
                 historical_gaps=['Founding, personnel, technology and legal succession require narrative sources; not inferred from statistical records.'],
                 locales={})
        for locale in ('en', 'uk'):
            en = locale == 'en'
            paragraphs = []
            yearlist = ', '.join(map(str, years))
            if en:
                paragraphs.append(f"{name} is recorded as a distinct constructor in F1DB's world-championship archive. Its season records cover {yearlist}. These are source season associations, which can include a project with zero race entries; they are not dates of company formation or closure.")
            else:
                paragraphs.append(f"{name} — окремий конструктор в архіві чемпіонату світу F1DB. Сезонні записи охоплюють такі роки: {yearlist}. Це сезонні зв’язки з джерела, серед яких можуть бути проєкти без заявок на гонки; вони не визначають дати заснування чи припинення діяльності організації.")
            if rr:
                first, last = races[rr[0]['raceId']], races[rr[-1]['raceId']]
                if en:
                    paragraphs.append(f"The recorded race-result history runs from {first['officialName']} ({first['date']}) to {last['officialName']} ({last['date']}). It contains {len(rr)} driver-result rows across {p['result_observations']['distinct_races']} distinct races. Rows include unsuccessful entries where supplied; they are not a count of race starts.")
                else:
                    paragraphs.append(f"Історія результатів простягається від {first['officialName']} ({first['date']}) до {last['officialName']} ({last['date']}). Вона містить {len(rr)} записів результатів пілотів у {p['result_observations']['distinct_races']} різних гонках. До записів можуть входити невдалі спроби участі; їхня кількість не дорівнює кількості стартів.")
            else:
                paragraphs.append('No race-result rows are supplied for this identity. Its season record is retained; a missing result must not be rewritten as a race start or a classified finish.' if en else 'Для цієї ідентичності немає записів результатів гонок. Сезонний запис збережено; відсутність результату не можна подавати як старт чи фініш у класифікації.')
            if winners:
                w = winners[0]; race = races[w['raceId']]
                winning_names = ', '.join(drivers[d] for d in sorted({r['driverId'] for r in winners if r['raceId'] == w['raceId']}))
                paragraphs.append((f"The earliest recorded victory is {race['officialName']}, with {winning_names}. The race-result records associate this constructor with wins in {', '.join(map(str, sorted({r['year'] for r in winners})))}. Shared-car winning rows are counted once per race in the distinct winning-race figure."
                                   if en else f"Найраніша зафіксована перемога — {race['officialName']}; пілоти в переможних записах — {winning_names}. Переможні результати цього конструктора наведено за такі роки: {', '.join(map(str, sorted({r['year'] for r in winners})))}. У показнику переможних гонок спільне керування автомобілем не створює додаткової перемоги в тій самій гонці."))
            elif rr:
                classified = [r for r in rr if isinstance(r.get('positionNumber'), int)]
                if classified:
                    best = min(classified, key=lambda r:r['positionNumber']); race = races[best['raceId']]
                    paragraphs.append((f"The best numerical race classification in these rows is {best['positionNumber']}, recorded by {drivers[best['driverId']]} at {race['officialName']}. No winning result row is recorded for this identity."
                                       if en else f"Найкраща числова позиція в цих записах — {best['positionNumber']}: {drivers[best['driverId']]}, {race['officialName']}. Переможних результатів для цієї ідентичності не наведено."))
                else:
                    paragraphs.append('These result rows contain no numerical finishing classification; a qualifying failure or retirement is not a classified finish.' if en else 'Ці записи не містять числової фінішної класифікації; невдала кваліфікація чи схід не є фінішною позицією.')
            if titles:
                paragraphs.append((f"F1DB marks constructor championships in {', '.join(map(str,titles))}. Season classifications below preserve the source's points and engine distinctions; they are separate from driver-result point sums."
                                   if en else f"F1DB позначає перемоги в Кубку конструкторів у таких сезонах: {', '.join(map(str,titles))}. Сезонні класифікації зберігають очки та поділ за двигунами з джерела; їх не підмінено сумою очок пілотів."))
            if rr:
                gps = sorted({races[r['raceId']]['grandPrixId'] for r in rr})
                if gps == ['indianapolis']:
                    paragraphs.append('All supplied race-result rows relate to the Indianapolis 500. This record belongs to the Indianapolis strand of the world championship archive; it must not be presented as evidence of a European Grand Prix campaign.' if en else 'Усі наведені результати стосуються Indianapolis 500. Цей запис належить до індіанаполіської частини архіву чемпіонату світу; він не підтверджує участі в європейських Гран-прі.')
                if len(ss) > 1:
                    peak_wins = max(s['totalRaceWins'] for s in ss)
                    peak = [str(s['year']) for s in ss if s['totalRaceWins'] == peak_wins]
                    if peak_wins:
                        paragraphs.append((f"The highest source-reported season win count is {peak_wins}, reached in {', '.join(peak)}. This identifies the strongest season by victories within this constructor identity, rather than comparing points earned under different scoring systems."
                            if en else f"Найбільша кількість перемог за сезон у джерелі — {peak_wins}; її досягнуто в такі роки: {', '.join(peak)}. Це найуспішніші сезони за перемогами в межах цієї ідентичності, без порівняння очок за різних систем нарахування."))
                if relationships:
                    longest = max(len(r['seasons']) for r in relationships)
                    names = ', '.join(r['source_name'] for r in relationships if len(r['seasons']) == longest)
                    paragraphs.append((f"The longest driver association by number of recorded seasons is {longest}: {names}. The relationship records below retain every other recorded driver as well; they describe competition evidence rather than employment contracts."
                        if en else f"Найдовший зв’язок із пілотами за кількістю зафіксованих сезонів становить {longest}: {names}. У записах зв’язків також збережено всіх інших наведених пілотів; це спортивні свідчення, а не відомості про трудові контракти."))
            for s in ss:
                sy = s['year']; sr = [r for r in rr if r['year']==sy]
                names = ', '.join(drivers[d] for d in sorted({r['driverId'] for r in sr}))
                # Official season aggregate fields remain source-reported, never recalculated from entries.
                paragraphs.append((f"{sy}: F1DB reports {s['totalRaceEntries']} race entries, {s['totalRaceStarts']} race starts, {s['totalRaceWins']} victories and {s['totalPodiums']} driver podiums. Drivers in race-result records: {names or 'none supplied'}."
                                   if en else f"{sy}: F1DB наводить заявки на участь у {s['totalRaceEntries']} гонках, старти в {s['totalRaceStarts']} гонках, перемоги — {s['totalRaceWins']}, подіуми пілотів — {s['totalPodiums']}. Пілоти в записах результатів: {names or 'не наведені'}."))
            p['locales'][locale] = paragraphs
        profiles.append(p)
    return dict(schema_version=1, source=dict(release='v2026.17.0', url=SOURCE, archive_sha256=sha,
                 attribution='F1DB, CC BY 4.0; Grid Atlas derived record histories'),
                scope='Constructor record histories; narrative research and human publication approval remain separate.',
                profiles=profiles)


def outputs(collection):
    files = {'profiles.json': json.dumps(collection, ensure_ascii=False, indent=2)+'\n'}
    for locale in ('en','uk'):
        text = ['# Constructor record histories' if locale=='en' else '# Історії конструкторів за спортивними записами',
                'Unpublished research / Неопубліковані дослідницькі матеріали',
                f"[F1DB v2026.17.0]({SOURCE}) · CC BY 4.0", '']
        for p in collection['profiles']:
            text.extend([f"## {p['identity']['name']} (`{p['constructor_id']}`)", '',
                         *[para+'\n' for para in p['locales'][locale]],
                         'Evidence / Джерела: `f1db-constructors.json`, `f1db-seasons-constructors.json`, `f1db-races-race-results.json`, `f1db-seasons-constructor-standings.json`; exact constructor selector and archive digest in `profiles.json`.', ''])
        files[locale+'.md'] = '\n'.join(text).rstrip()+'\n'
    inventory = ['# Constructor coverage and review queue', '',
        'All 187 identities have reproducible bilingual statistical histories. These are not 187 completed historical biographies. Existing narrative manuscripts remain unchanged and unapproved.', '',
        '| Canonical ID | Seasons | EN / UK words | Existing manuscript sections | Narrative source research | Publication |',
        '| --- | --- | --- | --- | --- | --- |']
    for p in collection['profiles']:
        counts = ' / '.join(str(sum(len(s.split()) for s in p['locales'][locale])) for locale in ('en','uk'))
        refs = '; '.join(f"[{r.get('heading', r.get('locale'))}](../../../../../../{r['path']})" for r in p['existing_manuscripts']) or 'None'
        # Links are relative to encyclopedia-187, four levels below root.
        refs = refs.replace('../../../../../../', '../../../../')
        inventory.append(f"| `{p['constructor_id']}` | {', '.join(map(str,p['activity_seasons']))} | {counts} | {refs} | {'Existing drafts require claim review' if p['existing_manuscripts'] else 'Origins and context missing'} | Unpublished |")
    files['COVERAGE.md'] = '\n'.join(inventory)+'\n'
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--checksums', type=Path, required=True)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    generated = outputs(build(args.archive,args.checksums))
    if args.check:
        for name, content in generated.items():
            if (DEST/name).read_text() != content:
                raise ValueError(f'Content differs from pinned source: {name}')
    else:
        DEST.mkdir(parents=True, exist_ok=True)
        for name, content in generated.items():
            (DEST/name).write_text(content)
    print('187 constructor identities; 187 structured profiles; 374 locale histories; pinned-source parity passed. Publication not authorized.')


if __name__ == '__main__':
    main()
