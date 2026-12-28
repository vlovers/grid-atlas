"""Search rows for the subjects that have no picture yet, the most wanted first.

Usage: python3 scripts/media_factory/gap_plan.py <f1db.zip> <coverage.json> <names.json> <out plan.json>
names.json holds other spellings chosen by hand: {"drivers": {id: [names]}, "circuits": {id: [names]}, "constructors": {id: [names]}}.
Every row says which words must be on the page of the file, so that a full-text match alone never links a picture to a subject.
"""
import json
import re
import sys

from common import f1db, fold

# the name of the race in the language of its archives, and the place where it was run
LOCAL = {"germany": ["Großer Preis von Deutschland"], "italy": ["Gran Premio d'Italia"], "france": ["Grand Prix de l'ACF", "Grand Prix de France"], "belgium": ["Grand Prix de Belgique", "Grote Prijs van België"],
         "netherlands": ["Grote Prijs van Nederland", "Grand Prix Zandvoort"], "argentina": ["Gran Premio de la República Argentina", "Gran Premio de Argentina"], "monaco": ["Grand Prix de Monaco"],
         "spain": ["Gran Premio de España"], "switzerland": ["Großer Preis der Schweiz"], "portugal": ["Grande Prémio de Portugal"], "austria": ["Großer Preis von Österreich"], "mexico": ["Gran Premio de México"],
         "morocco": ["Grand Prix du Maroc"], "pescara": ["Gran Premio di Pescara", "Circuito di Pescara"], "indianapolis": ["Indianapolis 500", "Indy 500"], "south-africa": ["South African Grand Prix", "Kyalami"]}


def phrase(words):
    return " OR ".join(f'"{w}"' for w in dict.fromkeys(words))


def must(words):
    return "|".join(rf"\b{re.escape(fold(w))}\b" for w in dict.fromkeys(words))


def person(driver, extra, keep):
    names = [driver["name"], *extra]
    plain = f"{driver['firstName']} {driver['lastName']}"
    names += [plain] if fold(plain) != fold(driver["name"]) else []
    return {"group": "driver", "subject": {"type": "driver", "id": driver["id"]}, "name": driver["id"], "categories": [], "search": [phrase(names)], "must": must(names), "rare": True, "keep": keep, "series": 2}


def main():
    archive, coverage, names, out = sys.argv[1:]
    gaps, other = json.load(open(coverage))["gaps"], json.load(open(names))
    drivers = {d["id"]: d for d in f1db(archive, "drivers")}
    prix, places = {g["id"]: g for g in f1db(archive, "grands-prix")}, {c["id"]: c for c in f1db(archive, "circuits")}
    chassis = {}
    for c in f1db(archive, "chassis"):
        chassis.setdefault(c["constructorId"], []).append(c["fullName"])
    say = lambda d: other["drivers"].get(d, [])
    empty = [d["id"] for d in gaps["drivers_without_picture"]]
    faceless = [d["id"] for d in gaps["drivers_without_portrait"]]
    rank = lambda i: (-drivers[i]["totalRaceWins"], -drivers[i]["totalPodiums"], -drivers[i]["totalRaceStarts"])
    rows = [person(drivers[i], say(i), 6) for i in sorted(empty, key=rank) if drivers[i]["totalRaceWins"]]
    rows += [person(drivers[i], say(i), 5) for i in sorted(faceless, key=rank) if drivers[i]["totalRaceWins"]]
    empty_races = {(int(year), name) for year, names_ in gaps["races_without_picture"].items() for name in names_}
    races = [r for r in f1db(archive, "races") if (r["year"], prix[r["grandPrixId"]]["fullName"]) in empty_races]

    def race(r):
        gp, place, year = prix[r["grandPrixId"]], places[r["circuitId"]], r["year"]
        titles = [gp["fullName"], *LOCAL.get(r["grandPrixId"], [])]
        sites = [place["placeName"], place["name"]]
        base = {"group": "race", "subject": {"type": "race", "id": r["id"]}, "name": f"{year} {gp['name']}", "categories": [], "years": [year, year], "rare": year < 1970, "keep": 5, "series": 3}
        return [{**base, "search": [f"{year} {t}" for t in titles[:2]] + [f'{year} "{sites[1]}"'], "must": must([*titles, *sites])}]

    rows += [x for r in races if r["year"] == 1956 for x in race(r)]
    for i in (c["id"] for c in gaps["circuits_without_picture"]):
        words = [places[i]["fullName"], *other["circuits"].get(i, [])]
        rows.append({"group": "circuit", "subject": {"type": "circuit", "id": i}, "name": i, "categories": [], "search": [phrase(words)], "must": must(words), "rare": True, "keep": 8, "series": 4})
    rows += [person(drivers[i], say(i), 4) for i in sorted(empty, key=rank) if not drivers[i]["totalRaceWins"] and drivers[i]["totalRaceStarts"]]
    for c in gaps["constructors_without_picture"]:
        # one-word names such as Hall or Moore find everything but the car
        words = [*other["constructors"].get(c["id"], []), *(n for n in chassis.get(c["id"], [])[:4] if " " in n)]
        if words:
            rows.append({"group": "constructor", "subject": {"type": "constructor", "id": c["id"]}, "name": c["id"], "categories": [], "search": [phrase(words)], "must": must(words), "rare": True, "keep": 4, "series": 2})
    rows += [x for r in sorted(races, key=lambda r: r["year"]) if r["year"] < 1970 and r["year"] != 1956 for x in race(r)]
    rows += [person(drivers[i], say(i), 3) for i in sorted(faceless, key=rank) if not drivers[i]["totalRaceWins"]]
    rows += [x for r in sorted(races, key=lambda r: r["year"]) if 1970 <= r["year"] < 2000 for x in race(r)]
    json.dump(rows, open(out, "w"), ensure_ascii=False, indent=0)
    print(len(rows), "rows,", sum(len(r["search"]) for r in rows), "searches")


if __name__ == "__main__":
    main()
