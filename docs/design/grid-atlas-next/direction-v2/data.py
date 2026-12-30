"""Collect the real archive data of the two pages. Usage: python3 data.py <api> <f1db.zip> <ne_110m_land.geojson> <ne_50m_land.geojson> > data.json"""
import json
import pathlib
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

ROOT = pathlib.Path(__file__).resolve().parents[4]
ED = ROOT / "apps/web/src/components/editorial"
API, ZIP, LAND, LAND50 = sys.argv[1:5]
get = lambda path: json.load(urlopen(f"{API}/{path}"))["data"]
raw = lambda name: json.loads(zipfile.ZipFile(ZIP).read(f"f1db-{name}.json"))
UK = json.loads((ROOT / "apps/api/src/search-names.json").read_text())
people = {r["id"]: ((UK.get(r["external_id"]) or [r["common_name"]])[0], r["external_id"], r["name"]) for o in range(0, 1000, 100) for r in get(f"drivers?limit=100&offset={o}")}
teams = {r["id"]: r["common_name"] for o in (0, 100) for r in get(f"constructors?limit=100&offset={o}")}
name = lambda i: people[str(i)][0]
prix = {str(r["id"]): r["grandPrixId"] for r in raw("races")}


def outline(layout):
    return re.findall(r'\sd="([^"]+)"', (ROOT / f"apps/web/public/circuit-layouts/{layout}.svg").read_text())[0]


def bundle(year):
    return json.loads((ED / f"race-stories/{year}.json").read_text())["stories"]


def tell(year, number):
    s = next(s for s in bundle(year) if s["race"] == f"{year}-{number:02d}")["sections"][0]
    return {"year": year, "title": s["title"]["uk"], "body": s["body"]["uk"], "sources": sorted({x["publisher"] for x in s["sources"]})}


def season(row):
    year = row["year"]
    races = get(f"seasons/{year}/races?limit=100")
    wins, who = {}, get(f"seasons/{year}/standings/drivers")
    for r in races:
        for x in get(f"races/{r['id']}/results?limit=5"):
            if x["position_number"] == 1:
                wins[x["driver_id"]] = wins.get(x["driver_id"], 0) + 1
                team = x["constructor_id"]
    first = who[0] if who and who[0]["championship_won"] else None
    return {"year": year, "races": len(races), "circuits": sorted({r["circuit_id"] for r in races}, key=int), "winners": len(wins), "champion": name(first["entity_id"]) if first else None,
            "wins": wins.get(first["entity_id"], 0) if first else 0}


with ThreadPoolExecutor(8) as pool:
    seasons = sorted(pool.map(season, get("seasons")), key=lambda s: s["year"])
    circuits = get("circuits?limit=100")
    facts = dict(pool.map(lambda c: (c["id"], get(f"circuits/{c['id']}/identity")[0]["fields"]), circuits))
    tech = dict(pool.map(lambda c: (c["id"], sorted(get(f"circuits/{c['id']}/technical-history"), key=lambda t: t["season_year"])), circuits))
layout = {t["race_id"]: (t["external_layout_id"], c) for c, ts in tech.items() for t in ts}


def driver(slug):
    me = get(f"drivers?q={slug}&limit=1")[0]
    rows, titles = [], {c["year"]: c for c in get(f"drivers/{me['id']}/championships")}
    years = sorted(s["year"] for s in get(f"drivers/{me['id']}/seasons"))
    with ThreadPoolExecutor(8) as pool:
        for year, entries in zip(years, pool.map(lambda y: get(f"drivers/{me['id']}/seasons/{y}/results"), years)):
            for r in entries:
                full = next(x for x in get(f"races/{r['race_id']}/results?limit=100") if x["driver_id"] == me["id"])
                rows.append({"race": r["race_id"], "year": year, "round": r["round"], "date": r["race_date"], "prix": prix[r["race_id"]], "circuit": layout[r["race_id"]][1], "team": teams[r["constructor_id"]],
                             "pos": r["position_number"], "text": r["position_text"], "laps": r["laps"], "out": r["reason_retired"], "pole": full["pole_position"], "fastest": full["fastest_lap"]})
    return me, rows, {y: {"place": titles[y]["position_text"], "won": titles[y]["championship_won"]} for y in years if y in titles}


me, starts, places = driver("ayrton-senna")
rival, others, _ = driver("alain-prost")
full = people[me["id"]][2]
told = {}
for year in sorted({s["year"] for s in starts}):
    for s in bundle(year):
        part = next((p for p in s["sections"] if any(x["page"] == full for x in p["links"]["uk"])), None)
        if part:
            told[f"{year}-{int(s['race'][5:])}"] = part["title"]["uk"]


def land():
    """Natural Earth land (public domain) as one path, equirectangular, 4 units a degree, without Antarctica."""
    out = []
    for f in json.load(open(LAND))["features"]:
        for ring in f["geometry"]["coordinates"][:1]:
            if max(p[1] for p in ring) > -58:
                out.append("M" + "L".join(f"{(x + 180) * 4:.0f} {(84 - y) * 4:.0f}" for x, y in ring) + "Z")
    return "".join(out)


def europe():
    """Finer land for the European view, only rings that reach into it."""
    out = []
    for f in json.load(open(LAND50))["features"]:
        shapes = [f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"]
        for ring in (s[0] for s in shapes):
            box = [(min(max(x, -40), 75), min(max(y, 15), 72)) for x, y in ring]
            near = [p for p in box if -16 < p[0] < 48 and 32 < p[1] < 62]
            if len(near) > 6:
                slim = [p for i, p in enumerate(box) if i == 0 or p != box[i - 1]]
                out.append("M" + "L".join(f"{(x + 180) * 4:.1f} {(84 - y) * 4:.1f}" for x, y in slim) + "Z")
    return "".join(out)


json.dump({
    "totals": {k: json.load(urlopen(f"{API}/{k}?limit=1"))["total"] for k in ("drivers", "constructors", "circuits")} | {"seasons": len(seasons), "races": sum(s["races"] for s in seasons)},
    "seasons": seasons, "land": land(), "europe": europe(),
    "circuits": [{"id": c["id"], "name": facts[c["id"]]["common_name"], "country": facts[c["id"]]["country"], "lat": facts[c["id"]]["latitude"], "lon": facts[c["id"]]["longitude"], "races": len(tech[c["id"]]),
                  "first": tech[c["id"]][0]["season_year"], "last": tech[c["id"]][-1]["season_year"], "km": tech[c["id"]][-1]["course_length_km"], "outline": outline(tech[c["id"]][-1]["external_layout_id"])} for c in circuits if tech[c["id"]]],
    "stories": {"phoenix": tell(1991, 1), "fangio": tell(1957, 6), "fuji": tell(1976, 16), "zandvoort": tell(1985, 11)},
    "driver": {"name": name(me["id"]), "identity": get(f"drivers/{me['id']}/identity")[0]["fields"], "starts": starts, "places": places, "told": told},
    "rival": {"name": name(rival["id"]), "starts": [s for s in others if s["year"] in (1988, 1989)]},
}, sys.stdout, ensure_ascii=False, separators=(",", ":"))
