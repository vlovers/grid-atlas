"""What V2.1 adds to the data of V1 and V2. Usage: python3 data.py http://127.0.0.1:3360/api > extra.json"""
import json
import pathlib
import re
import sys
from urllib.request import urlopen

ROOT = pathlib.Path(__file__).resolve().parents[4]
ED = ROOT / "apps/web/src/components/editorial"
API = sys.argv[1]
get = lambda path: json.load(urlopen(f"{API}/{path}"))["data"]
UK = json.loads((ROOT / "apps/api/src/search-names.json").read_text())


def tell(race, wanted=None):
    """Sections of a race story, word for word."""
    s = next(s for s in json.loads((ED / f"race-stories/{race[:4]}.json").read_text())["stories"] if s["race"] == race)
    out = [{"race": race, "title": p["title"]["uk"], "body": p["body"]["uk"], "sources": sorted({x["publisher"] for x in p["sources"]})} for p in s["sections"]]
    if wanted is None:
        return out[0]
    return next(p for p in out if p["title"] == wanted)


def driver(slug):
    d = next(r for r in get(f"drivers?q={slug}&limit=5") if r["external_id"] == slug)
    return {"slug": slug, "name": UK[slug][0], **{k: d[k] for k in ("races", "wins", "titles", "first_season", "last_season")}}


def team(slug):
    t = next(r for r in get(f"constructors?q={slug}&limit=10") if r["external_id"] == slug)
    a = next(a for a in json.loads((ED / "constructor-encyclopedia.json").read_text())["articles"] if a["constructor_id"] == slug)
    by = [{"year": s["year"], "wins": s["wins"]} for s in sorted(get(f"constructors/{t['id']}/seasons"), key=lambda s: s["year"])]
    return {"slug": slug, "name": t["common_name"], "seasons": by, "chapter": {"title": a["sections"][0]["title"]["uk"], "body": a["sections"][0]["body"]["uk"]},
            **{k: t[k] for k in ("races", "wins", "titles", "first_season", "last_season")}}


source = (ROOT / "apps/web/src/components/stories/editorial-previews.ts").read_text()
tales = [{"slug": m[1], "title": m[2], "summary": m[3]} for m in re.finditer(r'"slug": "([^"]+)".*?"uk": \{\s*"title": "([^"]+)",\s*"summary": "([^"]+)"', source, re.S)]
json.dump({
    "drivers": [driver(s) for s in ("juan-manuel-fangio", "jim-clark", "jackie-stewart", "niki-lauda", "alain-prost", "ayrton-senna", "lewis-hamilton", "fernando-alonso")],
    "teams": [team(s) for s in ("ferrari", "mclaren", "williams", "lotus", "brabham", "tyrrell")],
    "tales": tales,
    "stories": {k: tell(*v) for k, v in {
        "pact": ("1989-02", "Дві версії одного маневру"), "hunt": ("1975-08",), "lauda": ("1975-13",), "fangio": ("1957-06",), "clark": ("1964-02",), "fuji": ("1976-16",)}.items()},
    "moments": [tell(*v) for v in (("1984-06", "Двоє новачків"), ("1985-02", "«Просто пощастило», — сказав переможець"), ("1988-03", "«Порт'є»"), ("1989-02", "Дві версії одного маневру"),
                                  ("1989-15", "Коло 47"), ("1990-01", "Що з цього виніс Сенна"), ("1991-02", "Переможець, якого витягали з кокпіта"), ("1993-03", "Від Редгейта до шпильки Мельбурн"), ("1994-03", "Що вирішили суди"))],
}, sys.stdout, ensure_ascii=False, indent=1)
