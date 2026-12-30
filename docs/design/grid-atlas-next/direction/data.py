"""Collect the real archive data the prototype shows. Usage: python3 data.py http://127.0.0.1:3360/api > data.json"""
import json
import pathlib
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

ROOT = pathlib.Path(__file__).resolve().parents[4]
ED = ROOT / "apps/web/src/components/editorial"
API = sys.argv[1]
get = lambda path: json.load(urlopen(f"{API}/{path}"))["data"]
load = lambda path: json.loads((ED / path).read_text())
UK = json.loads((ROOT / "apps/api/src/search-names.json").read_text())
people = {}
for offset in range(0, 1000, 100):
    for row in get(f"drivers?limit=100&offset={offset}"):
        people[row["id"]] = {"name": (UK.get(row["external_id"]) or [row["common_name"]])[0], "ext": row["external_id"], "full": row["name"]}
teams = {r["id"]: r["common_name"] for o in (0, 100) for r in get(f"constructors?limit=100&offset={o}")}
name = lambda i: people[str(i)]["name"]
story = lambda sections, key: [{"title": s["title"]["uk"], "body": s[key]["uk"], "links": [x["text"] for x in (s.get("links") or {}).get("uk", [])],
                                "sources": sorted({x["publisher"] for x in s["sources"]})} for s in sections]


def outline(layout):
    svg = (ROOT / f"apps/web/public/circuit-layouts/{layout}.svg").read_text()
    return re.findall(r'\sd="([^"]+)"', svg)


def result(r):
    return {"pos": r["position_number"], "text": r["position_text"], "driver": name(r["driver_id"]), "id": r["driver_id"], "team": teams[r["constructor_id"]],
            "laps": r["laps"], "points": float(r["points"]) if r["points"] else None, "out": r["reason_retired"], "pole": r["pole_position"], "fastest": r["fastest_lap"]}


def race(i):
    return [result(r) for r in get(f"races/{i}/results?limit=100")]


def season_line(row):
    year = row["year"]
    top = get(f"seasons/{year}/standings/drivers")[:1]
    won = top and top[0]["championship_won"]
    return {"year": year, "races": len(get(f"seasons/{year}/races?limit=100")), "champion": name(top[0]["entity_id"]) if won else None, "champion_id": top[0]["entity_id"] if won else None}


def race_story(year, number):
    return story(next(s for s in load(f"race-stories/{year}.json")["stories"] if s["race"] == f"{year}-{number:02d}")["sections"], "body")


def grand_prix(year, number):
    """One race with its classification, circuit facts and story."""
    row = next(r for r in get(f"seasons/{year}/races?limit=100") if r["round"] == number)
    tech = next(r for r in get(f"circuits/{row['circuit_id']}/technical-history") if r["race_id"] == row["id"])
    return {**row, "year": year, "results": race(row["id"]), "outline": outline(tech["external_layout_id"]), "story": race_story(year, number),
            "tech": {k: tech[k] for k in ("external_layout_id", "course_length_km", "turns", "laps", "distance_km")}}


pick = lambda path, key, value: next(a for a in load(path)["articles"] if a[key] == value)
SEASON, FERRARI, SPA = 2012, get("constructors?q=ferrari&limit=1")[0]["id"], "69"
SENNA = get("drivers?q=ayrton-senna&limit=1")[0]["id"]

with ThreadPoolExecutor(8) as pool:
    seasons = sorted(pool.map(season_line, get("seasons")), key=lambda s: s["year"])
    calendar = get(f"seasons/{SEASON}/races?limit=100")
    results = list(pool.map(lambda r: race(r["id"]), calendar))
    circuits = get("circuits?limit=100")
    histories = [h for part in pool.map(lambda c: get(f"circuits/{c['id']}/history"), circuits) for h in part]
    layouts = {t["race_id"]: t for part in pool.map(lambda i: get(f"circuits/{i}/technical-history"), {r["circuit_id"] for r in calendar}) for t in part}

# Ferrari: titles of its drivers are counted from the season rosters
ferrari_seasons = sorted(get(f"constructors/{FERRARI}/seasons"), key=lambda s: s["year"])
titles = [c["year"] for c in get(f"constructors/{FERRARI}/championships") if c["championship_won"]]
rosters = {s["year"]: get(f"constructors/{FERRARI}/seasons/{s['year']}/drivers") for s in ferrari_seasons}
champions = [s["year"] for s in seasons if s["champion_id"] in [d["id"] if "id" in d else d["driver_id"] for d in rosters.get(s["year"], [])]]
people_of = {}
for year, roster in sorted(rosters.items()):
    for d in roster:
        w = people_of.setdefault(str(d.get("driver_id") or d.get("id")), {"wins": 0, "years": []})
        w["wins"] += d.get("wins") or 0
        w["years"].append(year)
drivers_of = sorted(({"name": name(k), "titles": [s["year"] for s in seasons if s["champion_id"] == k and s["year"] in v["years"]], **v} for k, v in people_of.items() if v["wins"]), key=lambda w: -w["wins"])
flags = lambda key: sum(1 for h in histories for x in h[key] if x["constructor_id"] == FERRARI)
standing = {c["year"]: c for c in get(f"constructors/{FERRARI}/championships")}

career = []
places = {c["year"]: c for c in get(f"drivers/{SENNA}/championships")}
for s in sorted(get(f"drivers/{SENNA}/seasons"), key=lambda s: s["year"]):
    rows = get(f"drivers/{SENNA}/seasons/{s['year']}/results")
    career.append({**s, "place": places.get(s["year"], {}).get("position_text"), "title": places.get(s["year"], {}).get("championship_won", False), "team": teams[rows[0]["constructor_id"]],
                   "results": [{k: r[k] for k in ("race_id", "round", "race_name", "position_number", "position_text", "reason_retired", "laps")} for r in rows]})
mentions = []
for year in range(1984, 1995):
    for s in load(f"race-stories/{year}.json")["stories"]:
        for part in s["sections"]:
            if any(x["page"] == people[SENNA]["full"] for x in part["links"]["uk"]):
                mentions.append({"year": year, "round": int(s["race"][5:]), "title": part["title"]["uk"]})
                break

corners = load("circuit-corners/spa-francorchamps.json")["layouts"]
spa_tech = sorted(get(f"circuits/{SPA}/technical-history"), key=lambda r: r["season_year"])
spa_results = {}
for h in histories:
    if any(h["race_id"] == t["race_id"] for t in spa_tech):
        spa_results[h["season_year"]] = h["race_id"]
with ThreadPoolExecutor(8) as pool:
    spa_winners = dict(pool.map(lambda kv: (kv[0], [r["driver"] for r in race(kv[1]) if r["pos"] == 1]), spa_results.items()))
dossier = load("circuit-dossiers/spa-francorchamps.json")
standings = lambda kind: [{"name": name(s["entity_id"]) if kind == "drivers" else teams[s["entity_id"]], "id": s["entity_id"], "points": float(s["championship_points"])} for s in get(f"seasons/{SEASON}/standings/{kind}")]
decades = [{"decade": d, "races": sum(s["races"] for s in seasons if s["year"] // 10 * 10 == d), "champions": len({s["champion_id"] for s in seasons if s["year"] // 10 * 10 == d and s["champion_id"]})} for d in range(1950, 2030, 10)]
json.dump({
    "totals": {k: json.load(urlopen(f"{API}/{k}?limit=1"))["total"] for k in ("drivers", "constructors", "circuits")} | {"seasons": len(seasons), "races": sum(s["races"] for s in seasons)},
    "home": {"feature": grand_prix(1991, 1), "day": {k: v for k, v in grand_prix(1971, 9).items()}, "decades": decades,
             "fangio": race_story(1957, 6)[0], "ferrari": story(pick("constructor-encyclopedia.json", "constructor_id", "ferrari")["sections"], "body")[0], "season": story(pick("season-encyclopedia.json", "season", SEASON)["sections"], "body")[0]},
    "season": {"year": SEASON, "calendar": [{**c, "layout": layouts[c["id"]]["external_layout_id"], "km": layouts[c["id"]]["course_length_km"], "outline": outline(layouts[c["id"]]["external_layout_id"])} for c in calendar],
               "results": results, "drivers": standings("drivers"), "teams": standings("constructors"), "story": story(pick("season-encyclopedia.json", "season", SEASON)["sections"], "body")},
    "race": grand_prix(SEASON, 20),
    "constructor": {"seasons": ferrari_seasons, "titles": titles, "champions": champions, "drivers": drivers_of, "poles": flags("pole_sitters"), "fastest": flags("fastest_lap_drivers"),
                    "recent": [{**s, "place": standing[s["year"]]["position_text"], "best": sorted(((d.get("wins") or 0, name(d.get("driver_id") or d.get("id"))) for d in rosters[s["year"]]), reverse=True)} for s in ferrari_seasons[-5:][::-1]],
                    "identity": get(f"constructors/{FERRARI}/identity")[0]["fields"], "story": story(pick("constructor-encyclopedia.json", "constructor_id", "ferrari")["sections"], "body")},
    "circuit": {"layouts": [{"id": c["id"], "km": c["km"], "first": c["first"], "last": c["last"], "outline": outline(c["id"]),
                             "corners": [{"name": k["name"]["uk"] if k["name"] else None, "numbers": k["numbers"], "points": k["points"], "text": k["parts"][0]["uk"] if k["parts"] else ""} for k in c["corners"]]} for c in corners],
                "races": [{"year": t["season_year"], "km": float(t["course_length_km"]), "laps": t["laps"], "distance": t["distance_km"], "layout": t["external_layout_id"], "winners": spa_winners.get(t["season_year"], [])} for t in spa_tech],
                "last": {"date": spa_tech[-1] and next(r for r in get(f"seasons/{spa_tech[-1]['season_year']}/races?limit=100") if r["id"] == spa_tech[-1]["race_id"])["race_date"], "results": race(spa_tech[-1]["race_id"])[:6]},
                "story": [{**p, "year": s["year"], "kind": s["kind"]} for p, s in zip(story(dossier["sections"], "text"), dossier["sections"])]},
    "driver": {"name": name(SENNA), "identity": get(f"drivers/{SENNA}/identity")[0]["fields"], "career": career, "mentions": mentions,
               "poles": sum(1 for h in histories for x in h["pole_sitters"] if x["driver_id"] == SENNA), "fastest": sum(1 for h in histories for x in h["fastest_lap_drivers"] if x["driver_id"] == SENNA)},
}, sys.stdout, ensure_ascii=False, indent=1)
