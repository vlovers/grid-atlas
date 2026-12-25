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
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('constructors', ROOT/'scripts/ingest-constructor-content.py')
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)
DOSSIERS = ROOT/'docs/editorial/seasons/dossiers'
VERDICTS = ROOT/'docs/editorial/fact-store/verdicts/season'
DEST = ROOT/'apps/web/src/components/editorial/season-encyclopedia.json'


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
        en, uk = (shared.numbers(shared.joined(body[loc])) for loc in ('en', 'uk'))
        if en != uk:
            raise ValueError(f'EN/UK numeric mismatch: {year} {i+1}: {sorted(en ^ uk)}')
        sections.append(dict(id=f'season-{year}-{i+1}', title=s['title'], body=body, sources=s['sources']))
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
