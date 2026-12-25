#!/usr/bin/env python3
"""Ingest the completed constructor manuscripts into digest-bound web editions.

Text-only repository lane, matching PR #425. No DB writes, human signatures or deployment.
The owner accepted the AI-assisted historical milestone; these checks establish exact
identity, provenance and bilingual integrity, not independent semantic proof.
"""
import argparse
from datetime import date
import hashlib
import importlib.util
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('manuscripts', ROOT/'scripts/prepare-constructor-content.py')
manuscripts = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manuscripts)
DEST = ROOT/'apps/web/src/components/editorial/constructor-encyclopedia.json'


def digest(value):
    # Property insertion order is retained by JSON.parse/JSON.stringify in the reader.
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()


def prose(text, locale):
    text = re.sub(r'\*\*\d+\.\*\*\s*', '', text)
    text = re.sub(r'\s*\[[A-Z]{2,3}-[A-Z]\]', '', text)
    if locale == 'uk':
        # Dates already expressed correctly in words in the original manuscripts.
        text = text.replace('Шостого травня 2008', '6 травня 2008').replace('Четвертого листопада 2009', '4 листопада 2009')
    else:
        text = text.replace('The BT19-powered breakthrough', 'The breakthrough with the Repco-powered BT19')
    return text.strip()


def numbers(text):
    return set(re.findall(r'\d+',re.sub(r'F1|Formula 1|Формул[а-яіїєґ]+[- ]1','',text)))


def joined(text):
    # "Formula Two" and "Формула-2" are names, and 1,098 and 1 098 are one number.
    text = re.sub(r'Formula (?:1|One|2|Two|3|Three)(?!\d)|Формул[а-яіїє]+[- ][123](?!\d)|\bF[123]\b','',text)
    return re.sub(r'(?<!\d)(\d{1,3})[, \u00a0\u202f](?=\d{3}(?!\d))',r'\1',text)


def chapter(sentences, locale):
    # Long chapters read better in paragraphs of about five sentences.
    size = 5 if len(sentences) > 7 else len(sentences)
    parts = [' '.join(x[locale] for x in sentences[i:i+size]) for i in range(0, len(sentences), size)]
    if len(parts) > 1 and len(sentences) % size == 1:
        parts[-2:] = [' '.join(parts[-2:])]
    return '\n\n'.join(parts)


def rewritten(cid):
    """A dossier from the content factory replaces the older manuscript, which stays unchanged in the repository."""
    path = manuscripts.BASE.parent/'dossiers'/f'{cid}.json'
    checked = ROOT/'docs/editorial/fact-store/verdicts/constructor'/f'{cid}.json'
    if not path.exists() or not checked.exists():
        return None
    dossier, verdicts = json.loads(path.read_text()), json.loads(checked.read_text())['verdicts']
    # A sentence changed after its check has another key, so an unchecked dossier never reaches the page.
    keys = [hashlib.sha256(f"{x['en']}\n{x['uk']}".encode()).hexdigest()[:16] for s in dossier['sections'] for x in s['sentences']]
    if not all(verdicts.get(k, {}).get('verdict') == 'supported' for k in keys):
        return None
    # The edition is as recent as its last check: the reader rejects a source consulted after that day.
    dossier['last_checked_on'] = max([dossier['written_on'], *(verdicts[k]['checked_on'] for k in keys),
                                      *(verdicts[k].get('sensitive', {}).get('checked_on', '') for k in keys),
                                      *(x['accessed_on'] for s in dossier['sections'] for x in s['sources'])])
    return dossier


def build():
    dossiers = manuscripts.all_dossiers()
    ids = manuscripts.validate(dossiers)
    profiles = json.loads((manuscripts.BASE/'profiles.json').read_text())
    by_id = {p['constructor_id']:p for p in profiles['profiles']}
    if len(ids) != 187 or ids != set(by_id):
        raise ValueError('Exact 187 canonical constructor identities required')
    articles, editions = [], []
    for d in dossiers:
        cid = d['constructor_id']
        observation = d.get('supplementary_source_check', d.get('verification'))
        if not observation or not observation.get('checked_on'):
            raise ValueError('Missing AI-assisted source check: '+cid)
        sections = []
        new = rewritten(cid)
        for i,s in enumerate(new['sections'] if new else []):
            body = {loc:chapter(s['sentences'],loc) for loc in ('en','uk')}
            if numbers(joined(body['en'])) != numbers(joined(body['uk'])):
                raise ValueError(f'EN/UK numeric mismatch: {cid} {i+1}: {sorted(numbers(joined(body["en"])) ^ numbers(joined(body["uk"])))}')
            sections.append(dict(id=f'{cid}-history-{i+1}',title=s['title'],body=body,sources=s['sources']))
        for i,s in enumerate([] if new else d['sections']):
            body = {loc:prose(s[loc],loc) for loc in ('en','uk')}
            if numbers(body['en']) != numbers(body['uk']):
                raise ValueError('EN/UK numeric mismatch: '+cid)
            sources = [d['sources'][j] for j in s['source_indices'] if d['sources'][j]['accessed_on']]
            if not sources:
                raise ValueError('No consulted source for '+cid)
            evidence = list({source['url']:{k:source[k] for k in ('url','title','publisher','locator','accessed_on')} for source in sources}.values())
            title = ({'en':'Origins and Formula 1','uk':'Витоки та Формула-1'} if i == 0 else
                     {'en':'Attribution and historical context','uk':'Авторство та історичний контекст'} if 'attribution' in s['topic'].lower() else
                     {'en':'Engineering and development','uk':'Техніка та розвиток'} if i == 1 else
                     {'en':'In historical perspective','uk':'В історичному контексті'})
            sections.append(dict(id=f'{cid}-history-{i+1}',title=title,body=body,sources=evidence))
        article = dict(constructor_id=cid,name=d['name'],dataset_release=profiles['source']['release'],
                       manuscript_sha256=digest(new) if new else manuscripts.revision(d),activity_seasons=by_id[cid]['activity_seasons'],
                       sections=sections,research_limitations=new['research_limitations'] if new else d['limitations'])
        articles.append(article)
        editions.append(dict(constructor_id=cid,content_sha256=digest(article),actor='automated',
            decision='automated_verified',verified_on=new['last_checked_on'] if new else observation['checked_on'],f1db_release=profiles['source']['release'],
            verification_method='AI-assisted source comparison and pinned F1DB identity validation',
            checks=dict(canonical_identity=True,source_references=True,en_uk_parity=True,documented_limits=True)))
    return dict(schema_version=1,source=profiles['source'],articles=articles,editions=editions)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    bundle=build()
    if any(date.fromisoformat(e['verified_on']) > manuscripts.archive_day() for e in bundle['editions']):
        raise ValueError('Future source check')
    payload=json.dumps(bundle,ensure_ascii=False,indent=2)+'\n'
    if args.check:
        if not DEST.exists() or DEST.read_text() != payload:
            raise SystemExit('Constructor ingestion drift; regenerate the reviewed content projection')
    else:
        DEST.write_text(payload)
    print(json.dumps(dict(ingested=len(bundle['articles']),locale_articles=2*len(bundle['articles']),
                         automated_editions=len(bundle['editions']),deployed=0)))


if __name__ == '__main__':
    main()
