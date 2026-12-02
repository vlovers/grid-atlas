#!/usr/bin/env python3
"""Prepare constructor manuscripts and evidence requests for the shared editorial pipeline."""
import argparse
from datetime import date, datetime
import hashlib
import json
import re
from urllib.parse import urlparse
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs/editorial/constructors/encyclopedia-187'


def archive_day(instant=None):
    """Date-only research observations use the archive's calendar, not host TZ."""
    return (instant or datetime.now(ZoneInfo('Europe/Kyiv'))).astimezone(ZoneInfo('Europe/Kyiv')).date()


def revision(dossier):
    return hashlib.sha256(json.dumps(dossier, ensure_ascii=False, sort_keys=True,
                                    separators=(',', ':')).encode()).hexdigest()


def preserved_dossiers():
    """Read exact existing prose; never rewrite or silently repair its source queues."""
    checkpoint = json.loads((BASE / 'checkpoint.json').read_text())
    profiles = json.loads((BASE / 'profiles.json').read_text())['profiles']
    dossiers = []
    for profile in profiles:
        if profile['constructor_id'] not in checkpoint['preserved']:
            continue
        sources, sections, origins = [], [], []
        for ref in profile['existing_manuscripts']:
            if 'heading' not in ref:
                continue  # Dated 2025 observations are not the preserved historical dossiers.
            text = (ROOT / ref['path']).read_text()
            headings = list(re.finditer(r'^#{2,3} (.+)$', text, re.M))
            match = next(h for h in headings if h[1] == ref['heading'])
            level = len(match[0].split(' ')[0])
            end = next((h.start() for h in headings if h.start() > match.start() and len(h[0].split(' ')[0]) <= level),len(text))
            raw = text[match.start():end].rstrip()
            if hashlib.sha256(raw.encode()).hexdigest() != ref['section_sha256']:
                raise ValueError('Preserved manuscript changed; refresh provenance before review')
            english = re.search(r'^### (?:English|EN)(?:[^\n]*)\n',raw,re.M)
            ukrainian = re.search(r'^### (?:Українська|UK)(?:[^\n]*)\n',raw,re.M)
            if english and ukrainian:
                en = raw[english.end():ukrainian.start()].strip()
                tail = raw[ukrainian.end():]
                stop = re.search(r'^\*\*(?:Source inspection|Research locators|Review sources|Review locator|Deep Dive)',tail,re.M)
                if not stop:
                    raise ValueError('Missing preserved source queue: '+ref['heading'])
                uk, pointers = tail[:stop.start()].strip(), tail[stop.start():].strip()
            else:
                parts = re.split(r'\*\*(?:EN — research draft\.|UK — редакційний чернетковий текст\.)\*\*',raw)
                if len(parts) != 3:
                    raise ValueError('Unknown preserved locale format')
                en = parts[1].strip()
                uk, pointers = parts[2].split('\n- Research locator:',1)
                uk, pointers = uk.strip(), pointers.strip()
            urls = list(dict.fromkeys(re.findall(r'https://[^\s;<>]+',pointers)))
            if not urls:
                raise ValueError('Missing preserved source pointers')
            indices = []
            for url in urls:
                indices.append(len(sources))
                sources.append(dict(url=url.rstrip('.,'),publisher=urlparse(url).netloc,
                    title=ref['heading']+' — original source pointer',
                    locator=pointers,accessed_on=None,
                    verification='Preserved pointer only; source access and claim checks pending'))
            sections.append(dict(topic=ref['heading'],en=en,uk=uk,source_indices=indices))
            origins.append(ref)
        dossiers.append(dict(constructor_id=profile['constructor_id'],name=profile['identity']['name'],
            sources=sources,sections=sections,origins=origins,
            limitations='Existing prose preserved verbatim. Original source pointers are not renewed verification. Resolve source URLs, record actual access dates and check each assertion before shared-pipeline verification.',
            verification=dict(method='legacy manuscript pointers',pipeline_decision=None),publication='unpublished'))
    return dossiers


def all_dossiers():
    authored=json.loads((BASE / 'historical.json').read_text())
    preserved=preserved_dossiers()
    for dossier in preserved:
        check=authored.get('preserved_source_checks', {}).get(dossier['constructor_id'])
        if check:
            dossier['supplementary_source_check']=check
            indices=list(range(len(dossier['sources']),len(dossier['sources'])+len(check['sources'])))
            dossier['sources'].extend(check['sources'])
            for section in dossier['sections']:
                section['source_indices'].extend(indices)
    return sorted(authored['dossiers'] + preserved,key=lambda d:d['constructor_id'])


def validate(dossiers):
    profiles = json.loads((BASE / 'profiles.json').read_text())['profiles']
    canonical = {p['constructor_id']:p['identity']['name'] for p in profiles}
    seen = set()
    for d in dossiers:
        cid = d['constructor_id']
        if cid not in canonical or cid in seen:
            raise ValueError('Unknown or duplicate constructor')
        seen.add(cid)
        if d.get('name') != canonical[cid]:
            raise ValueError('Canonical constructor name mismatch')
        if d['publication'] != 'unpublished' or not d['sources'] or not d['sections']:
            raise ValueError('Invalid research state')
        for source in d['sources']:
            url = urlparse(source['url'])
            if url.scheme != 'https' or not url.netloc or url.username or url.password:
                raise ValueError('Invalid source URL')
            if not all(source.get(k, '').strip() for k in ('publisher','title','locator')):
                raise ValueError('Incomplete provenance')
            if source['accessed_on'] is not None and date.fromisoformat(source['accessed_on']) > archive_day():
                raise ValueError('Future source access')
        for s in d['sections']:
            if not s['en'].strip() or not s['uk'].strip() or not s['source_indices']:
                raise ValueError('Missing locale or evidence')
            for index in s['source_indices']:
                if type(index) is not int or not 0 <= index < len(d['sources']):
                    raise ValueError('Unknown source reference')
    return seen


def pipeline_input(dossiers):
    """Content-only projection of PR #425's ContentItem contract; no invented receipts."""
    items, requests = [], []
    for d in dossiers:
        cid=d['constructor_id']
        entity=dict(type='constructor',id=cid)
        blocks, claims = [], []
        for i,section in enumerate(d['sections']):
            key=f'constructor:{cid}:history:{i+1}'
            statement={locale:section[locale] for locale in ('en','uk')}
            claims.append(dict(claim_id=key,entity=entity,claim_type='historical_event',importance='critical',
                statement=statement,presentation=section.get('presentation','asserted'),evidence=[],
                verification=dict(status='unverified',method='none',verifier=None,verified_at=None,claim_sha256=None,
                    notes='Source pointers are in evidence_requests. Shared pipeline must capture passages and verify each assertion; no PASS is asserted.')))
            blocks.append(dict(block_id=key,kind='constructor_history',body=statement,claim_ids=[key],links=[]))
            requests.append(dict(claim_id=key,constructor_id=cid,
                sources=[d['sources'][j] for j in section['source_indices']],limitations=d['limitations'],
                manuscript_revision_sha256=revision(d),scope='paired paragraph; split compound assertions during shared verification'))
        origin=d.get('origins')
        writer=dict(id='legacy:'+origin[0]['path'] if origin else 'codex-constructor-author',role='writer',
                    run_id='legacy-manuscript-import' if origin else 'constructor-encyclopedia-187-from-10b894e1')
        items.append(dict(item_id='constructor:'+cid,entity=entity,dataset_release='v2026.17.0',
            blocks=blocks,claims=claims,sources=[],media=[],
            authorship=dict(writer=writer,fact_checker=None,localizer=None),editorial_review=None))
    return dict(schema_version=1,pipeline_pr=425,
        contract='packages/editorial-policy/src/model.ts@d4331abee85a29b1380f6bd2688edf11af3f85cc',
        status='awaiting_shared_verification_and_release',dataset_provenance=json.loads((BASE/'profiles.json').read_text())['source'],profiles_path=str((BASE/'profiles.json').relative_to(ROOT)),items=items,evidence_requests=requests,
        policy_note='Owner permits AI-assisted verification; human approvals are not required. Null pipeline records are deliberately not fabricated.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--constructor')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--extract', action='store_true', help='Write one unapproved review dossier without exporting a public article')
    parser.add_argument('--books', action='store_true', help='Render both manuscript books without changing prose')
    parser.add_argument('--pipeline-input', type=Path, help='Prepare ContentItem inputs and evidence requests for PR #425; never publishes')
    args = parser.parse_args()
    dossiers = all_dossiers()
    validate(dossiers)
    if args.pipeline_input:
        args.pipeline_input.write_text(json.dumps(pipeline_input(dossiers),ensure_ascii=False,indent=2)+'\n')
    if args.constructor:
        original = next(d for d in dossiers if d['constructor_id'] == args.constructor)
        if not args.extract or not args.output:
            parser.error('--constructor requires --extract and --output')
        with args.output.open('x') as handle:
            json.dump(original,handle,ensure_ascii=False,indent=2); handle.write('\n')
    else:
        if args.books:
            for locale in ('en','uk'):
                lines=['# Constructor historical manuscripts — '+locale.upper(), '', 'Constructor manuscripts for the shared automatic publication pipeline (PR #425). AI-assisted source checks and deterministic pinned F1DB validation are permitted by owner policy. Source limitations remain factual constraints; this manuscript is not a publication receipt.', '']
                for d in dossiers:
                    lines.extend(['## '+d['name']+' · '+d['constructor_id'],'', 'Revision: `'+revision(d)+'`',''])
                    for section in d['sections']:
                        lines.extend([section[locale],'','Sources: '+', '.join(str(j+1) for j in section['source_indices']),''])
                    lines.extend(['### Source references',''])
                    for i,source in enumerate(d['sources']):
                        lines.extend([str(i+1)+'. ['+source['title']+']('+source['url']+') — '+source['publisher'], '   Locator: '+source['locator'], '   Source access: '+(source['accessed_on'] or 'not recorded; source retrieval required'),''])
                    lines.extend(['Review limitations (EN): '+d['limitations'],''])
                (BASE/('historical.'+locale+'.md')).write_text('\n'.join(lines).rstrip()+'\n')
        checkpoint=json.loads((BASE / 'checkpoint.json').read_text())
        queue=dict(publication='awaiting_shared_pipeline',actual_published_count=0,owner_policy='AI-assisted verification accepted; human approval not required',shared_pipeline_pr=425,
            preserved_manuscripts=[dict(constructor_id=p['constructor_id'], existing_manuscripts=p['existing_manuscripts'],historical=None,ukrainian=None) for p in json.loads((BASE/'profiles.json').read_text())['profiles'] if p['constructor_id'] in checkpoint['preserved']],
            reviews=[dict(constructor_id=d['constructor_id'],name=d['name'],origin='preserved' if d.get('origins') else 'new',revision_sha256=revision(d),
                sources=d['sources'],limitations=d['limitations'],source_preflight_complete=all(s['accessed_on'] for s in d['sources']),verification='source_checked_by_writer' if not d.get('origins') else ('historical_anchors_rechecked' if d.get('supplementary_source_check') else 'source_recheck_needed'),supplementary_source_check=d.get('supplementary_source_check'),
                paragraphs_en=len(d['sections']),paragraphs_uk=len(d['sections'])) for d in dossiers],
            remaining=checkpoint['remaining'])
        payload=json.dumps(queue,ensure_ascii=False,indent=2)+'\n'
        if args.output:args.output.write_text(payload)
        else:print(payload,end='')


if __name__ == '__main__':
    main()
