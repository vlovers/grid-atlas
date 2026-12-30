"""Contact sheets of a finished batch, 100 pictures each: number, subject, year, evidence level, main role, cover and separate checks.

Usage: python3 scripts/media_factory/contact_sheet.py <folder with web copies> <out.jpg> <part folder>...
More than 100 pictures become <out>-1.jpg, <out>-2.jpg and so on.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from common import ROOT

web, out, *parts = map(Path, sys.argv[1:])
read = lambda part, name, key: json.loads((part / f"{name}.json").read_text())[key]
assets = [a for part in parts for a in read(part, "candidates", "assets")]
evidence = {e["id"]: e for part in parts for e in read(part, "evidence", "entries")}
names = {(s["type"], s["id"]): s["name"] for part in parts for s in read(part, "identities", "subjects")}
roles = {"portrait": "портрет", "hero": "обкладинка", "editorial": "редакційне", "gallery": "галерея", "thumbnail": "мініатюра"}
checks = {"rights": "ПРАВА?", "identity": "ОСОБА?", "tobacco": "ТЮТЮН"}
items = []
for number, asset in enumerate(assets, 1):
    proof, subject = evidence[asset["id"]], asset["subject"]
    cover = proof.get("cover")
    marks = [str(asset["historical_context"]["year"]), proof["evidence_level"], asset["license"]["identifier"]]
    if cover:
        marks.append("ОБКЛ" + ("★" if cover["top"] else ""))
    if proof["tobacco_branding"] and "checks" not in proof:
        marks.append("ТЮТЮН")
    title = names[(subject["type"], subject["id"])]
    second = [roles[proof["roles"][0]], *(checks[c] for c in proof["checks"])] if "roles" in proof else []
    small = web / "small" / f"{asset['id']}.webp"
    items.append({"file": str(small if small.exists() else web / f"{asset['id']}.webp"), "title": f"{number}. {title}"[:33],
                  "lines": [" · ".join(marks)[:44], *([" · ".join(second)[:44]] if second else [])]})
pages = [items[i:i + 100] for i in range(0, len(items), 100)]
for number, page in enumerate(pages, 1):
    target = out if len(pages) == 1 else out.with_name(f"{out.stem}-{number}{out.suffix}")
    with tempfile.NamedTemporaryFile("w", suffix=".json") as jobs:
        json.dump(page, jobs), jobs.flush()
        subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "sheet", jobs.name, str(target), "10", "240"], check=True)
    print(len(page), "pictures", target)
