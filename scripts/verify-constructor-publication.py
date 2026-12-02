#!/usr/bin/env python3
"""Verify the production-built reader against a real, fully imported archive.

No database writes or deployment. Requires explicit local web/API origins.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import urlopen
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]


class Document(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.ids = []; self.links = []; self.meta = []; self.text = []; self.skip = 0; self.h1 = 0
        self.feed(body)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ('script', 'style'): self.skip += 1
        if tag == 'h1': self.h1 += 1
        if attrs.get('id'): self.ids.append(attrs['id'])
        if tag == 'a' and attrs.get('href'): self.links.append(attrs['href'])
        if tag in ('link', 'meta', 'html'): self.meta.append((tag, attrs))

    def handle_endtag(self, tag):
        if tag in ('script', 'style'): self.skip -= 1

    def handle_data(self, data):
        if not self.skip: self.text.append(data)


def norm(text):
    return re.sub(r'\s+', ' ', text).strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', required=True)
    parser.add_argument('--api', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    for origin in (args.web, args.api):
        if urlsplit(origin).hostname not in ('localhost', '127.0.0.1'):
            parser.error('Use a local disposable archive, not production')

    def get(url):
        with urlopen(url, timeout=120) as response:
            assert response.status == 200, url
            return response.read().decode()

    bundle = json.loads((ROOT/'apps/web/src/components/editorial/constructor-encyclopedia.json').read_text())
    articles = {a['constructor_id']: a for a in bundle['articles']}
    rows = []
    for offset in (0, 100):
        rows.extend(json.loads(get(f'{args.api}/api/constructors?limit=100&offset={offset}'))['data'])
    assert len(rows) == len(articles) == 187
    assert {r['external_id'] for r in rows} == set(articles), 'Live canonical identity mismatch'
    assert len({r['id'] for r in rows}) == 187, 'Duplicate numeric routes'
    profiles = {p['constructor_id']:p for p in json.loads((ROOT/'docs/editorial/constructors/encyclopedia-187/profiles.json').read_text())['profiles']}
    for row in rows:
        recorded = profiles[row['external_id']]['result_observations']
        assert row['races'] == recorded['distinct_races'], row['external_id']
        assert row['wins'] == recorded['distinct_winning_races'], row['external_id']
    with ThreadPoolExecutor(max_workers=4) as pool:
        detail_rows = list(pool.map(lambda row: json.loads(get(f'{args.api}/api/constructors/{row["id"]}'))['data'][0], rows))
    details = {row['id']:row for row in detail_rows}

    def verify(pair):
        row, locale = pair
        path = f'/{locale}/constructors/{row["id"]}'
        html = get(args.web+path)
        doc = Document(html)
        article = articles[row['external_id']]
        assert doc.h1 == 1, path
        assert len(doc.ids) == len(set(doc.ids)), f'Duplicate anchor: {path}'
        assert 'constructor-history' in doc.ids, path
        strip = re.search(r'<dl[^>]*data-testid="statistic-strip"[^>]*>([\s\S]*?)</dl>', html)
        assert strip, path
        rendered_stats = [int(re.sub(r'\D', '', unescape(re.sub(r'<[^>]+>', '', value))))
                          for value in re.findall(r'<dd[^>]*>([\s\S]*?)</dd>', strip.group(1))]
        detail = details[row['id']]
        assert rendered_stats == [detail[k] for k in ('seasons','races','wins','podium_finishes')], path
        visible = norm(' '.join(doc.text))
        for section in article['sections']:
            assert section['id'] in doc.ids, path
            for paragraph in re.split(r'\n\n+', section['body'][locale]):
                assert norm(paragraph) in visible, f'Missing actual prose: {path}/{section["id"]}'
            for source in section['sources']:
                assert source['url'] in doc.links, f'Missing reference: {path}'
        assert any(t == 'html' and a.get('lang') == locale for t, a in doc.meta), path
        canon = [a['href'] for t, a in doc.meta if t == 'link' and a.get('rel') == 'canonical']
        assert canon == [args.web+path], (path, canon)
        alternates = {a.get('hreflang'): a['href'] for t, a in doc.meta if t == 'link' and a.get('rel') == 'alternate'}
        for language in ('en', 'uk'):
            assert alternates[language] == f'{args.web}/{language}/constructors/{row["id"]}', path
        assert any(t == 'meta' and a.get('name') == 'description' and len(a.get('content', '')) > 30 for t, a in doc.meta), path
        assert any(t == 'meta' and a.get('property') == 'og:type' and a.get('content') == 'article' for t, a in doc.meta), path
        for link in doc.links:
            if link.startswith('#'):
                assert unescape(link[1:]) in doc.ids, (path, link)
        # Only links introduced by the history reader; other archive controls remain covered by the browser suite.
        history_links = set(re.findall(r'<aside[^>]*aria-label="(?:Context and sources|Контекст і джерела)"[\s\S]*?</aside>', html))
        links = set()
        for aside in history_links:
            links.update(href for href in Document(aside).links if href.startswith('/'))
        return dict(constructor_id=row['external_id'], database_id=row['id'], locale=locale, path=path,
                    sections=len(article['sections']), references=len({s['url'] for c in article['sections'] for s in c['sources']})), links

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(verify, ((row, loc) for row in rows for loc in ('en', 'uk'))))
    paths = {row['path'] for row, _ in results}
    tree = ET.fromstring(get(args.web+'/sitemap.xml'))
    locations = [e.text for e in tree.iter() if e.tag.endswith('}loc')]
    assert len(locations) == len(set(locations)), 'Duplicate sitemap URLs'
    assert {args.web+p for p in paths}.issubset(set(locations)), 'Missing constructor sitemap URLs'
    links = set().union(*(links for _, links in results))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda path: get(args.web+path), sorted(links)))
    for invalid in ('999999', 'not-a-number', '0'):
        try:
            get(args.web+'/en/constructors/'+invalid)
            raise AssertionError('Unknown identity rendered successfully')
        except HTTPError as error:
            assert error.code == 404
    report = dict(checked_at=datetime.now(timezone.utc).isoformat(),
        code_commit=subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
        working_tree_changes_included=True, web_origin=args.web, api_origin=args.api,
        f1db_release=bundle['source']['release'], content_written=187, content_ingested=187,
        automated_editions=187, constructor_routes_verified=187, rendered_language_routes=len(results),
        sitemap_constructor_routes=len(paths), new_internal_links_checked=len(links),
        duplicate_routes=0, missing_manuscripts=0, missing_source_links=0,
        pinned_result_counts_verified=187, localized_statistic_strips_verified=374,
        actual_deployed=0, deployment='Not deployed; owner approval required',
        scope='Production Next build and full pinned F1DB import in disposable PostgreSQL; no response fixtures',
        source_verification='Existing AI-assisted source observations retained; no new independent human review claimed',
        routes=[r for r, _ in results])
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k != 'routes'}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
