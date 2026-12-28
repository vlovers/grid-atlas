#!/usr/bin/env python3
"""Turn the checked race dossiers into digest-bound bundles, one file a season, that the race page reads.

Same rules as for the seasons: a story is published only when every sentence has a verdict and every
sensitive one has passed the second check; both languages carry the same numbers; signed by automation.
"""
import argparse
from datetime import date
import hashlib
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('seasons', ROOT/'scripts/ingest-season-content.py')
seasons = importlib.util.module_from_spec(spec)
spec.loader.exec_module(seasons)
shared = seasons.shared
DOSSIERS = ROOT/'docs/editorial/races/dossiers'
VERDICTS = ROOT/'docs/editorial/fact-store/verdicts/race'
# 1950-2025 from the release the site is pinned to, 2026 from the one that closes the season
FACTS = {k: v for release in ('v2026.17.0', 'v2026.23.0')
         for k, v in json.loads((ROOT/f'docs/editorial/races/archive/f1db-{release}-race-facts.json').read_text())['races'].items()}
DEST = ROOT/'apps/web/src/components/editorial/race-stories'
# The word list of the second check has one home, the content factory.
SENSITIVE = re.compile(re.search(r'export const SENSITIVE = /(.+)/i;', (ROOT/'scripts/content-factory-sensitive.mjs').read_text())[1], re.I)


def story(path):
    dossier = json.loads(path.read_text())
    race, checked = dossier['race_id'], VERDICTS/path.name
    if path.stem != race or race not in FACTS:
        raise ValueError(f'Unknown race {path.name}')
    if not checked.exists():
        return None
    verdicts = json.loads(checked.read_text())['verdicts']
    keys = [hashlib.sha256(f"{x['en']}\n{x['uk']}".encode()).hexdigest()[:16] for s in dossier['sections'] for x in s['sentences']]
    # Whoever rewrites a sensitive sentence never confirms it: another checker reads it first (owner, 2026-12-26).
    def done(v, en):
        second = v.get('sensitive') or {}
        if v.get('verdict') != 'supported' or (second and second.get('checker') == v.get('checker')):
            return False
        return second.get('status') == 'AI_VERIFIED' or not ('human_review' in (v.get('note') or '') or SENSITIVE.search(en))
    texts = [x['en'] for s in dossier['sections'] for x in s['sentences']]
    if not keys or not all(done(verdicts.get(k, {}), en) for k, en in zip(keys, texts)):
        return None
    sections = []
    for i, s in enumerate(dossier['sections']):
        body = {loc: shared.chapter(s['sentences'], loc) for loc in ('en', 'uk')}
        lost = [f"{n}: {x['en'][:60]}" for x in s['sentences'] for n in seasons.unmatched(x['en'], x['uk'])]
        if lost:
            raise ValueError(f'EN/UK numeric mismatch: {race} {i+1}: {lost}')
        sections.append(dict(id=f'race-{race}-{i+1}', title=s['title'], body=body, sources=s['sources']))
    for loc in ('en', 'uk'):
        for section, links in zip(sections, seasons.mentions(race[:4], [s['body'][loc] for s in sections], loc)):
            section.setdefault('links', {})[loc] = links
    release = 'v2026.23.0' if race[:4] == '2026' else 'v2026.17.0'
    text = dict(race=race, dataset_release=release, sections=sections, research_limitations=dossier['research_limitations'])
    day = max([dossier['written_on'], *(verdicts[k]['checked_on'] for k in keys), *(verdicts[k].get('sensitive', {}).get('checked_on', '') for k in keys),
               *(x['accessed_on'] for s in dossier['sections'] for x in s['sources'])])
    return text, dict(race=race, content_sha256=shared.digest(text), actor='automated', decision='automated_verified', verified_on=day, f1db_release=release)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    paths = sorted(DOSSIERS.glob('*.json'))
    ready = [r for r in map(story, paths) if r]
    if any(date.fromisoformat(e['verified_on']) > shared.manuscripts.archive_day() for _, e in ready):
        raise ValueError('Future source check')
    years = {}
    for text, edition in ready:
        years.setdefault(text['race'][:4], []).append((text, edition))
    want = {f'{y}.json': json.dumps(dict(schema_version=1, stories=[a for a, _ in rows], editions=[e for _, e in rows]), ensure_ascii=False, indent=1)+'\n' for y, rows in years.items()}
    have = {p.name: p.read_text() for p in DEST.glob('*.json')} if DEST.exists() else {}
    if args.check:
        if want != have:
            raise SystemExit('Race ingestion drift; run scripts/ingest-race-content.py')
    else:
        DEST.mkdir(parents=True, exist_ok=True)
        for name in set(have) - set(want):
            (DEST/name).unlink()
        for name, payload in want.items():
            (DEST/name).write_text(payload)
    print(json.dumps(dict(ingested=len(ready), waiting=len(paths)-len(ready))))


if __name__ == '__main__':
    main()
