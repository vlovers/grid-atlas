#!/usr/bin/env python3
"""Compares every vendored circuit outline with the original of its author, by shape.

usage: verify-circuit-outline-origin.py <clone of julesr0y/f1-circuits-svg> [--write]
needs: rsvg-convert. The author re-exported the drawings (other numbers, same picture), so bytes cannot match: both files are
rendered at 250x250 and their silhouettes compared. `shape_overlap` is intersection over union, 1 = the same picture.
Neighbouring layouts of one circuit look almost alike, so the shape proves the author's drawing of the circuit; which layout a file
is, its git hash in the pinned F1DB tree proves (tests/test_circuit_svg_assets.py). `--write` records both for every file.
"""
import json
import struct
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((ROOT/'apps/web/src/components/circuit-layout-manifest.json').read_text())
RECORD = ROOT/'apps/web/src/components/circuit-outline-rights.json'
RENAMED = json.loads(RECORD.read_text())['renamed']
THRESHOLD = .95
SIZE = 250


def mask(path):
    png = subprocess.run(['rsvg-convert', '-w', str(SIZE), '-h', str(SIZE), str(path)], capture_output=True, check=True).stdout
    at, data = 8, b''
    while at < len(png):
        size, kind = struct.unpack('>I4s', png[at:at+8])
        if kind == b'IHDR':
            width, height, depth, colour = struct.unpack('>IIBB', png[at+8:at+18])
        if kind == b'IDAT':
            data += png[at+8:at+8+size]
        at += size+12
    if (width, height, depth, colour) != (SIZE, SIZE, 8, 6):
        raise ValueError(f'{path}: unexpected raster')
    raw, line, out, before = zlib.decompress(data), SIZE*4, set(), bytearray(SIZE*4)
    for y in range(SIZE):
        kind, row = raw[y*(line+1)], bytearray(raw[y*(line+1)+1:(y+1)*(line+1)])
        for i in range(line):
            left, up, corner = row[i-4] if i > 3 else 0, before[i], before[i-4] if i > 3 else 0
            if kind == 1:
                row[i] = (row[i]+left) & 255
            elif kind == 2:
                row[i] = (row[i]+up) & 255
            elif kind == 3:
                row[i] = (row[i]+(left+up)//2) & 255
            elif kind == 4:
                p = left+up-corner
                near = min((abs(p-left), 0, left), (abs(p-up), 1, up), (abs(p-corner), 2, corner))[2]
                row[i] = (row[i]+near) & 255
        out.update(y*SIZE+x for x in range(SIZE) if row[x*4+3] > 127)
        before = row
    return out


def compare(asset):  # a missing original gives None and the file stays unconfirmed
    name = asset['layout_id']
    original = Path(sys.argv[1])/f'circuits/minimal/white-outline/{RENAMED.get(name, name)}.svg'
    if not original.exists():
        return name, None
    ours, theirs = mask(ROOT/f"apps/web/public{asset['path']}"), mask(original)
    return name, round(len(ours & theirs)/len(ours | theirs), 3)


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as pool:
        found = dict(pool.map(compare, MANIFEST))
    low = {k: v for k, v in found.items() if v is None or v < THRESHOLD}
    print(json.dumps(dict(compared=len(found), same_picture=len(found)-len(low), other=low)))
    if '--write' in sys.argv:
        record = json.loads(RECORD.read_text())
        record['files'] = {a['layout_id']: dict(git_blob_sha=a['source_git_blob_sha'], shape_overlap=found[a['layout_id']]) for a in MANIFEST if a['layout_id'] not in low}
        RECORD.write_text(json.dumps(record, ensure_ascii=False, indent=1)+'\n')
