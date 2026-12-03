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
    return set(re.findall(r'\d+',re.sub(r'F1|Formula 1|Формул[а-яіїєґ]+-1','',text)))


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
        for i,s in enumerate(d['sections']):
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
                       manuscript_sha256=manuscripts.revision(d),activity_seasons=by_id[cid]['activity_seasons'],
                       sections=sections,research_limitations=d['limitations'])
        articles.append(article)
        editions.append(dict(constructor_id=cid,content_sha256=digest(article),actor='automated',
            decision='automated_verified',verified_on=observation['checked_on'],f1db_release=profiles['source']['release'],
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
