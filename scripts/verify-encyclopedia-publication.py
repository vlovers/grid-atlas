#!/usr/bin/env python3
"""Read-only receipts for every circuit/constructor dossier on an explicit origin.

Production mode requires HTTPS and never performs database writes or fixture tests.
The API origin may be private; run on the authorized release host if necessary.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import threading
import time
from urllib.parse import urlsplit
from urllib.request import urlopen
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('constructor_receipts', ROOT/'scripts/verify-constructor-publication.py')
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('web', 'api', 'output'):
        parser.add_argument('--'+key, required=True)
    parser.add_argument('--production', action='store_true')
    parser.add_argument('--requests-per-second', type=float, default=0, help='Bound requests against a rate-limited origin; zero is unlimited')
    args = parser.parse_args()
    args.web = args.web.rstrip('/')
    args.api = args.api.rstrip('/')
    for origin in (args.web, args.api):
        url = urlsplit(origin)
        if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password or url.query or url.fragment or url.path:
            parser.error('Explicit credential-free HTTP(S) origins required')
    if args.production:
        if urlsplit(args.web).scheme != 'https' or urlsplit(args.web).hostname in ('localhost', '127.0.0.1', '::1'):
            parser.error('Production receipts require the real public HTTPS origin')
    elif urlsplit(args.web).hostname not in ('localhost', '127.0.0.1'):
        parser.error('Use --production explicitly for a public origin')

    if args.requests_per_second < 0:
        parser.error('Request rate must be nonnegative')
    request_lock = threading.Lock()
    next_request = [0.0]

    def get(url):
        if args.requests_per_second:
            with request_lock:
                delay = next_request[0] - time.monotonic()
                if delay > 0:
                    time.sleep(delay)
                next_request[0] = time.monotonic() + 1 / args.requests_per_second
        with urlopen(url, timeout=120) as response:
            assert response.status == 200 and response.url == url, ('Unexpected status or redirect', url)
            return response.read().decode()

    bundle = json.loads((ROOT/'apps/web/src/components/editorial/constructor-encyclopedia.json').read_text())
    constructors = {a['constructor_id']:a for a in bundle['articles']}
    circuits = {p.stem:json.loads(p.read_text()) for p in (ROOT/'apps/web/src/components/editorial/circuit-dossiers').glob('*.json')}
    facts = {c['circuit_id']:c for c in json.loads((ROOT/'docs/editorial/circuit-completion/archive/f1db-v2026.17.0-circuit-facts.json').read_text())['circuits']}
    profiles = {p['constructor_id']:p for p in json.loads((ROOT/'docs/editorial/constructors/encyclopedia-187/profiles.json').read_text())['profiles']}
    baseline = 'v2026.23.0' not in {s['release_tag'] for s in json.loads(get(f'{args.api}/api/sources'))['data']}
    entities = []
    for kind, content, expected in [('circuits', circuits, 78), ('constructors', constructors, 187)]:
        rows = []
        for offset in range(0, expected, 100):
            rows.extend(json.loads(get(f'{args.api}/api/{kind}?limit=100&offset={offset}'))['data'])
        assert len(rows) == len(content) == expected
        assert {r['external_id'] for r in rows} == set(content)
        assert len({r['id'] for r in rows}) == expected
        for row in rows:
            cid = row['external_id']
            if kind == 'circuits':
                assert row['races'] == len(facts[cid]['races']), cid
            else:
                # The profiles were written on v2026.17.0. A newer archive only adds races; its exact totals are compared by verify-archive-release.py.
                observed = profiles[cid]['result_observations']
                counted, written = (row['races'], row['wins']), (observed['distinct_races'], observed['distinct_winning_races'])
                assert counted == written if baseline else counted[0] >= written[0] and counted[1] >= written[1], cid
            entities.append((kind, row, content[cid]))

    def verify(task):
        kind, row, article, locale = task
        path = f'/{locale}/{kind}/{row["id"]}'
        html = get(args.web+path)
        document = reader.Document(html)
        visible = reader.norm(' '.join(document.text))
        assert document.h1 == 1 and len(document.ids) == len(set(document.ids)), path
        marker = 'circuit-dossier-sections' if kind == 'circuits' else 'constructor-history'
        assert f'data-testid="{marker}"' in html, path
        if kind == 'circuits':
            prose = [s['text'][locale] for s in article['sections']] + [s['change'][locale] for s in article['layout_timeline']]
            sources = [source for section in article['sections']+article['layout_timeline'] for source in section['sources']]
            assert 'A dedicated circuit history is not available yet.' not in visible, path
        else:
            prose = [s['body'][locale] for s in article['sections']]
            sources = [source for section in article['sections'] for source in section['sources']]
            assert f'data-constructor-id="{row["external_id"]}"' in html, path
        assert prose and sources, path
        for text in prose:
            for paragraph in re.split(r'\n\n+', text):
                assert reader.norm(paragraph) in visible, ('Missing rendered paragraph', path)
        for source in sources:
            assert source['url'].startswith('https://') and source['url'] in document.links, ('Missing citation', path)
        canonical = [a['href'] for tag, a in document.meta if tag == 'link' and a.get('rel') == 'canonical']
        assert canonical == [args.web+path], (path, canonical)
        alternates = {a.get('hreflang'):a['href'] for tag, a in document.meta if tag == 'link' and a.get('rel') == 'alternate'}
        assert alternates == {lang:f'{args.web}/{lang}/{kind}/{row["id"]}' for lang in ('en','uk')} | {'x-default':f'{args.web}/uk/{kind}/{row["id"]}'}, path
        metadata = {a.get('name', a.get('property')):a.get('content') for tag, a in document.meta if tag == 'meta'}
        for name in ('description', 'og:title', 'og:description', 'og:url', 'og:locale', 'twitter:card'):
            assert metadata.get(name), (path, name)
        assert metadata['og:url'] == args.web+path and 'noindex' not in metadata.get('robots', ''), path
        assert any(tag == 'html' and a.get('lang') == locale for tag, a in document.meta), path
        for link in document.links:
            if link.startswith('#'):
                assert link[1:] in document.ids, (path, link)
        return dict(kind=kind, canonical_id=row['external_id'], database_id=row['id'], locale=locale,
                    url=args.web+path, paragraphs=len(prose), references=len({s['url'] for s in sources}),
                    rendered_text_sha256=hashlib.sha256('\n'.join(prose).encode()).hexdigest(), status=200)

    with ThreadPoolExecutor(max_workers=4) as pool:
        receipts = list(pool.map(verify, ((kind, row, article, locale) for kind, row, article in entities for locale in ('en','uk'))))
    sitemap = ET.fromstring(get(args.web+'/sitemap.xml'))
    locations = [e.text for e in sitemap.iter() if e.tag.endswith('}loc')]
    assert len(locations) == len(set(locations))
    assert {r['url'] for r in receipts}.issubset(set(locations))
    report = dict(checked_at=datetime.now(timezone.utc).isoformat(),
        verification_checkout_sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
        web_origin=args.web, api_origin=args.api, production_origin_verified=args.production,
        circuits=78, constructors=187, dossier_identities_verified=265, language_routes_verified=len(receipts),
        actual_published_dossiers=265 if args.production else 0, deployed_commit_sha=None,
        deployment_commit_note='Deployment commit must be corroborated separately by the existing release host/provider; route content hashes identify the exact checked text.',
        sitemap_urls=len(locations), source_reference_failures=0, missing_dossiers=0, receipts=receipts)
    output = Path(args.output)
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k != 'receipts'},ensure_ascii=False,indent=2))


if __name__ == '__main__':
    main()
