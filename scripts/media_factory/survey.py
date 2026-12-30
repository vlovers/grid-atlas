"""How many free files Commons holds per driver and race. Counts only, nothing is downloaded.

Usage: python3 scripts/media_factory/survey.py <f1db.zip> <wikidata.json>
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

from common import STATS, WORK, api, f1db, fold

archive, wikidata = sys.argv[1:3]


def sizes(titles):
    """{title: [files, subcategories]} for existing categories."""
    chunks = [titles[i:i + 50] for i in range(0, len(titles), 50)]
    def one(chunk):
        data = api(action="query", prop="categoryinfo", titles="|".join("Category:" + t for t in chunk), redirects=1)
        return {p["title"][9:]: [p["categoryinfo"]["files"], p["categoryinfo"]["subcats"]]
                for p in data["query"]["pages"] if p.get("categoryinfo")}
    with ThreadPoolExecutor(3) as pool:
        return {k: v for part in pool.map(one, chunks) for k, v in part.items()}


prix = {g["id"]: g["fullName"] for g in f1db(archive, "grands-prix")}
races = {f"{r['year']} {prix[r['grandPrixId']]}": r["id"] for r in f1db(archive, "races")}
people = {}
for row in json.load(open(wikidata))["results"]["bindings"]:
    if "cat" in row:
        people.setdefault(fold(row["itemLabel"]["value"]), row["cat"]["value"])
drivers = {d["id"]: people.get(fold(d["name"])) or people.get(fold(d["fullName"])) or d["name"] for d in f1db(archive, "drivers")}
race_sizes, driver_sizes = sizes(list(races)), sizes(sorted(set(drivers.values())))
out = {"races": {str(races[t]): {"category": t, "size": s} for t, s in race_sizes.items() if t in races},
       "drivers": {i: {"category": c, "size": driver_sizes[c]} for i, c in drivers.items() if c in driver_sizes}}
(WORK / "survey.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print("races with a category", len(out["races"]), "of", len(races), "| drivers", len(out["drivers"]), "of", len(drivers), STATS)
