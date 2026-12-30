#!/usr/bin/env python3
"""Facts for the corner reference: the layouts of a circuit with their years, and which corner stood in which layout.

usage: build-corner-facts.py <f1db-json-splitted.zip>   (the release the site is pinned to)
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT/'docs/editorial/circuit-corners'
z = zipfile.ZipFile(sys.argv[1])
layouts = json.loads(z.read('f1db-circuits-layouts.json'))
races = json.loads(z.read('f1db-races.json'))
names = {c['id']: c['fullName'] for c in json.loads(z.read('f1db-circuits.json'))}
out = {}
for path in sorted((BASE/'layouts').glob('*.json')):
    data = json.loads(path.read_text())
    circuit = data['circuit_id']
    lines = [f'F1DB v2026.17.0: {names[circuit]}']
    for layout in (x for x in layouts if x['circuitId'] == circuit):
        key = layout['id']
        years = sorted(r['year'] for r in races if r['circuitLayoutId'] == key)
        parts = []
        for corner in data['corners']:
            spot = corner['at'].get(key)
            if spot is None:
                continue
            numbers = '/'.join(map(str, spot['numbers']))
            name = spot.get('name', corner['name'])  # a layout may have known the corner by an older name, or by none
            parts.append((f'T{numbers} ' if numbers else '')+(name['en'] if name else 'no name')+f" [{corner['key']}]")
        lines.append(f"R{key.rsplit('-', 1)[1]} layout {key}, {layout['length']} km, {len(years)} championship races {years[0]}-{years[-1]}: {', '.join(parts)}")
    out[f'corners-{circuit}'] = {'name': f'{names[circuit]}: corners', 'drivers': [], 'terms': [], 'lines': lines}
mine = {c.removeprefix('corners-') for c in out}
held = {f"{r['year']}-{r['round']:02d}": r for r in races if r['circuitId'] in mine}
layout_of = {k: r['circuitLayoutId'] for k, r in held.items()}
race_page = {k: r['id'] for k, r in held.items()}
(BASE/'archive/f1db-v2026.17.0-corner-facts.json').write_text(json.dumps({'release': 'v2026.17.0', 'corners': out, 'layout_of': layout_of, 'race_page': race_page}, ensure_ascii=False, indent=1)+'\n')
print(len(out), 'circuits')
