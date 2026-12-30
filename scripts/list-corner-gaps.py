#!/usr/bin/env python3
"""Writes docs/editorial/circuit-corners/GAPS.md: every published corner without a description, and circuits without a reference."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUNDLES, BASE = ROOT/'apps/web/src/components/editorial/circuit-corners', ROOT/'docs/editorial/circuit-corners'
published = json.loads((BUNDLES/'index.json').read_text())
names = {}
with (ROOT/'docs/editorial/circuit-completion/corners.csv').open() as f:
    circuits = sorted({row['circuit_id'] for row in csv.DictReader(f)})
rows, total, empty, unnamed = [], 0, 0, 0
for circuit in published:
    for layout in json.loads((BUNDLES/f'{circuit}.json').read_text())['layouts']:
        missing = []
        for c in layout['corners']:
            size = len(c['numbers']) or 1
            total += size
            if c['parts']:
                continue
            empty += size
            number = 'T'+'/'.join(map(str, c['numbers'])) if c['numbers'] else ''
            label = (c['name'] or c.get('place') or {}).get('uk', '')
            missing.append(' '.join(x for x in (number, label) if x) or c['key'])
        years = str(layout['first']) if layout['first'] == layout['last'] else f"{layout['first']}–{layout['last']}"
        rows.append((circuit, layout['id'], years, sum(len(c['numbers']) or 1 for c in layout['corners']), missing))
out = ['# Повороти без опису', '', 'Створює `scripts/list-corner-gaps.py`; руками не правити. На сайті такий поворот має місце на карті, номер або назву (якщо вони відомі) й примітку, що перевіреного опису ще немає.', '',
       f'Разом: {total-empty} із {total} місць мають опис, {empty} не мають. Місце — це пронумерований поворот, а на конфігураціях без номерів — названа ділянка.', '',
       '## Опубліковані траси', '', '| Конфігурація | Роки | Місць | Без опису | Які саме |', '|---|---|---|---|---|']
for circuit, layout, years, n, missing in rows:
    gone = sum(m.count('/')+1 if m.startswith('T') and m[1:2].isdigit() else 1 for m in missing)
    out.append(f"| `{layout}` | {years} | {n} | {gone} | {', '.join(missing) or '—'} |")
rest = [c for c in circuits if c not in published]
out += ['', f'## Траси без опублікованого довідника ({len(rest)})', '', 'Для них немає датованої схеми FIA з номерами або нумерацію не підтверджено. Чернетки багатьох лишаються в `circuit-corners-v3.json`.', '', ', '.join(f'`{c}`' for c in rest)+'.', '']
(BASE/'GAPS.md').write_text('\n'.join(out))
print(total, empty, len(published), len(rest))
