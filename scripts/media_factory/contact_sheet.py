"""One contact sheet of a finished batch: number, subject, year, evidence level, cover and tobacco marks.

Usage: python3 scripts/media_factory/contact_sheet.py <batch folder> <folder with web copies> <out.jpg>
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from common import ROOT

batch, web, out = map(Path, sys.argv[1:4])
assets = json.loads((batch / "candidates.json").read_text())["assets"]
evidence = {e["id"]: e for e in json.loads((batch / "evidence.json").read_text())["entries"]}
names = {(s["type"], s["id"]): s["name"] for s in json.loads((batch / "identities.json").read_text())["subjects"]}
items = []
for number, asset in enumerate(assets, 1):
    proof, subject = evidence[asset["id"]], asset["subject"]
    cover = proof.get("cover")
    marks = [str(asset["historical_context"]["year"]), proof["evidence_level"], asset["license"]["identifier"]]
    if cover:
        marks.append("ОБКЛ" + ("★" if cover["top"] else ""))
    if proof["tobacco_branding"]:
        marks.append("ТЮТЮН")
    title = asset["id"][5:] if subject["type"] == "race" else names[(subject["type"], subject["id"])]
    items.append({"file": str(web / f"{asset['id']}.webp"), "title": f"{number}. {title}"[:33], "lines": [" · ".join(marks)[:44]]})
with tempfile.NamedTemporaryFile("w", suffix=".json") as jobs:
    json.dump(items, jobs), jobs.flush()
    subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "sheet", jobs.name, str(out), "10", "240"], check=True)
print(len(items), "pictures", out)
