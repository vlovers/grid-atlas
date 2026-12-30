#!/usr/bin/env python3
"""Reproducible, read-only coverage audit of every encyclopedia entity.

Writes CONTENT_MATRIX.csv, CONTENT_SUMMARY.csv, MEDIA_MATRIX.csv, FEATURE_MATRIX.csv
and coverage-summary.json. Never approves, publishes or edits content.

  python3 scripts/audit-current-state.py --archive ZIP --checksums TXT \
      --api-url http://127.0.0.1:3901/api --web-url http://127.0.0.1:3900 \
      --lane pr433=git:origin/editorial/v3-audit --output docs/audit/current-state

A lane is a place that holds drafts outside this checkout: NAME=git:REF or NAME=dir:PATH.
Status rules and depth targets are the constants below; change them to re-score.
"""
import argparse
import csv
import io
import json
import re
import subprocess
import sys
import tarfile
import urllib.error
import urllib.request
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'packages/data-importer'))
from import_seasons import verified_seasons  # noqa: E402  checksum-verifies the archive

# Minimum English words and distinct source hosts for a text to count as a full dossier.
TARGETS = {
    'driver:champion': (800, 2), 'driver:winner': (600, 2), 'driver:100_starts': (400, 2),
    'driver:starter': (100, 1), 'driver:no_start': (60, 1),
    'constructor:major': (500, 2), 'constructor:minor': (100, 1),
    'circuit:10_plus_races': (500, 2), 'circuit:other': (200, 2),
    'season': (800, 2), 'race': (400, 2), 'story': (600, 2), 'rivalry': (600, 2),
}
STATUSES = ['MISSING', 'DATA_ONLY', 'PARTIAL', 'DRAFT', 'NEEDS_REVIEW', 'VERIFIED', 'INTEGRATED', 'PUBLISHED']
FIELDS = ['category', 'entity_id', 'name', 'tier', 'in_f1db', 'in_database', 'page_http_en', 'page_http_uk',
          'status', 'text_lane', 'words_en', 'words_uk', 'target_words_en', 'source_hosts', 'target_hosts',
          'rendered_on_site', 'fact_check', 'published_images', 'image_candidates', 'available_in_production']
WORD = re.compile(r"[^\W_]+(?:[’'-][^\W_]+)*")
SKIP = ('script', 'style', 'details', 'a', 'small', 'h1', 'h2', 'nav')  # never counted as editorial prose
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


def words(text):
    return len(WORD.findall(text))


def hosts(urls):
    return {urlsplit(u).hostname.removeprefix('www.') for u in urls if u and urlsplit(u).hostname}


def prose(text):
    """Reader-facing prose only: no citations, reference definitions, comments or editor notes."""
    text = re.split(r'^## (?:Unresolved editorial work|Sources|Джерела)', text, flags=re.M)[0]
    text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    lines = [l for l in text.splitlines() if 'http' not in l and not re.match(r'\s*(#|>|\*\*(Status|Routes|Read|UK|Quick|Connections)|UNPUBLISHED|---)', l)]
    return re.sub(r'\[[^\]]*\]', '', '\n'.join(lines))


class Extract(HTMLParser):
    """Text of elements carrying one of the wanted data-testid values, plus external image sources."""

    def __init__(self, wanted):
        super().__init__()
        self.wanted, self.depth, self.skip, self.text, self.images = wanted, 0, 0, [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'img':
            self.images.append(a.get('src') or '')
        if tag in VOID:
            return
        if tag in SKIP:
            self.skip += 1
        if self.depth or a.get('data-testid') in self.wanted:
            self.depth += 1

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if tag in SKIP and self.skip:
            self.skip -= 1
        if self.depth:
            self.depth -= 1

    def handle_data(self, data):
        if self.depth and not self.skip:
            self.text.append(data)


def fetch(url):
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, ''


def catalogue(api, kind):
    out, offset = {}, 0
    while True:
        rows = json.loads(fetch(f'{api}/{kind}?limit=100&offset={offset}')[1])['data']
        out.update({r['external_id']: r['id'] for r in rows})
        if len(rows) < 100:
            return out
        offset += 100


def lane_files(spec):
    """Yield (relative path, text) below docs/editorial for a git ref or directory."""
    kind, _, where = spec.partition(':')
    if kind == 'git':
        raw = subprocess.check_output(['git', '-C', str(ROOT), 'archive', where, 'docs/editorial'])
        with tarfile.open(fileobj=io.BytesIO(raw)) as tar:
            return {m.name: tar.extractfile(m).read().decode() for m in tar if m.isfile() and m.name.endswith(('.md', '.json'))}
    base = Path(where)
    return {str(p.relative_to(base)): p.read_text(encoding='utf-8') for p in (base / 'docs/editorial').rglob('*') if p.suffix in ('.md', '.json')}


def drafts(files, lane, add):
    """Register every bilingual draft in a lane as add(category, id, lane, en, uk, hosts, structured)."""
    pairs = defaultdict(dict)
    for path, text in files.items():
        m = re.match(r'docs/editorial/(?:biography-expansion-batch-2|drivers/[^/]+|seasons/[^/]+)/manuscripts/(.+)\.(en|uk)\.md$', path)
        if m:
            pairs[('season' if '/seasons/' in path else 'driver', m[1], path.rsplit('/manuscripts', 1)[0], True)][m[2]] = text
        m = re.match(r'docs/editorial/(?:longform|reading-editions)/v1/([a-z-]+)\.(en|uk)\.md$', path)
        if m:
            alias = {'prost': 'alain-prost', 'senna': 'ayrton-senna'}.get(m[1], m[1])
            pairs[('driver', alias, path.rsplit('/', 1)[0], False)][m[2]] = text
        m = re.match(r'docs/editorial/batches/season-historical-stories/(en|uk)/(\d{4})\.md$', path)
        if m:
            pairs[('season', m[2], 'season-historical-stories', False)][m[1]] = text
        m = re.match(r'docs/editorial/(?:dossiers/(.+)|pilots/(senna)/(en|uk)\.dossier)(?:\.(en|uk))?\.json$', path)
        if m:
            d = json.loads(text)
            body = '\n'.join(c['statement'] for c in d['claims'])
            pairs[('driver', d['driver_id'], path.rsplit('/', 1)[0], True)][d['locale']] = body + '\n' + '\n'.join(s['source_url'] for s in d['sources'])
        m = re.match(r'docs/editorial/(season|race|driver|rivalry)-arcs/.*volume.*\.md$', path)
        if m:
            for block in re.split(r'^## ', text, flags=re.M)[1:]:
                head, en = block.split('\n', 1)[0], re.search(r'^### EN.*?$(.*?)(?=^### UK)', block, re.M | re.S)
                uk = re.search(r'^### UK.*?$(.*)', block, re.M | re.S)
                if not en or not uk:
                    continue
                key = head.split(' — ')[0].strip()
                add(m[1], key, lane, words(prose(en[1])), words(prose(uk[1])), hosts(re.findall(r'https://[^\s)>\]]+', block)), False)
    for (category, key, _, structured), t in pairs.items():
        add(category, key, lane, words(prose(t.get('en', ''))), words(prose(t.get('uk', ''))),
            hosts(re.findall(r'https://[^\s)>\]"]+', t.get('en', ''))), structured)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--archive', type=Path, required=True)
    ap.add_argument('--checksums', type=Path, required=True)
    ap.add_argument('--api-url', required=True)
    ap.add_argument('--web-url', required=True)
    ap.add_argument('--lane', action='append', default=[])
    ap.add_argument('--production-url', help='Public origin; without it nothing can be PUBLISHED')
    ap.add_argument('--output', type=Path, required=True)
    args = ap.parse_args()
    verified_seasons(args.archive, args.checksums)
    with zipfile.ZipFile(args.archive) as z:
        f1db = lambda n: json.loads(z.read(f'f1db-{n}.json'))  # noqa: E731
        drivers, constructors, circuits, layouts = f1db('drivers'), f1db('constructors'), f1db('circuits'), f1db('circuits-layouts')
        races, gps, chassis, engines = f1db('races'), f1db('grands-prix'), f1db('chassis'), f1db('engines')
        makers, seasons, results = f1db('engine-manufacturers'), f1db('seasons'), f1db('races-race-results')
    components = ROOT / 'apps/web/src/components'
    load = lambda p: json.loads((components / p).read_text())  # noqa: E731

    # Drafts: normalise headings to F1DB identifiers; anything unmatched is reported, never dropped.
    slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().translate(str.maketrans('éäöüç', 'eaouc'))).strip('-')  # noqa: E731
    known = {'driver': {d['id'] for d in drivers}, 'season': {str(s['year']) for s in seasons},
             'race': {f"{r['year']}-{r['grandPrixId']}": r['id'] for r in races}}
    texts, unmatched = defaultdict(list), []

    def add(category, key, lane, en, uk, source_hosts, structured):
        ident = slug(key)
        if category == 'race':
            ident = known['race'].get(ident)
        elif category in known and ident not in known[category]:
            ident = None
        if ident is None:
            unmatched.append(f'{lane}:{category}:{key}')
            return
        texts[(category, str(ident))].append(dict(lane=lane, en=en, uk=uk, hosts=len(source_hosts), structured=structured, name=key))

    drafts(lane_files(f'dir:{ROOT}'), 'main-docs', add)
    for lane in args.lane:
        name, _, spec = lane.partition('=')
        drafts(lane_files(spec), name, add)

    # Media: publication registry versus research candidates.
    published, candidates = Counter(), defaultdict(list)
    for asset in load('media/publication.json')['assets']:
        if asset['status'] == 'verified':
            published[(asset['subject']['type'], asset['subject']['id'])] += 1
    media_docs = ROOT / 'docs/media'
    seen = set()
    for path, key in (('candidates.json', 'assets'), ('cross-era-staging.json', 'entries'),
                      ('batch-290-new-candidates.json', 'assets'), ('circuit-intake-410/candidates.json', None)):
        data = json.loads((media_docs / path).read_text())
        rows = data if isinstance(data, list) else data.get(key) or next(v for v in data.values() if isinstance(v, list))
        for a in rows:
            subject, page = a.get('subject') or {}, a.get('file_page_url') or a.get('source_url') or a.get('id')
            if subject.get('id') and page not in seen:
                seen.add(page)
                licence = a.get('license') or {}
                candidates[(subject['type'], subject['id'])].append((licence.get('identifier') if isinstance(licence, dict) else licence) or 'unknown')

    api, web = args.api_url.rstrip('/'), args.web_url.rstrip('/')
    ids = {k: catalogue(api, k) for k in ('drivers', 'constructors', 'circuits')}
    db_seasons = {str(s['year']) for s in json.loads(fetch(f'{api}/seasons?limit=100')[1])['data']}
    with ThreadPoolExecutor(8) as pool:
        lists = pool.map(lambda y: (int(y), json.loads(fetch(f'{api}/seasons/{y}/races?limit=100')[1])['data']), sorted(db_seasons))
        season_races = {(year, r['round']): r['id'] for year, found in lists for r in found}

    encyclopedia = load('editorial/constructor-encyclopedia.json')
    c_articles = {a['constructor_id']: a for a in encyclopedia['articles']}
    dossiers = {p.stem: json.loads(p.read_text()) for p in (components / 'editorial/circuit-dossiers').glob('*.json')}
    source = (components / 'stories/editorial-draft-articles.ts').read_text()
    stories = json.JSONDecoder().raw_decode(source[source.index('= {') + 2:])[0]
    raced = Counter(r['circuitId'] for r in races)
    evidence = json.loads((ROOT / 'docs/editorial/circuit-evidence/factcheck-tasks.json').read_text())
    claims = defaultdict(Counter)
    for task in evidence:
        claims[task['circuit_id']]['supported' if task['status'] in ('dataset_supported', 'passages_cover_numbers') else 'open'] += 1

    rows = []

    def row(category, ident, name, tier, page=None, in_db=True, marker=(), target=None, fact='none', subject=None):
        rows.append(dict(category=category, entity_id=ident, name=name, tier=tier, in_f1db=category not in ('story', 'rivalry'), in_database=in_db,
                         page=page, marker=marker, target=TARGETS.get(target, (0, 0)), fact_check=fact,
                         published_images=published[(subject or category, str(ident))], image_candidates=len(candidates[(subject or category, str(ident))])))

    for d in drivers:
        tier = ('champion' if d['totalChampionshipWins'] else 'winner' if d['totalRaceWins'] else
                '100_starts' if d['totalRaceStarts'] >= 100 else 'starter' if d['totalRaceStarts'] else 'no_start')
        db = ids['drivers'].get(d['id'])
        row('driver', d['id'], d['name'], tier, db and f'/drivers/{db}', bool(db), ('published-article', 'driver-article'), f'driver:{tier}')
    for c in constructors:
        tier = 'major' if c['totalRaceStarts'] >= 50 or c['totalPodiums'] else 'minor'
        db, limits = ids['constructors'].get(c['id']), c_articles[c['id']]['research_limitations']
        row('constructor', c['id'], c['name'], tier, db and f'/constructors/{db}', bool(db), ('constructor-history-section',), f'constructor:{tier}',
            'central_anchors_only' if 'not renewed verification' in limits else 'writer_source_check')
    for c in circuits:
        tier, db = '10_plus_races' if raced[c['id']] >= 10 else 'other', ids['circuits'].get(c['id'])
        n = claims[c['id']]
        row('circuit', c['id'], c['name'], tier, db and f'/circuits/{db}', bool(db), ('circuit-biography', 'circuit-dossier-sections', 'circuit-moments'),
            f'circuit:{tier}', f"token_match {n['supported']}/{sum(n.values())}")
    for s in seasons:
        y = str(s['year'])
        row('season', y, f'{y} season', 'all', f'/seasons/{y}', y in db_seasons, (), 'season')
    for r in races:
        db = season_races.get((r['year'], r['round']))
        row('race', r['id'], f"{r['year']} {r['grandPrixId']}", 'all', db and f'/races/{db}', bool(db), (), 'race')
    for g in gps:
        row('grand_prix', g['id'], g['fullName'], 'all', None, False)
    for x in layouts:
        row('circuit_layout', x['id'], x['id'], 'all', None, True)
    for name, items in (('chassis', chassis), ('engine', engines), ('engine_manufacturer', makers)):
        for x in items:
            row(name, x['id'], x['fullName'] if 'fullName' in x else x['name'], 'all', None, False)
    for slug_ in re.findall(r'"slug": "([\w-]+)"', (components / 'stories/editorial-publication.ts').read_text()):
        row('story', slug_, slug_, 'moment', f'/stories/moments/{slug_}', False, ('MAIN',), 'story', 'ai_review_digest')
    for (category, ident), found in sorted(texts.items()):
        if category == 'rivalry':
            row('rivalry', ident, found[0]['name'], 'all', None, False, (), 'rivalry')

    def visit(item):
        out = {}
        for locale in ('en', 'uk'):
            if not item['page']:
                out[locale] = ('', 0, [])
                continue
            status, html = fetch(f"{web}/{locale}{item['page']}")
            if item['marker'] == ('MAIN',):
                html = re.sub(r'<main\b', '<main data-testid="MAIN"', html, count=1)
            parser = Extract(item['marker'])
            parser.feed(html)
            out[locale] = (status, words(' '.join(parser.text)), [i for i in parser.images if i.startswith('http')])
        return out

    # Every page of every entity is requested in both locales.
    with ThreadPoolExecutor(10) as pool:
        visits = list(pool.map(visit, rows))

    external_images = Counter()
    for item, seen_pages in zip(rows, visits):
        for locale in ('en', 'uk'):
            external_images.update(urlsplit(i).hostname for i in seen_pages[locale][2])
        item['page_http_en'], item['page_http_uk'] = seen_pages['en'][0], seen_pages['uk'][0]
        shown_en, shown_uk = seen_pages['en'][1], seen_pages['uk'][1]
        target, min_hosts = item.pop('target')
        item['target_words_en'], item['target_hosts'] = target or '', min_hosts or ''
        ident = str(item['entity_id'])
        item['rendered_on_site'] = bool(shown_en and shown_uk)
        found = texts.get((item['category'], ident), [])
        if item['rendered_on_site']:
            if item['category'] == 'constructor':
                n = len(hosts(s['url'] for sec in c_articles[ident]['sections'] for s in sec['sources']))
                shown_en, shown_uk = (words(' '.join(sec['body'][x] for sec in c_articles[ident]['sections'])) for x in ('en', 'uk'))
            elif item['category'] == 'circuit':
                d = dossiers[ident]
                n = len(hosts(s['url'] for part in d['sections'] + d['layout_timeline'] for s in part['sources']))
            else:  # moment pages mix prose with result panels, so count the manuscript itself
                n = ''
                shown_en, shown_uk = (words(' '.join(p for sec in stories[ident][x] for p in sec['paragraphs'])) for x in ('en', 'uk'))
            item.update(words_en=shown_en, words_uk=shown_uk, source_hosts=n, text_lane='site')
            item['status'] = 'INTEGRATED' if shown_en >= target and (n == '' or n >= min_hosts) else 'PARTIAL'
            if item['status'] == 'INTEGRATED' and args.production_url and item['page']:
                if fetch(args.production_url.rstrip('/') + '/en' + item['page'])[0] == 200:
                    item['status'] = 'PUBLISHED'
        elif found:
            best = max(found, key=lambda t: (t['en'], t['structured']))
            item.update(words_en=best['en'], words_uk=best['uk'], source_hosts=best['hosts'], text_lane=best['lane'])
            full = best['en'] >= target and best['uk'] > 0 and best['hosts'] >= min_hosts
            item['status'] = 'NEEDS_REVIEW' if best['structured'] and full else 'DRAFT'
        else:
            item.update(words_en=0, words_uk=0, source_hosts=0, text_lane='')
            item['status'] = 'DATA_ONLY' if item['in_database'] else 'MISSING'
        item['available_in_production'] = item['status'] == 'PUBLISHED'

    args.output.mkdir(parents=True, exist_ok=True)

    def write(name, fields, data):
        with (args.output / name).open('w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fields, extrasaction='ignore', lineterminator='\n')
            w.writeheader()
            w.writerows(data)

    write('CONTENT_MATRIX.csv', FIELDS, rows)
    groups = defaultdict(list)
    for r in rows:
        groups[(r['category'], 'ALL')].append(r)
        if r['tier'] != 'all':
            groups[(r['category'], r['tier'])].append(r)
    summary = []
    for (category, tier), g in groups.items():
        text = sorted(r['words_en'] for r in g if r['words_en'])
        count = Counter(r['status'] for r in g)
        summary.append(dict(category=category, tier=tier, total=len(g), in_database=sum(r['in_database'] for r in g),
                            **{s: count[s] for s in STATUSES}, with_en=sum(r['words_en'] > 0 for r in g), with_uk=sum(r['words_uk'] > 0 for r in g),
                            with_sources=sum(bool(r['source_hosts']) for r in g), rendered=sum(r['rendered_on_site'] for r in g),
                            median_words_en=text[len(text) // 2] if text else 0,
                            words_to_target_en=sum(max(0, (r['target_words_en'] or 0) - (r['words_en'] or 0)) for r in g),
                            with_published_image=sum(r['published_images'] > 0 for r in g), with_image_candidate=sum(r['image_candidates'] > 0 for r in g)))
    write('CONTENT_SUMMARY.csv', list(summary[0]), summary)

    svg = {x['layout_id']: x['license'] for x in load('circuit-layout-manifest.json')}
    media = []
    for r in rows:
        if r['category'] in ('story', 'rivalry', 'race', 'season', 'grand_prix', 'engine'):
            continue
        ident, kind = str(r['entity_id']), r['category']
        drawing = kind == 'circuit_layout' and ident in svg
        media.append(dict(category=kind, entity_id=ident, name=r['name'], tier=r['tier'],
                          asset_type='layout_svg' if kind == 'circuit_layout' else 'photograph', published_assets=int(drawing) or r['published_images'],
                          research_candidates=r['image_candidates'], candidate_licenses='|'.join(sorted(set(candidates[(kind, ident)]))),
                          published_license=svg.get(ident, ''),
                          rights_status='source_attributed_no_independent_review' if drawing else 'approved' if r['published_images'] else 'candidate_unreviewed' if r['image_candidates'] else 'none'))
    write('MEDIA_MATRIX.csv', list(media[0]), media)

    features = json.loads((ROOT / 'docs/audit/current-state/features.json').read_text())
    for f in features:
        f['http_en'], f['http_uk'] = (fetch(f"{web}/{l}{f['route']}")[0] for l in ('en', 'uk'))
    write('FEATURE_MATRIX.csv', ['feature', 'route', 'http_en', 'http_uk', 'status', 'evidence', 'gaps'], features)

    report = dict(f1db_release='v2026.17.0', commit=subprocess.check_output(['git', '-C', str(ROOT), 'rev-parse', 'HEAD'], text=True).strip(),
                  lanes=[':'.join((l.split(':', 1)[0], Path(l.split(':', 1)[1]).name)) if '=dir:' in l else l for l in args.lane], production_url=args.production_url, targets={k: list(v) for k, v in TARGETS.items()},
                  unmatched_drafts=unmatched, external_images_on_pages=dict(external_images),
                  races_with_results=len({r['raceId'] for r in results}), non_200_pages=sum(str(r[k]) not in ('', '200') for r in rows for k in ('page_http_en', 'page_http_uk')))
    (args.output / 'coverage-summary.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    for s in summary:
        print({k: v for k, v in s.items() if v})
    print(json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    main()
