"""The order of work for the whole encyclopedia: first the subjects without a picture, then depth.

Usage: python3 scripts/media_factory/scale_plan.py <f1db.zip> <inventory.json> <survey.json> <out.json> <finished batch folder>...
Rows without a picture yet come first inside every group; the groups are interleaved, so that each checkpoint covers all of them.
"""
import json
import sys
from pathlib import Path
from urllib.parse import unquote

from common import f1db


def main():
    archive, inventory, survey, out, *batches = sys.argv[1:]
    inv, races = json.load(open(inventory)), json.load(open(survey))["races"]
    have = {k: set() for k in ("drivers", "constructors", "circuits", "races")}
    models = set()
    for folder in batches:
        for entry in json.loads((Path(folder) / "evidence.json").read_text())["entries"]:
            for kind in have:
                have[kind] |= set(map(str, entry["links"].get(kind, [])))
            models.add(entry["id"])
    exists, drivers = inv["categories"], {d["id"]: d for d in f1db(archive, "drivers")}
    row = lambda kind, i, cats, keep, series=2, **more: {"group": kind, "subject": {"type": kind, "id": str(i)}, "categories": cats, "flat": True, "keep": keep, "series": series, **more}

    portraits, wanted = [], {d: f for d, f in inv["images"].items() if d not in have["drivers"]}
    names = list(wanted.items())
    for i in range(0, len(names), 50):
        portraits.append({"group": "driver", "files": {"File:" + unquote(f).replace("_", " "): d for d, f in names[i:i + 50]}})

    weight = lambda d: -(drivers[d]["totalRaceStarts"] + 200 * drivers[d]["totalChampionshipWins"])
    listed = [(d, c) for d, c in inv["drivers"].items() if d in drivers and exists.get(c, [0])[0]]
    people = [row("driver", d, [c], 3) for d, c in sorted(listed, key=lambda x: weight(x[0])) if d not in have["drivers"]]
    people_more = [row("driver", d, [c], 4) for d, c in sorted(listed, key=lambda x: weight(x[0])) if d in have["drivers"]]

    by_team = {}
    for name, team in inv["chassis"].items():
        if exists.get(name, [0])[0]:
            by_team.setdefault(team, []).append(name)
    for name, team in inv["teams"].items():
        if exists.get(name, [0])[0] and (team not in by_team or team not in have["constructors"]):
            by_team.setdefault(team, []).append(name)
    first = [row("constructor", t, [n], 3) for t, ns in by_team.items() if t not in have["constructors"] for n in sorted(ns, key=lambda n: -exists[n][0])[:4]]
    size = {t: len(ns) for t, ns in by_team.items()}
    depth = sorted(((k, t, n) for t, ns in by_team.items() if t in have["constructors"] for k, n in enumerate(sorted(ns, key=lambda n: -exists[n][0]))), key=lambda x: (x[0], -size[x[1]]))
    cars = first + [row("constructor", t, [n], 2, 1) for _, t, n in depth]

    tracks = [(c, n) for c, ns in inv["circuits"].items() for n in dict.fromkeys(ns) if exists.get(n, [0])[0]]
    places = [row("circuit", c, [n], 6, 3) for c, n in sorted(tracks, key=lambda x: x[0] in have["circuits"])]

    seasons = {}
    for i, r in races.items():
        year = int(r["category"][:4])
        if i not in have["races"] and r["size"][0] and "Indianapolis" not in r["category"]:
            seasons.setdefault(year, []).append((i, r["category"], r["size"][0]))
    events = [(k, y, *x) for y, xs in seasons.items() for k, x in enumerate(sorted(xs, key=lambda x: -x[2]))]
    events = [row("race", i, [c], 4, 3) for k, y, i, c, _ in sorted(events, key=lambda x: (x[1] >= 2000 and x[0] > 2, x[0] // 3, x[1]))]

    sizes = [len(q) for q in (people, people_more, cars, places, events)]
    plan, queues, share = list(portraits), [people, cars, places, events, people_more], [6, 4, 1, 5, 1]
    while any(queues):
        for queue, n in zip(queues, share):
            plan += queue[:n]
            del queue[:n]
    json.dump(plan, open(out, "w"), ensure_ascii=False, indent=0)
    print(len(plan), "rows; portraits by name", len(names), "| drivers, more drivers, cars, circuits, races:", sizes)


if __name__ == "__main__":
    main()
