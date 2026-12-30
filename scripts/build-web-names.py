"""Build the small generated lookups of the web app from pinned sources. --check compares without writing.

Usage: python3 scripts/build-web-names.py <f1db-json-splitted.zip> [--check]
- content/grand-prix-races.json: which Grand Prix a race was, by its F1DB id; the archive database keeps only the official name
- content/person-names.json: Ukrainian names from the approved search dictionary, first form, by the F1DB common name
- content/common-names.json: the known name behind a full name of the archive, for answers that carry only the full one; a full name shared by two identities is left out
- components/circuit-outline-paths.json: the drawn line of every outline file with confirmed origin
- content/driver-moments.json: for a driver, by the full name of the archive, the race-story sections that tell most about them;
  one a season at most, nine in all, in the order of time. Counting mentions selects; it does not judge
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
common = {}
for kind, field in (("drivers", "driver"), ("constructors", "constructor")):
    full = {}
    for row in read(kind):
        full.setdefault(row["fullName"], []).append(row["name"])
    common[field] = {name: found[0] for name, found in sorted(full.items()) if len(found) == 1 and found[0] != name}
rights = json.loads((WEB / "src/components/circuit-outline-rights.json").read_text())["files"]
paths = {i: re.search(r'\sd="([^"]+)"', (WEB / f"public/circuit-layouts/{i}.svg").read_text())[1] for i in sorted(rights)}
moments = {}
for path in sorted((WEB / "src/components/editorial/race-stories").glob("*.json")):
    for story in json.loads(path.read_text())["stories"]:
        # a story links the first mention only, so the linked names are counted in every section of it
        linked = {l["page"]: l["text"].split()[-1] for part in story["sections"] for l in part["links"]["en"] if l["kind"] == "driver"}
        for page, surname in linked.items():
            word = re.compile(rf"\b{re.escape(surname)}\b")
            for index, part in enumerate(story["sections"]):
                score = len(word.findall(part["title"]["en"])) * 3 + len(word.findall(part["body"]["en"]))
                best = moments.setdefault(page, {})
                if score >= 2 and score > best.get(path.stem, (0,))[0]:
                    best[path.stem] = (score, story["race"], index)
chosen = {}
for page, seasons in sorted(moments.items()):
    top = sorted(seasons.values(), key=lambda m: (-m[0], m[1]))[:9]
    if top:
        chosen[page] = [[race, index] for _, race, index in sorted(top, key=lambda m: m[1])]
ok = True
for path, value in (("content/grand-prix-races.json", races), ("content/person-names.json", names), ("content/common-names.json", common), ("components/circuit-outline-paths.json", paths), ("content/driver-moments.json", chosen)):
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("]],", "]],\n") + "\n"
    if "--check" in sys.argv:
        ok &= (WEB / "src" / path).read_text() == text
    else:
        (WEB / "src" / path).write_text(text)
print("names", len(names), "outlines", len(paths), "races", sum(map(len, races.values())), "drivers with moments", len(chosen), "" if ok else "OUTDATED")
sys.exit(0 if ok else 1)
