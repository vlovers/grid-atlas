"""Coverage of the whole encyclopedia by the library, and the list of gaps.

Usage: python3 scripts/media_factory/coverage.py <f1db.zip> <out.json> <out.md> <part folder>... [--inventory inventory.json]
A subject counts as covered when at least one candidate is linked to it. Coverage says nothing about the rights: those are a person's decision.
"""
import argparse
import collections
import json
from pathlib import Path

from common import f1db

ERAS = [(y, y + 9) for y in range(1950, 2030, 10)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive"), parser.add_argument("out"), parser.add_argument("report"), parser.add_argument("parts", nargs="+"), parser.add_argument("--inventory")
    args = parser.parse_args()
    assets, entries = [], []
    for folder in map(Path, args.parts):
        assets += json.loads((folder / "candidates.json").read_text())["assets"]
        entries += json.loads((folder / "evidence.json").read_text())["entries"]
    have = {k: collections.Counter(str(i) for e in entries for i in e["links"].get(k, [])) for k in ("drivers", "constructors", "circuits", "races", "seasons")}
    # in a group picture only the person inside the portrait frame has a portrait
    framed = lambda e: [d for f in e.get("folded", []) if "portrait" in f.get("roles", []) for d in f["drivers"]]
    portraits = collections.Counter(d for e in entries if "portrait" in e["roles"] for d in framed(e) or e["links"]["drivers"])
    heroes = {k: collections.Counter(str(i) for e in entries if e.get("cover") for i in e["links"].get(k, [])) for k in have}

    drivers, teams = {d["id"]: d for d in f1db(args.archive, "drivers")}, {c["id"]: c for c in f1db(args.archive, "constructors")}
    circuits, races = {c["id"]: c for c in f1db(args.archive, "circuits")}, {str(r["id"]): r for r in f1db(args.archive, "races")}
    prix = {g["id"]: g["fullName"] for g in f1db(args.archive, "grands-prix")}
    # seasons of a driver or a team are counted by results, so that a museum picture does not cover a season
    active = {"drivers": collections.defaultdict(set), "constructors": collections.defaultdict(set)}
    for r in f1db(args.archive, "races-race-results"):
        active["drivers"][r["driverId"]].add(r["year"]), active["constructors"][r["constructorId"]].add(r["year"])

    share = lambda covered, total: {"covered": covered, "total": total, "percent": round(100 * covered / total, 1) if total else None}
    group = lambda ids, table: share(sum(1 for i in ids if table[i]), len(ids))
    classes = {"champions": [d for d, x in drivers.items() if x["totalChampionshipWins"]], "race_winners": [d for d, x in drivers.items() if x["totalRaceWins"]], "podium_finishers": [d for d, x in drivers.items() if x["totalPodiums"]],
               "started_a_race": [d for d, x in drivers.items() if x["totalRaceStarts"]], "all": list(drivers)}
    years = sorted({r["year"] for r in races.values()})
    of_year = collections.defaultdict(list)
    for i, r in races.items():
        of_year[r["year"]].append(i)
    pictures = collections.Counter(races[i]["year"] for e in entries for i in map(str, e["links"].get("races", [])))
    result = {
        "candidates": len(assets), "approved": sum(a["status"] == "verified" for a in assets),
        "drivers": {k: group(v, have["drivers"]) for k, v in classes.items()}, "driver_portraits": {k: group(v, portraits) for k, v in classes.items()},
        "drivers_by_era": {f"{a}s": group([d for d in drivers if active["drivers"][d] & set(range(a, b + 1))], have["drivers"]) for a, b in ERAS},
        "constructors": {"winners": group([c for c, x in teams.items() if x["totalRaceWins"]], have["constructors"]), "started_a_race": group([c for c, x in teams.items() if x["totalRaceStarts"]], have["constructors"]), "all": group(list(teams), have["constructors"])},
        "constructors_by_era": {f"{a}s": group([c for c in teams if active["constructors"][c] & set(range(a, b + 1))], have["constructors"]) for a, b in ERAS},
        "circuits": {"all": group(list(circuits), have["circuits"]), "with_cover": group(list(circuits), heroes["circuits"])},
        "races": {"all": group(list(races), have["races"]), **{f"{a}s": group([i for i, r in races.items() if a <= r["year"] <= b], have["races"]) for a, b in ERAS}},
        "seasons": {"all": share(sum(1 for y in years if pictures[y]), len(years)), "pictures": {str(y): {"pictures": pictures[y], **group(of_year[y], have["races"])} for y in years}},
        "roles": dict(collections.Counter(r for e in entries for r in e["roles"]).most_common()), "checks": dict(collections.Counter(c for e in entries for c in e["checks"]).most_common()),
        "without_separate_checks": sum(not e["checks"] for e in entries), "evidence": dict(sorted(collections.Counter(e["evidence_level"] for e in entries).items())),
    }
    important = lambda d: (-drivers[d]["totalChampionshipWins"], -drivers[d]["totalRaceWins"], -drivers[d]["totalPodiums"], -drivers[d]["totalRaceStarts"], d)
    exists = {}
    if args.inventory:
        inv = json.loads(Path(args.inventory).read_text())
        exists = {d for d, c in inv["drivers"].items() if inv["categories"].get(c, [0, 0]) != [0, 0]} | set(inv["images"])
    result["gaps"] = {
        "drivers_without_picture": [{"id": d, "name": drivers[d]["name"], "starts": drivers[d]["totalRaceStarts"], "podiums": drivers[d]["totalPodiums"], "something_on_commons": d in exists} for d in sorted((d for d in drivers if not have["drivers"][d]), key=important)],
        "drivers_without_portrait": [{"id": d, "name": drivers[d]["name"], "starts": drivers[d]["totalRaceStarts"]} for d in sorted((d for d in drivers if have["drivers"][d] and not portraits[d]), key=important)],
        "constructors_without_picture": [{"id": c, "name": teams[c]["name"], "starts": teams[c]["totalRaceStarts"]} for c in sorted((c for c in teams if not have["constructors"][c]), key=lambda c: (-teams[c]["totalRaceStarts"], c))],
        "circuits_without_picture": [{"id": c, "name": circuits[c]["fullName"], "races": circuits[c]["totalRacesHeld"]} for c in sorted((c for c in circuits if not have["circuits"][c]), key=lambda c: (-circuits[c]["totalRacesHeld"], c))],
        "seasons_without_race_picture": [y for y in years if not pictures[y]],
        "races_without_picture": {str(y): [prix[races[i]["grandPrixId"]] for i in of_year[y] if not have["races"][i]] for y in years},
    }
    Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")

    cell = lambda s: f"{s['covered']} з {s['total']} ({str(s['percent']).replace('.', ',')} %)"
    table = lambda head, rows: "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head), *("| " + " | ".join(map(str, r)) + " |" for r in rows)])
    names = {"champions": "Чемпіони світу", "race_winners": "Переможці гонок", "podium_finishers": "Гонщики з подіумами", "started_a_race": "Стартували хоча б раз", "all": "Усі в базі"}
    decade = lambda k: {"1950s": "1950-ті", "1960s": "1960-ті", "1970s": "1970-ті", "1980s": "1980-ті", "1990s": "1990-ті", "2000s": "2000-ні", "2010s": "2010-ті", "2020s": "2020-ті"}[k]
    gaps = result["gaps"]
    people = lambda rows, n: ", ".join(f"{r['name']} ({r['starts']})" for r in rows[:n]) + (f" і ще {len(rows) - n}" if len(rows) > n else "")
    raced = [r for r in gaps["drivers_without_picture"] if r["starts"]]
    text = ["# Покриття енциклопедії", "", f"Складено автоматично з {len(assets)} кандидатів і F1DB v2026.17.0. Покрито означає: є хоча б один кандидат. Прав людина ще не підтвердила.", "",
            "## Пілоти", "", table(["Група", "Є фото", "Є портрет"], [[names[k], cell(result["drivers"][k]), cell(result["driver_portraits"][k])] for k in classes]), "",
            "## За десятиліттями", "", table(["Десятиліття", "Пілоти", "Конструктори", "Гонки"], [[decade(k), cell(result["drivers_by_era"][k]), cell(result["constructors_by_era"][k]), cell(result["races"][k])] for k in result["drivers_by_era"]]), "",
            "## Конструктори, траси, сезони", "", table(["Група", "Є фото"], [["Конструктори, що перемагали", cell(result["constructors"]["winners"])], ["Конструктори, що стартували", cell(result["constructors"]["started_a_race"])], ["Усі конструктори", cell(result["constructors"]["all"])],
                                                                               ["Траси", cell(result["circuits"]["all"])], ["Траси з кадром для обкладинки", cell(result["circuits"]["with_cover"])], ["Гонки", cell(result["races"]["all"])], ["Сезони", cell(result["seasons"]["all"])]]), "",
            "## Прогалини", "", f"**Пілоти зі стартами без жодного фото: {len(raced)}.** У дужках кількість стартів. {people(raced, 60)}.", "",
            f"**Пілоти з фото, але без портрета: {len(gaps['drivers_without_portrait'])}.** {people(gaps['drivers_without_portrait'], 50)}.", "",
            f"**Конструктори без фото: {len(gaps['constructors_without_picture'])}.** {people(gaps['constructors_without_picture'], 60)}.", "",
            f"**Траси без фото: {len(gaps['circuits_without_picture'])}.** " + (", ".join(f"{r['name']} ({r['races']})" for r in gaps["circuits_without_picture"]) or "немає") + ".", "",
            "**Сезони без фото з гонок:** " + (", ".join(map(str, gaps["seasons_without_race_picture"])) or "немає") + ".", "",
            "**Сезони, де фото є менш ніж для трьох гонок:** " + (", ".join(f"{y} ({x['covered']})" for y, x in result["seasons"]["pictures"].items() if 0 < x["covered"] < 3) or "немає") + ".", "", "Повні списки, зокрема всі гонки без фото, лежать у `coverage.json`.", ""]
    Path(args.report).write_text("\n".join(text))
    print(json.dumps({k: result[k] for k in ("candidates", "drivers", "driver_portraits", "constructors", "circuits", "races")}, ensure_ascii=False)[:1600], "| seasons", result["seasons"]["all"])


if __name__ == "__main__":
    main()
