#!/usr/bin/env python3
"""Route-level audit of every sitemap URL (EN and UK): status, language, SEO tags, canonical and hreflang pairs,
language-switch targets, internal links, orphans and duplicates. Read-only; exits non-zero on any violation.

Usage: audit-encyclopedia-routes.py --web-url http://127.0.0.1:3351 [--output report.json]
The site must run with SITE_URL equal to --web-url so canonical and hreflang URLs are absolute.
"""
import argparse, collections, json, re, sys, time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.error import HTTPError
from urllib.parse import urldefrag, urljoin, urlparse
from urllib.request import Request, urlopen


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = None; self.title = ''; self.meta = {}; self.links = []; self.hrefs = []; self.h1 = 0; self.ld = []
        self._title = False; self._seen_title = False; self._ld = False; self._buf = ''
        self._busy_sections = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'section': self._busy_sections.append(a.get('aria-busy') == 'true')
        if tag == 'html': self.lang = a.get('lang')
        elif tag == 'title' and not self._seen_title: self._title = self._seen_title = True  # the first one is the document title; SVG titles follow
        elif tag == 'meta' and (a.get('name') or a.get('property')): self.meta[a.get('name') or a.get('property')] = a.get('content', '')
        elif tag == 'link': self.links.append(a)
        elif tag == 'a' and a.get('href'): self.hrefs.append(a['href'])
        # Next streams a temporary aria-busy loading section followed by the
        # resolved page. Its loading heading is removed when the boundary resolves.
        elif tag == 'h1' and not any(self._busy_sections): self.h1 += 1
        elif tag == 'script' and a.get('type') == 'application/ld+json': self._ld = True; self._buf = ''

    def handle_endtag(self, tag):
        if tag == 'section' and self._busy_sections: self._busy_sections.pop()
        if tag == 'title': self._title = False
        elif tag == 'script' and self._ld: self.ld.append(self._buf); self._ld = False

    def handle_data(self, data):
        if self._title: self.title += data
        elif self._ld: self._buf += data


def fetch(url):
    try:
        with urlopen(Request(url, headers={'User-Agent': 'grid-atlas-route-audit'}), timeout=45) as r:
            return r.status, r.headers.get('content-type', ''), r.read().decode('utf8', 'replace')
    except HTTPError as e:
        return e.code, '', ''
    except Exception as e:  # noqa: BLE001
        return 0, '', str(e)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--web-url', required=True); ap.add_argument('--output'); ap.add_argument('--workers', type=int, default=8)
    args = ap.parse_args(); base = args.web_url.rstrip('/'); host = urlparse(base).netloc
    status, _, xml = fetch(base + '/sitemap.xml')
    if status != 200: sys.exit(f'sitemap.xml returned {status}')
    urls = re.findall(r'<loc>([^<]+)</loc>', xml)
    pages = {}

    def one(u):
        st, ct, body = fetch(u); p = Head(); p.feed(body)
        alts = {(l.get('hrefLang') or l.get('hreflang')): l.get('href') for l in p.links if l.get('rel') == 'alternate' and (l.get('hrefLang') or l.get('hreflang'))}
        pages[u] = dict(status=st, ctype=ct, lang=p.lang, title=p.title.strip(), desc=p.meta.get('description', ''), robots=p.meta.get('robots', ''),
                        og={k: v for k, v in p.meta.items() if k.startswith('og:') or k.startswith('twitter:')}, h1=p.h1, ld=p.ld, hrefs=p.hrefs,
                        canonical=next((l.get('href') for l in p.links if l.get('rel') == 'canonical'), None), alts=alts)

    t0 = time.time()
    with ThreadPoolExecutor(args.workers) as ex: list(ex.map(one, urls))
    seg = lambda u: urlparse(u).path.split('/')[1]
    issues = collections.defaultdict(list)
    inbound = collections.Counter()
    for u, r in pages.items():
        path = urlparse(u).path; loc = seg(u); other = 'uk' if loc == 'en' else 'en'; counter = base + '/' + other + path[3:]
        if r['status'] != 200: issues['status'].append((u, r['status']))
        if 'text/html' not in r['ctype']: issues['content_type'].append(u)
        if r['lang'] != loc: issues['html_lang'].append((u, r['lang']))
        if not r['title']: issues['title_missing'].append(u)
        if not r['desc']: issues['description_missing'].append(u)
        if 'noindex' in r['robots']: issues['noindex_in_sitemap'].append(u)
        if r['canonical'] != u: issues['canonical_not_self'].append((u, r['canonical']))
        if set(r['alts']) != {'uk', 'en', 'x-default'} or r['alts'].get(loc) != u or r['alts'].get(other) != counter: issues['hreflang'].append((u, r['alts']))
        if counter not in pages: issues['counterpart_not_in_sitemap'].append(u)
        if r['h1'] != 1: issues['h1_count'].append((u, r['h1']))
        og = r['og']
        for key in ('og:title', 'og:description', 'og:url', 'og:locale', 'twitter:card'):
            if not og.get(key): issues['social_' + key.replace(':', '_')].append(u)
        if og.get('og:url') and og['og:url'] != u: issues['og_url_not_canonical'].append((u, og['og:url']))
        if og.get('og:locale') and og['og:locale'] != ('uk_UA' if loc == 'uk' else 'en_GB'): issues['og_locale'].append((u, og['og:locale']))
        for blob in r['ld']:
            try: json.loads(blob)
            except ValueError: issues['jsonld_invalid'].append(u)
        switch = False
        for h in r['hrefs']:
            target, _ = urldefrag(urljoin(u, h)); pu = urlparse(target)
            if pu.netloc != host: continue
            inbound[pu.scheme + '://' + pu.netloc + pu.path] += 1
            if pu.path.split('/')[1:2] == [other]:
                if target.split('?')[0] == counter: switch = True
                else: issues['cross_locale_link'].append((u, target))
            elif pu.path.split('/')[1:2] not in (['en'], ['uk']) and not pu.path.startswith(('/_next', '/fonts', '/media', '/images', '/api')) and pu.path not in ('', '/'):
                issues['link_without_locale'].append((u, target))
        if not switch: issues['language_switch_missing'].append(u)
    for key in ('title', 'desc'):
        seen = collections.defaultdict(list)
        for u, r in pages.items():
            if r[key]: seen[(seg(u), r[key])].append(u)
        issues['duplicate_' + ('title' if key == 'title' else 'description')] = [(k[1][:90], v[:3]) for k, v in seen.items() if len(v) > 1]
    issues['orphan'] = [u for u in pages if inbound[u] == 0 and urlparse(u).path.count('/') > 1]
    issues = {k: v for k, v in issues.items() if v}
    report = dict(pages=len(pages), seconds=round(time.time() - t0, 1), violations={k: len(v) for k, v in issues.items()}, samples={k: v[:5] for k, v in issues.items()})
    if args.output: open(args.output, 'w').write(json.dumps(report, ensure_ascii=False, indent=1))
    print(json.dumps({'pages': report['pages'], 'violations': report['violations']}, ensure_ascii=False))
    for k, v in issues.items(): print(k, v[:3])
    sys.exit(1 if issues else 0)


if __name__ == '__main__':
    main()
