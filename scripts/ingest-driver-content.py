#!/usr/bin/env python3
"""Turn the checked biographies into digest-bound files, and publish only those the editor approved.

    python3 scripts/ingest-driver-content.py             docs/editorial/drivers/ready/ and the approved ones for the site
    python3 scripts/ingest-driver-content.py --check     nothing may differ
    python3 scripts/ingest-driver-content.py --preview <web source directory>   every ready biography, for a private preview only

A biography is ready when every sentence has a verdict from an AI checker, every sensitive one has passed the second
check and both languages carry the same numbers. Ready is not approved: a person records the decision, bound to the
digest of the exact text, in docs/editorial/drivers/publication.json. This script never writes that file.
"""
import argparse
from datetime import date
import hashlib
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('races', ROOT/'scripts/ingest-race-content.py')
races = importlib.util.module_from_spec(spec)
spec.loader.exec_module(races)
seasons, shared = races.seasons, races.shared
RELEASE = 'v2026.23.0'
BASE = ROOT/'docs/editorial/drivers'
VERDICTS = ROOT/'docs/editorial/fact-store/verdicts/driver'
FACTS = json.loads((BASE/f'archive/f1db-{RELEASE}-driver-facts.json').read_text())['drivers']
READY, DECISIONS = BASE/'ready', BASE/'publication.json'
DEST = 'components/editorial/driver-biographies'


def entities(driver):
    """Everybody and everything of the seasons this driver took part in, by canonical identifier; the driver is not linked to their own page."""
    first, last = FACTS[driver]['first'], FACTS[driver]['last']
    years = [y for y in seasons.ENTITIES if first and first <= int(y) <= last]
    merged = {kind: {} for kind in ('drivers', 'constructors', 'circuits')}
    for y in years:
        for kind, rows in seasons.ENTITIES[y].items():
            for r in rows:
                merged[kind].setdefault(r['id'], dict(r, page=r['id']))
    merged['drivers'].pop(driver, None)
    return {kind: list(rows.values()) for kind, rows in merged.items()}


def second(v, en):
    """A sensitive sentence needs a second checker, who is not the one that wrote its present wording."""
    s = v.get('sensitive') or {}
    if v.get('verdict') != 'supported' or (s and s.get('checker') == v.get('checker')):
        return False
    return s.get('status') == 'AI_VERIFIED' or not ('human_review' in (v.get('note') or '') or races.SENSITIVE.search(en))


def biography(path):
    dossier = json.loads(path.read_text())
    driver, checked = dossier['driver_id'], VERDICTS/path.name
    if path.stem != driver or driver not in FACTS:
        raise ValueError(f'Unknown driver {path.name}')
    if not checked.exists():
        return None
    verdicts = json.loads(checked.read_text())['verdicts']
    texts = [x for s in dossier['sections'] for x in s['sentences']]
    keys = [hashlib.sha256(f"{x['en']}\n{x['uk']}".encode()).hexdigest()[:16] for x in texts]
    if not keys or not all(second(verdicts.get(k, {}), x['en']) for k, x in zip(keys, texts)):
        return None
    lost = [f"{n}: {x['en'][:60]}" for x in texts for n in seasons.unmatched(x['en'], x['uk'])]
    if lost:
        raise ValueError(f'EN/UK numeric mismatch: {driver}: {lost}')
    sections = [dict(id=f'biography-{i+1}', title=s['title'], body={loc: shared.chapter(s['sentences'], loc) for loc in ('en', 'uk')}, sources=s['sources']) for i, s in enumerate(dossier['sections'])]
    seasons.ENTITIES[f'driver:{driver}'] = entities(driver)
    for loc in ('en', 'uk'):
        for section, links in zip(sections, seasons.mentions(f'driver:{driver}', [s['body'][loc] for s in sections], loc)):
            section.setdefault('links', {})[loc] = links
    text = dict(driver=driver, dataset_release=RELEASE, sections=sections, research_limitations=dossier['research_limitations'])
    day = max([dossier['written_on'], *(verdicts[k]['checked_on'] for k in keys), *(verdicts[k].get('sensitive', {}).get('checked_on', '') for k in keys),
               *(x['accessed_on'] for s in dossier['sections'] for x in s['sources'])])
    return dict(schema_version=1, biography=text, edition=dict(driver=driver, content_sha256=shared.digest(text), actor='automated', decision='automated_verified', verified_on=day, f1db_release=RELEASE))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--preview', type=Path)
    args = parser.parse_args()
    paths = sorted((BASE/'dossiers').glob('*.json'))
    ready = {r['edition']['driver']: r for r in map(biography, paths) if r}
    if any(date.fromisoformat(r['edition']['verified_on']) > shared.manuscripts.archive_day() for r in ready.values()):
        raise ValueError('Future source check')
    write = lambda r: json.dumps(r, ensure_ascii=False, indent=1)+'\n'
    if args.preview:
        if ROOT/'apps' in args.preview.resolve().parents:
            raise SystemExit('A preview is a separate copy, never the source of the site')
        (args.preview/DEST).mkdir(parents=True, exist_ok=True)
        for d, r in ready.items():
            (args.preview/DEST/f'{d}.json').write_text(write(r))
        print(json.dumps(dict(previewed=len(ready))))
        return
    approved = {}
    for x in json.loads(DECISIONS.read_text())['decisions']:
        r = ready.get(x['driver'])
        # A text changed after the decision has another digest and waits again.
        if r and x['decision'] == 'approved' and x['content_sha256'] == r['edition']['content_sha256'] and x['reviewer'].strip():
            approved[x['driver']] = dict(r, approval=dict(content_sha256=x['content_sha256'], decision='approved', reviewer=x['reviewer'], on=x['on']))
    for folder, want in ((READY, ready), (ROOT/'apps/web/src'/DEST, approved)):
        files = {f'{d}.json': write(r) for d, r in want.items()}
        have = {p.name: p.read_text() for p in folder.glob('*.json')} if folder.exists() else {}
        if args.check:
            if files != have:
                raise SystemExit('Biography ingestion drift; run scripts/ingest-driver-content.py')
            continue
        folder.mkdir(parents=True, exist_ok=True)
        for name in set(have) - set(files):
            (folder/name).unlink()
        for name, payload in files.items():
            if have.get(name) != payload:
                (folder/name).write_text(payload)
    print(json.dumps(dict(ready=len(ready), waiting_for_checks=len(paths)-len(ready), approved_by_the_editor=len(approved))))


if __name__ == '__main__':
    main()
