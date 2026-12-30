"""Files that Wikipedia articles in several languages use for the subjects without a picture, and the names Wikidata knows.

Usage: python3 scripts/media_factory/articles.py <f1db.zip> <coverage.json> <wikidata drivers.json> <out plan.json> <out names.json>
Fifty articles go into one request, so this is far cheaper than a search. The article only leads to a file: its own page must name the subject,
and its licence and author are read from Commons like those of every other file.
"""
import collections
import json
import re
import sys

from common import STATS, api, f1db, fold

LANGUAGES = ("en", "it", "fr", "de", "es", "nl", "pt", "sv")
PHOTO = re.compile(r"\.(jpe?g|png|tiff?)$", re.I)
OTHER = re.compile(r"logo|flag|icon|helmet|map|circuit[ _]diagram|track|layout|symbol|commons-|wiki|signature|kit |emoji|medal|stub|ambox|question|crystal|nuvola", re.I)


def batches(items, size=50):
    items = list(items)
    return (items[i:i + size] for i in range(0, len(items), size))


def used_files(host, titles):
    """{article title as asked: [file names]}"""
    found = collections.defaultdict(list)
    for part in batches(titles):
        extra = {}
        for _ in range(12):
            data = api(host=host, action="query", prop="images", imlimit=500, redirects=1, titles="|".join(part), **extra)
            query = data.get("query", {})
            back = {r["to"]: r["from"] for r in query.get("normalized", [])}
            for r in query.get("redirects", []):
                back[r["to"]] = back.get(r["from"], r["from"])
            for page in query.get("pages", []):
                found[back.get(page["title"], page["title"])] += [i["title"].split(":", 1)[1] for i in page.get("images", []) if PHOTO.search(i["title"]) and not OTHER.search(i["title"])]
            extra = data.get("continue")
            if not extra:
                break
    return found


def languages(titles):
    """{English title: {language: title}} for the wanted languages"""
    out = collections.defaultdict(dict)
    for part in batches(titles):
        extra = {}
        for _ in range(10):
            data = api(host="en.wikipedia.org", action="query", prop="langlinks", lllimit=500, redirects=1, titles="|".join(part), **extra)
            for page in data.get("query", {}).get("pages", []):
                for link in page.get("langlinks", []):
                    if link["lang"] in LANGUAGES:
                        out[page["title"]][link["lang"]] = link["title"]
            extra = data.get("continue")
            if not extra:
                break
    return out


def main():
    archive, coverage, people, out, names_out = sys.argv[1:]
    gaps = json.load(open(coverage))["gaps"]
    drivers = {d["id"]: d for d in f1db(archive, "drivers")}
    by_name = {fold(d["name"]): i for i, d in drivers.items()} | {fold(d["fullName"]): i for i, d in drivers.items()}
    items = {}
    for r in json.load(open(people))["results"]["bindings"]:
        who = by_name.get(fold(r.get("itemLabel", {}).get("value", "")))
        if who:
            items[r["item"]["value"].rsplit("/", 1)[1]] = who
    known, wanted = {}, {}
    for part in batches(items):
        data = api(host="www.wikidata.org", action="wbgetentities", ids="|".join(part), props="labels|aliases|sitelinks|claims", languages="uk|en|it|fr|de|es")
        for q, e in data["entities"].items():
            born = next((c["mainsnak"]["datavalue"]["value"]["time"][1:11] for c in e.get("claims", {}).get("P569", []) if c["mainsnak"].get("datavalue")), None)
            d = drivers[items[q]]
            # the same name is not yet the same person: the year of birth decides
            if born and d["dateOfBirth"] and born[:4] != d["dateOfBirth"][:4]:
                continue
            claim = lambda p: [c["mainsnak"]["datavalue"]["value"] for c in e.get("claims", {}).get(p, []) if c["mainsnak"].get("datavalue")]
            known[d["id"]] = {"wikidata": q, "uk": e.get("labels", {}).get("uk", {}).get("value"), "ukwiki": e.get("sitelinks", {}).get("ukwiki", {}).get("title"), "aliases": sorted({a["value"] for v in e.get("aliases", {}).values() for a in v} | {v["value"] for k, v in e.get("labels", {}).items() if k != "uk"}),
                              "category": claim("P373")[:1], "images": claim("P18"), "sites": {k: e["sitelinks"][f"{k}wiki"]["title"] for k in LANGUAGES if f"{k}wiki" in e.get("sitelinks", {})}}
    json.dump(known, open(names_out, "w"), ensure_ascii=False, indent=1)
    need = [d["id"] for d in gaps["drivers_without_picture"] + gaps["drivers_without_portrait"]]
    files, musts = {}, {}
    exact = lambda words: "|".join(rf"\b{re.escape(fold(w))}\b" for w in words if len(fold(w)) > 5)

    def offer(name, subject, words):
        title = "File:" + name.replace("_", " ")
        if title not in files:
            files[title], musts[title] = subject, exact(words)

    for d in need:
        for name in known.get(d, {}).get("images", []):
            offer(name, {"type": "driver", "id": d}, [drivers[d]["lastName"]])
    for language in LANGUAGES:
        wanted = {known[d]["sites"][language]: d for d in need if language in known.get(d, {}).get("sites", {})}
        for title, names in used_files(f"{language}.wikipedia.org", wanted).items():
            d = wanted.get(title)
            for name in names if d else []:
                offer(name, {"type": "driver", "id": d}, [drivers[d]["name"], drivers[d]["lastName"], *known[d]["aliases"]])
    prix = {g["id"]: g["fullName"] for g in f1db(archive, "grands-prix")}
    empty = {(int(y), n) for y, v in gaps["races_without_picture"].items() for n in v if int(y) < 2003}
    races = {f"{r['year']} {prix[r['grandPrixId']]}": r for r in f1db(archive, "races") if (r["year"], prix[r["grandPrixId"]]) in empty}
    links = languages(races)
    for language in ("en", "it", "fr", "de", "es", "nl"):
        wanted = {t if language == "en" else links[t].get(language): t for t in races if language == "en" or language in links.get(t, {})}
        for title, names in used_files(f"{language}.wikipedia.org", wanted).items():
            r = races.get(wanted.get(title))
            for name in names if r else []:
                # only a picture of that very year may be a picture of that race
                offer(name, {"type": "race", "id": r["id"]}, [])
                if files["File:" + name.replace("_", " ")] == {"type": "race", "id": r["id"]}:
                    musts["File:" + name.replace("_", " ")] = str(r["year"])
    teams = {c["id"]: c["name"] for c in f1db(archive, "constructors")}
    wanted = {}
    for c in gaps["constructors_without_picture"]:
        for form in ("{}", "{} (racing team)", "{} (constructor)", "{} Racing", "{} (automobile)", "{} (racing car constructor)", "{} (Formula One)"):
            wanted[form.format(teams[c["id"]])] = c["id"]
    for title, names in used_files("en.wikipedia.org", wanted).items():
        for name in names if title in wanted else []:
            offer(name, {"type": "constructor", "id": wanted[title]}, [teams[wanted[title]] + " "] if len(teams[wanted[title]]) > 5 else [teams[wanted[title]] + "      "])
            musts["File:" + name.replace("_", " ")] = rf"\b{re.escape(fold(teams[wanted[title]]))}\b"
    titles = list(files)
    rows = [{"group": "article", "files": {t: files[t] for t in part}, "musts": {t: musts[t] for t in part if musts[t]}, "rare": True, "shuffle": 1} for part in batches(titles, 45)]
    json.dump(rows, open(out, "w"), ensure_ascii=False, indent=0)
    kinds = collections.Counter(s["type"] for s in files.values())
    print(len(known), "people on Wikidata,", sum(bool(k["uk"]) for k in known.values()), "with a Ukrainian name;", len(files), "files", dict(kinds), STATS)


if __name__ == "__main__":
    main()
