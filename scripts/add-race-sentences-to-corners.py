#!/usr/bin/env python3
"""Adds sentences of published race stories to the corner reference, word for word and together with their verdicts.

usage: add-race-sentences-to-corners.py <picks.json>   ([{circuit, key, race, en}]); running it twice changes nothing
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CORNERS, VERDICTS = ROOT/'docs/editorial/circuit-corners', ROOT/'docs/editorial/fact-store/verdicts'
layout_of = json.loads((CORNERS/'archive/f1db-v2026.17.0-corner-facts.json').read_text())['layout_of']
read = lambda path, empty: json.loads(path.read_text()) if path.exists() else empty
write = lambda path, data: path.write_text(json.dumps(data, ensure_ascii=False, indent=1)+'\n')
added = 0
for pick in json.loads(Path(sys.argv[1]).read_text()):
    name = f"corners-{pick['circuit']}"
    order = [c['key'] for c in json.loads((CORNERS/f"layouts/{pick['circuit']}.json").read_text())['corners']]
    story = json.loads((ROOT/f"docs/editorial/races/dossiers/{pick['race']}.json").read_text())
    sentence = next(x for s in story['sections'] for x in s['sentences'] if x['en'] == pick['en'])
    key = hashlib.sha256(f"{sentence['en']}\n{sentence['uk']}".encode()).hexdigest()[:16]
    verdict = json.loads((VERDICTS/f"race/{pick['race']}.json").read_text())['verdicts'][key]
    if verdict['verdict'] != 'supported' or pick['key'] not in order:
        raise SystemExit(f"{pick['race']} {pick['key']}: not a checked sentence of this circuit")
    dossier = read(CORNERS/f'dossiers/{name}.json', dict(corner_id=name, written_on=verdict['checked_on'], writer='AI writer; every sentence is checked by a separate AI checker, not by a person', sections=[],
                   research_limitations='A corner without a sourced name stays unnamed, and turn numbers appear only for the layout of a dated numbered map.', open_questions=[]))
    known = read(VERDICTS/f'corner/{name}.json', dict(corner_id=name, note='AI checker, separate from the writer. Not a human review.', verdicts={}))
    section = next((s for s in dossier['sections'] if s['title']['en'] == pick['key']), None)
    if not section:
        section = dict(title=dict(en=pick['key'], uk=pick['key']), sentences=[], sources=[])
        dossier['sections'].append(section)
        dossier['sections'].sort(key=lambda s: order.index(s['title']['en']))
    if any(x['en'] == sentence['en'] for x in section['sentences']):
        continue
    section['sentences'].append(dict(en=sentence['en'], uk=sentence['uk'], rounds=[int(layout_of[pick['race']].rsplit('-', 1)[1])], race=pick['race']))
    known['verdicts'][key] = dict(verdict, taken_from=f"race:{pick['race']}")
    write(CORNERS/f'dossiers/{name}.json', dossier)
    write(VERDICTS/f'corner/{name}.json', known)
    added += 1
print(added, 'added')
