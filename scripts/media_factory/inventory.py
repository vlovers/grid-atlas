"""Which subjects of the whole encyclopedia have something on Commons: 50 names in one request, no walking.

Usage: python3 scripts/media_factory/inventory.py <f1db.zip> <wikidata circuits.json> <out.json>
The answer is {"categories": {name: [files, subcategories]}, "images": {driver: file name on Wikidata}, "circuits": {id: [names]}, ...}.
"""
import json
import sys

from common import STATS, WORK, api, f1db, fold


def sizes(names):
    """Existing categories only."""
    found, names = {}, list(dict.fromkeys(names))
    for i in range(0, len(names), 50):
        pages = api(action="query", prop="categoryinfo", titles="|".join("Category:" + n for n in names[i:i + 50]))["query"]["pages"]
        found.update({p["title"][9:]: [p["categoryinfo"]["files"], p["categoryinfo"]["subcats"]] for p in pages if p.get("categoryinfo")})
    return found


def main():
    archive, places, out = sys.argv[1:4]
    chassis = {c["fullName"]: c["constructorId"] for c in f1db(archive, "chassis")}
    teams = {}
    for c in f1db(archive, "constructors"):
        for form in ("{}", "{} (racing team)", "{} Formula One cars", "{} racing cars", "{} in Formula One", "{} Racing", "{} (Formula One)", "{} vehicles"):
            teams[form.format(c["name"])] = c["id"]
    circuits, rows = {}, json.load(open(places))
    for c in f1db(archive, "circuits"):
        for r in rows:
            label = fold(r["itemLabel"]["value"])
            if r.get("cat") and (label == fold(c["fullName"]) or label == fold(c["name"]) or fold(c["name"]) in label.split(" circuit") or fold(r["cat"]["value"]) == fold(c["fullName"])):
                circuits.setdefault(c["id"], []).append(r["cat"]["value"])
        circuits.setdefault(c["id"], []).extend([c["fullName"], c["name"] + " Circuit", c["name"] + " circuit"])
    survey, people = json.load(open(WORK / "survey.json"))["drivers"], json.load(open(WORK / "wikidata-drivers.json"))
    images, extra = {}, {}
    by_name = {fold(d["name"]): d["id"] for d in f1db(archive, "drivers")} | {fold(d["fullName"]): d["id"] for d in f1db(archive, "drivers")}
    for r in (people["results"]["bindings"] if "results" in people else [x for v in people.values() for x in (v if isinstance(v, list) else v.get("bindings", []))]):
        who = by_name.get(fold(r.get("itemLabel", {}).get("value", "")))
        if who and r.get("image"):
            images.setdefault(who, r["image"]["value"].rsplit("/", 1)[1])
        if who and r.get("cat"):
            extra[who] = r["cat"]["value"]
    people_cats = {k: v["category"] for k, v in survey.items()} | {k: v for k, v in extra.items() if k not in survey}
    names = [*chassis, *teams, *(n for v in circuits.values() for n in v), *people_cats.values()]
    answer = {"categories": sizes(names), "chassis": chassis, "teams": teams, "circuits": circuits, "drivers": people_cats, "images": images}
    json.dump(answer, open(out, "w"), ensure_ascii=False, indent=1)
    have = answer["categories"]
    print(len(names), "names,", len(have), "exist; chassis", sum(c in have for c in chassis), "teams", len({v for k, v in teams.items() if k in have}),
          "circuits", sum(any(n in have for n in v) for v in circuits.values()), "drivers", len(people_cats), "portraits", len(images), STATS)


if __name__ == "__main__":
    main()
