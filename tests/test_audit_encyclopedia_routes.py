"""The route audit must pass a correct site and report each defect class found in the 3 Dec 2026 audit."""
import json
import subprocess
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/audit-encyclopedia-routes.py'


class StreamedHeadingTests(unittest.TestCase):
    def test_loading_heading_is_not_counted_as_a_second_resolved_heading(self):
        import importlib.util
        spec=importlib.util.spec_from_file_location('route_head',SCRIPT)
        module=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        loading='<section aria-busy="true"><h1>Time Machine</h1></section>'
        parser=module.Head();parser.feed(loading+'<div hidden><section><h1>Time Machine</h1></section></div>')
        self.assertEqual(parser.h1,1)
        parser=module.Head();parser.feed(loading+'<h1>One</h1><h1>Two</h1>')
        self.assertEqual(parser.h1,2,'real duplicate headings must still fail')


def page(base, loc, path, *, canonical=True, alts=True, og=True, lang=None, desc='Description {p}', title='Title {p}', switch=True, h1=1, extra=''):
    other = 'uk' if loc == 'en' else 'en'
    me, counter = f'{base}/{loc}{path}', f'{base}/{other}{path}'
    head = f'<title>{title.format(p=loc + path)}</title>'
    if desc: head += f'<meta name="description" content="{desc.format(p=loc + path)}">'
    head += '<meta name="robots" content="index, follow">'
    if canonical: head += f'<link rel="canonical" href="{me}">'
    if alts: head += f'<link rel="alternate" hrefLang="{loc}" href="{me}"><link rel="alternate" hrefLang="{other}" href="{counter}"><link rel="alternate" hrefLang="x-default" href="{base}/uk{path}">'
    if og:
        head += f'<meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:url" content="{me}">'
        head += f'<meta property="og:locale" content="{"uk_UA" if loc == "uk" else "en_GB"}"><meta name="twitter:card" content="summary">'
    body = '<h1>x</h1>' * h1 + (f'<a href="/{other}{path}">switch</a>' if switch else '') + f'<a href="/{loc}/">home</a><a href="/{loc}/a">a</a><a href="/{loc}/b">b</a>' + extra
    return f'<!doctype html><html lang="{lang or loc}"><head>{head}</head><body>{body}</body></html>'


def serve(builder):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args): pass

        def do_GET(self):
            base = f'http://127.0.0.1:{self.server.server_port}'
            if self.path == '/sitemap.xml':
                body = '<urlset>' + ''.join(f'<url><loc>{base}/{l}{p}</loc></url>' for l in ('en', 'uk') for p in ('/', '/a', '/b')) + '</urlset>'
                ctype = 'application/xml'
            else:
                parts = self.path.split('/')
                loc, path = parts[1], '/' + '/'.join(parts[2:]) if len(parts) > 2 and parts[2] else '/'
                if loc not in ('en', 'uk'): self.send_response(404); self.end_headers(); return
                body = builder(base, loc, path); ctype = 'text/html'
            data = body.encode(); self.send_response(200); self.send_header('content-type', ctype); self.send_header('content-length', str(len(data))); self.end_headers(); self.wfile.write(data)
    server = HTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def audit(builder):
    server = serve(builder)
    try:
        run = subprocess.run([sys.executable, str(SCRIPT), '--web-url', f'http://127.0.0.1:{server.server_port}', '--workers', '2'], capture_output=True, text=True, timeout=120)
    finally:
        server.shutdown()
        server.server_close()
    return run.returncode, json.loads(run.stdout.splitlines()[0])['violations']


class RouteAuditTests(unittest.TestCase):
    def test_correct_site_passes(self):
        code, violations = audit(lambda b, l, p: page(b, l, p))
        self.assertEqual((code, violations), (0, {}))

    def test_each_defect_class_is_reported(self):
        cases = {
            'canonical_not_self': dict(canonical=False),
            'hreflang': dict(alts=False),
            'social_og_title': dict(og=False),
            'html_lang': dict(lang='en-US'),
            'description_missing': dict(desc=''),
            'h1_count': dict(h1=2),
            'language_switch_missing': dict(switch=False),
            'duplicate_title': dict(title='Same title'),
            'duplicate_description': dict(desc='Same description'),
            'cross_locale_link': dict(extra='<a href="/uk/zzz">x</a><a href="/en/zzz">y</a>'),
        }
        for expected, options in cases.items():
            with self.subTest(expected):
                code, violations = audit(lambda b, l, p, o=options: page(b, l, p, **o))
                self.assertEqual(code, 1)
                self.assertIn(expected, violations)


if __name__ == '__main__':
    unittest.main()
