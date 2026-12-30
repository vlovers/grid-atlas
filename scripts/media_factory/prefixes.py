"""Files whose names begin with a date of the first seasons or with the name of a person without a picture.

Usage: python3 scripts/media_factory/prefixes.py <f1db.zip> <coverage.json> <names.json> <out plan.json>
Full-text search is often refused to an anonymous client; the alphabetical list of files is always served. Many old pictures are named
"1956-08-12 Kristianstad Ferrari ...": the day gives the race and the surname gives the driver. The pages of the files are judged later like all others.
"""
import json
import re
import sys

from common import STATS, api, f1db, fold


def names(prefix, pages):
    found, extra = [], {}
    for _ in range(pages):
        data = api(action="query", list="allimages", aisort="name", aiprefix=prefix, ailimit=500, aiprop="", **extra)
        found += [i["title"] for i in data["query"]["allimages"]]
        extra = data.get("continue")
        if not extra:
            break
    return [t for t in found if re.search(r"\.(jpe?g|png|tiff?)$", t, re.I)]


def main():
    archive, coverage, other, out = sys.argv[1:]
    gaps, spell = json.load(open(coverage))["gaps"], json.load(open(other))["drivers"]
    drivers, races = {d["id"]: d for d in f1db(archive, "drivers")}, {r["date"]: r for r in f1db(archive, "races") if r["year"] < 1970}
    empty, faceless = [d["id"] for d in gaps["drivers_without_picture"]], [d["id"] for d in gaps["drivers_without_portrait"]]
    prix = {g["id"]: g["fullName"] for g in f1db(archive, "grands-prix")}
    bare = {(int(y), n) for y, v in gaps["races_without_picture"].items() for n in v}
    # a surname is enough only when no other driver of the database has it
    surnames = {}
    for d in drivers.values():
        surnames.setdefault(fold(d["lastName"]), []).append(d["id"])
    alone = {s: ids[0] for s, ids in surnames.items() if len(ids) == 1 and len(s) > 4 and ids[0] in {*empty, *faceless}}
    files = {}
    for year in range(1946, 1970):
        for title in names(f"{year}-", 4):
            day, words = title[5:15], fold(title[15:])
            race = races.get(day)
            who = next((i for s, i in alone.items() if re.search(rf"\b{s}\b", words)), None)
            if race and (race["year"], prix[race["grandPrixId"]]) in bare:
                files[title] = {"type": "race", "id": race["id"]}
            elif who:
                files[title] = {"type": "driver", "id": who}
    print(len(files), "dated files", STATS, flush=True)
    for i in empty:
        if not drivers[i]["totalRaceStarts"]:
            continue
        for name in dict.fromkeys([drivers[i]["name"], *spell.get(i, [])[:1]]):
            for title in names(name.replace(" ", "_"), 1)[:12]:
                files.setdefault(title, {"type": "driver", "id": i})
    titles = list(files)
    json.dump([{"group": "article", "files": {t: files[t] for t in titles[i:i + 45]}, "rare": True} for i in range(0, len(titles), 45)], open(out, "w"), ensure_ascii=False, indent=0)
    print(len(files), "files", STATS)


if __name__ == "__main__":
    main()
