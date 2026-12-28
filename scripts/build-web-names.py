"""Build the small generated lookups of the web app from pinned sources. --check compares without writing.

Usage: python3 scripts/build-web-names.py <f1db-json-splitted.zip> [--check]
- content/grand-prix-races.json: which Grand Prix a race was, by its F1DB id; the archive database keeps only the official name
- content/person-names.json: Ukrainian names from the approved search dictionary, first form, by the F1DB common name
- components/circuit-outline-paths.json: the drawn line of every outline file with confirmed origin
"""
import json
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
WEB = ROOT / "apps/web"
bundle = zipfile.ZipFile(sys.argv[1])
read = lambda name: json.loads(bundle.read(f"f1db-{name}.json"))
races = {}
for r in sorted(read("races"), key=lambda r: (r["year"], r["round"])):
    races.setdefault(str(r["year"]), []).append([r["id"], r["grandPrixId"]])
uk = json.loads((ROOT / "apps/api/src/search-names.json").read_text())
names = {d["name"]: uk[d["id"]][0] for d in read("drivers") if d["id"] in uk}
rights = json.loads((WEB / "src/components/circuit-outline-rights.json").read_text())["files"]
paths = {i: re.search(r'\sd="([^"]+)"', (WEB / f"public/circuit-layouts/{i}.svg").read_text())[1] for i in sorted(rights)}
ok = True
for path, value in (("content/grand-prix-races.json", races), ("content/person-names.json", names), ("components/circuit-outline-paths.json", paths)):
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("]],", "]],\n") + "\n"
    if "--check" in sys.argv:
        ok &= (WEB / "src" / path).read_text() == text
    else:
        (WEB / "src" / path).write_text(text)
print("names", len(names), "outlines", len(paths), "races", sum(map(len, races.values())), "" if ok else "OUTDATED")
sys.exit(0 if ok else 1)
