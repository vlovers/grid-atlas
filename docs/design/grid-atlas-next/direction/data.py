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
    return {"year": year, "races": len(get(f"seasons/{year}/races?limit=100")),
            "champion": name(top[0]["entity_id"]) if top and top[0]["championship_won"] else None}


with ThreadPoolExecutor(8) as pool:
    seasons = sorted(pool.map(season_line, get("seasons")), key=lambda s: s["year"])
    calendar = get("seasons/1976/races?limit=100")
    results = list(pool.map(lambda r: race(r["id"]), calendar))
fuji = next(r for r in calendar if r["round"] == 16)
tech = next(r for r in get(f"circuits/{fuji['circuit_id']}/technical-history") if r["race_id"] == fuji["id"])
clark, lotus, spa = "452", "101", "69"
career = []
for s in sorted(get(f"drivers/{clark}/seasons"), key=lambda s: s["year"]):
    career.append({**s, "place": None, "results": get(f"drivers/{clark}/seasons/{s['year']}/results")})
places = {c["year"]: c for c in get(f"drivers/{clark}/championships")}
for c in career:
    c["place"], c["title"] = places[c["year"]]["position_text"], places[c["year"]]["championship_won"]
    c["team"] = teams[c["results"][0]["constructor_id"]]
    c["results"] = [{k: r[k] for k in ("race_id", "round", "race_name", "position_number", "position_text", "reason_retired", "laps")} for r in c["results"]]
mentions = []
for year in range(1960, 1969):
    for s in load(f"race-stories/{year}.json")["stories"]:
        for part in s["sections"]:
            if any(x["page"] == people[clark]["full"] for x in part["links"]["uk"]):
                mentions.append({"year": year, "round": int(s["race"][5:]), "title": part["title"]["uk"]})
                break
lotus_seasons = sorted(get(f"constructors/{lotus}/seasons"), key=lambda s: s["year"])
titles = [c["year"] for c in get(f"constructors/{lotus}/championships") if c["championship_won"]]
winners = {}
for s in lotus_seasons:
    if s["wins"]:
        for d in get(f"constructors/{lotus}/seasons/{s['year']}/drivers"):
            if d.get("wins"):
                w = winners.setdefault(str(d.get("driver_id") or d.get("id")), {"wins": 0, "years": []})
                w["wins"] += d["wins"]
                w["years"].append(s["year"])
corners = load("circuit-corners/spa-francorchamps.json")["layouts"]
history = sorted(get(f"circuits/{spa}/technical-history"), key=lambda r: r["season_year"])
won = get(f"circuits/{spa}/history")
dossier = load("circuit-dossiers/spa-francorchamps.json")
one = next(r for r in get("drivers?sort=name&place=Belgium&limit=100") if r["races"] == 1)
minor = {"row": one, "identity": get(f"drivers/{one['id']}/identity")[0]["fields"], "results": get(f"drivers/{one['id']}/seasons/{one['first_season']}/results")}
pick = lambda path, key, value: next(a for a in load(path)["articles"] if a[key] == value)
json.dump({
    "totals": {k: json.load(urlopen(f"{API}/{k}?limit=1"))["total"] for k in ("drivers", "constructors", "circuits")} | {"seasons": len(seasons), "races": sum(s["races"] for s in seasons)},
    "seasons": seasons,
    "season": {"calendar": calendar, "results": results, "standings": [{"driver": name(s["entity_id"]), "id": s["entity_id"], "points": float(s["championship_points"]), "won": s["championship_won"]}
                                                                         for s in get("seasons/1976/standings/drivers")],
               "teams": [{"name": teams[s["entity_id"]], "points": float(s["championship_points"])} for s in get("seasons/1976/standings/constructors")],
               "story": story(pick("season-encyclopedia.json", "season", 1976)["sections"], "body")},
    "race": {**fuji, "tech": {k: tech[k] for k in ("external_layout_id", "course_length_km", "turns", "laps", "distance_km")}, "outline": outline(tech["external_layout_id"]),
             "story": story(next(s for s in load("race-stories/1976.json")["stories"] if s["race"] == "1976-16")["sections"], "body")},
    "driver": {"name": name(clark), "identity": get(f"drivers/{clark}/identity")[0]["fields"], "career": career, "mentions": mentions},
    "constructor": {"name": teams[lotus], "seasons": lotus_seasons, "titles": titles, "winners": sorted(({"name": name(k), **v} for k, v in winners.items()), key=lambda w: -w["wins"]),
                    "story": story(pick("constructor-encyclopedia.json", "constructor_id", "lotus")["sections"], "body")},
    "circuit": {"layouts": [{"id": c["id"], "km": c["km"], "first": c["first"], "last": c["last"], "outline": outline(c["id"]),
                             "corners": [{"name": k["name"]["uk"] if k["name"] else None, "numbers": k["numbers"], "points": k["points"], "labels": k["labels"],
                                          "text": k["parts"][0]["uk"] if k["parts"] else ""} for k in c["corners"]]} for c in corners],
                "lengths": [{"year": h["season_year"], "km": float(h["course_length_km"]), "laps": h["laps"], "layout": h["external_layout_id"]} for h in history],
                "winners": [{"year": w["season_year"], "names": [name(x["driver_id"]) for x in w.get("winners") or []]} for w in won], "story": story(dossier["sections"], "text"),
                "changes": {t["layout_id"]: t["change"]["uk"] for t in dossier["layout_timeline"]}},
    "minor": minor,
}, sys.stdout, ensure_ascii=False, indent=1)
