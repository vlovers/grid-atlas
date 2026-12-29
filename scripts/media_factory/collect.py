"""Walk the Commons categories of every subject of a plan and keep the files that pass the automatic rules.

Usage: python3 scripts/media_factory/collect.py <plan.json> <pool.json> [--per-subject 6]
The plan is a list of {"group", "subject": {"type", "id"}, "categories", "must"?, "years"?, "budget"?, "flat"?, "keep"?, "series"?}. With "flat" the
categories are exact and their subcategories are not walked. --known names earlier pools, whose files are not offered again. A rejected file keeps its reason,
so the share of rejected candidates is measured, not estimated. Passing here is NOT a rights approval.
"""
import argparse
import collections
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor

from common import STATS, WORK, api, fits, fold, licence, plain

AGENCY = re.compile(r"getty|motorsport ?images|\blat (images|photographic)|sutton images|\bxpb\b|shutterstock|alamy|corbis|\bafp\b|reuters|"
                    r"associated press|formula1\.com|pinterest|google images|schlegelmilch|ercole colombo|ferrari archive|ferrari\.com|wall?pa?per ?access|wallaper", re.I)
NOT_PHOTO = re.compile(r"\b(stamps?|logos?|drawings?|paintings?|statues?|sculptures?|busts?|graves?|plaques?|posters?|autographs?|signatures?|helmets?|"
                       r"maps?|diagrams?|scale models?|toys?|lego|murals?|wax|caricatures?|screenshots?|video games?|renderings?|"
                       r"trophy|trophies|flags?|coins?|banknotes?|memorials?|monuments?|street signs?|museum rooms?)\b", re.I)
FLAGGED = re.compile(r"watermark|deletion|copyright violation|missing (permission|source|evidence)|possibly unfree|ai-generated|ai generated|"
                     r"upscaled|low quality|blurred|disputed|license review needed|flickr review needed|unreviewed|colou?rized", re.I)
ARCHIVE = re.compile(r"nationaal archief|anefo|bundesarchiv|eth[- ]bibliothek|library of congress|national archives|biblioth[eè]que nationale|"
                     r"state library|stadsarchief|noord-hollands archief|regionaal archief|fortepan|national library|smithsonian|comet photo", re.I)


def evidence(info, categories, licence_name):
    """How strong the published proof of the licence is. It ranks the work of the human reviewer, it does not replace it."""
    text = " | ".join(categories)
    credit = " ".join(plain(info["extmetadata"].get(k, {}).get("value")) for k in ("Credit", "Artist", "Attribution"))
    if licence_name != "Public domain" and ARCHIVE.search(text + credit):
        return "A1", "released by the archive that holds the original"
    if re.search(r"VRT|OTRS", text):
        return "A2", "written permission recorded by the Wikimedia volunteer response team"
    if re.search(r"flickr", text + credit, re.I) and re.search(r"reviewed by|flickreviewr", text, re.I):
        return "A3", "licence on Flickr confirmed by a Commons review"
    if licence_name == "Public domain":
        return ("C1" if ARCHIVE.search(text + credit) else "C2"), "public-domain claim; the legal basis and the country need a human decision"
    if re.search(r"self-published work", text, re.I):
        year = re.search(r"(19|20)\d\d", plain(info["extmetadata"].get("DateTimeOriginal", {}).get("value")))
        old = year and int(year[0]) < 1995
        return ("B2" if old else "B1"), "uploader states own work" + (", old photograph: ask how it was made" if old else "")
    return "C3", "licence stated without a recorded review"


SKIP = re.compile(r"helmet|grave|monument|memorial|stamp|museum|statue|sculpture|signature|autograph|logo|video|street|trophy|merchandise|family|"
                  r"kart|rally|indianapolis|le mans|videos|audio|by country|award|map|building|hotel|station|concert|festival crowd", re.I)


WANTED = dict(prop="imageinfo|categories", iiprop="extmetadata|size|sha1|url|mime|timestamp|user", iiurlwidth=500,
              iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|Credit|Attribution|ImageDescription|DateTimeOriginal|Restrictions|Assessments|UsageTerms|ObjectName", cllimit=500)


def named(titles):
    """Metadata of up to 50 files known by name: one request instead of fifty."""
    pages, extra = {}, {}
    for _ in range(4):
        data = api(action="query", titles="|".join(titles), redirects=1, **WANTED, **extra)
        for page in data["query"]["pages"]:
            kept = pages.setdefault(page["title"], page)
            if kept is not page:
                kept["categories"] = kept.get("categories", []) + page.get("categories", [])
                kept["imageinfo"] = kept.get("imageinfo") or page.get("imageinfo")
        extra = data.get("continue")
        if not extra:
            break
    return list(pages.values())


def listing(category, flat=False):
    """(files with metadata, subcategories) of one category, up to 200 files. A flat listing asks for files only."""
    params = dict(action="query", generator="categorymembers", gcmtitle="Category:" + category, gcmtype="file" if flat else "file|subcat", gcmlimit=100 if flat else 50,
                  prop="imageinfo|categories", iiprop="extmetadata|size|sha1|url|mime|timestamp|user", iiurlwidth=500,
                  iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|Credit|Attribution|ImageDescription|DateTimeOriginal|Restrictions|Assessments|UsageTerms|ObjectName",
                  cllimit=500, redirects=1)
    pages, extra = {}, {}
    for _ in range(6):
        data = api(**params, **extra)
        for page in data.get("query", {}).get("pages", []):
            kept = pages.setdefault(page["title"], page)
            if kept is not page:
                kept["categories"] = kept.get("categories", []) + page.get("categories", [])
                if not kept.get("imageinfo"):
                    kept["imageinfo"] = page.get("imageinfo")
        extra = data.get("continue")
        if not extra or len(pages) > 200:
            break
    files = [p for t, p in pages.items() if t.startswith("File:")]
    return files, [t[9:] for t in pages if t.startswith("Category:")]


# a name alone also finds politicians and footballers: the page of the file must speak of racing as well
RACING = re.compile(r"\b(rac(e|es|er|ing|ecar)|grand prix|gran premio|gp|f1|f2|formula|formel|formule|indy\w*|indianapolis|renn\w*|cors[ae]|carrera|pilot[aei]?|piloti|coureurs?|autorenn\w*|autoraces?|"
                    r"scuderia|ferrari|maserati|cooper|lotus|brabham|brm|porsche|gordini|mclaren|nascar|le mans|circuit|autodromo|nurburgring|zandvoort|monza|silverstone|motorsport|automobil\w*|speedway|targa|mille miglia)\b")


def search(row):
    """Full-text search of file pages: names, categories and descriptions in every language. One request gives up to 40 files."""
    files = {}
    for words in row["search"]:
        extra = {}
        for _ in range(3):
            try:
                data = api(action="query", generator="search", gsrsearch=words, gsrnamespace=6, gsrlimit=40, **WANTED, **extra)
            except RuntimeError as error:
                if "cirrus" not in str(error):
                    raise
                # the row stays open, so that the next run asks again
                row["refused"] = True
                print("search refused:", words, flush=True)
                time.sleep(20)
                break
            for page in data.get("query", {}).get("pages", []):
                kept = files.setdefault(page["title"], page)
                if kept is not page:
                    kept["categories"] = kept.get("categories", []) + page.get("categories", [])
                    kept["imageinfo"] = kept.get("imageinfo") or page.get("imageinfo")
            # the next page of results is not wanted, only the missing metadata of this one
            extra = {k: v for k, v in data.get("continue", {}).items() if k != "gsroffset"}
            if set(extra) <= {"continue"}:
                break
    return list(files.values())


def walk(row):
    """The categories of a subject and, up to a limit, the subcategories closest to the wanted years."""
    if row.get("search"):
        return search(row)
    if row.get("flat"):
        files = {}
        for name in row["categories"]:
            files.update({p["title"]: p for p in listing(name, flat=True)[0]})
        return list(files.values())
    first, last = row.get("years") or (0, 0)
    budget, queue, seen, files = row.get("budget", 5), list(row["categories"]), set(), {}
    while queue and budget > 0:
        name = queue.pop(0)
        if name in seen:
            continue
        seen.add(name)
        budget -= 1
        found, below = listing(name)
        files.update({p["title"]: p for p in found})
        def rank(title):
            year = re.search(r"\b(19[0-9]\d|20[0-2]\d)\b", title)
            if year and first and not first <= int(year[0]) <= last:
                return 9
            return 0 if "by year" in title else 1 if year else 2
        queue = sorted((t for t in queue + below if not SKIP.search(t) and rank(t) < 9), key=rank)
    return list(files.values())


def judge(page, row):
    """(record, None) or (None, reason)."""
    if not page.get("imageinfo"):
        return None, "no metadata"
    info = page["imageinfo"][0]
    meta = info.get("extmetadata") or {}
    info["extmetadata"] = meta
    categories = [c["title"][9:] for c in page.get("categories", [])]
    title, text = page["title"][5:], " | ".join(categories)
    description = plain(meta.get("ImageDescription", {}).get("value"))
    credit = " ".join(plain(meta.get(k, {}).get("value")) for k in ("Credit", "Artist", "Attribution"))
    allowed = licence(meta)
    if not allowed:
        return None, "licence"
    if AGENCY.search(credit):
        return None, "agency"
    if FLAGGED.search(text):
        return None, "flagged on Commons"
    if NOT_PHOTO.search(title + " | " + text):
        return None, "not a photograph of the subject"
    if info["mime"] not in ("image/jpeg", "image/png", "image/tiff"):
        return None, "file type"
    width, height = info["width"], info["height"]
    if not fits("portrait" if row.get("rare") else "gallery", width, height):
        return None, "resolution"
    if not .4 <= width / height <= 2.6:
        return None, "shape"
    must = row.get("must")
    if must and not re.search(must, fold(f"{title} {description} {text}")):
        return None, "subject not named"
    if row.get("search") and not RACING.search(fold(f"{title} {description} {text}")):
        return None, "nothing about racing: a namesake"
    taken = plain(meta.get("DateTimeOriginal", {}).get("value"))
    found = re.search(r"\b(19[0-9]\d|20[0-2]\d)\b", taken) or re.search(r"\b(19[0-9]\d|20[0-2]\d)\b", title)
    year = int(found[0]) if found else None
    if row.get("years") and not (year and row["years"][0] <= year <= row["years"][1]):
        return None, "outside the years"
    tier, why = evidence(info, categories, allowed[0])
    score = {"A": 6, "B": 3, "C": 0}[tier[0]] + min(3, width * height / 3e6) + (1.5 if width > height else 0)
    score += 2 * bool(re.search(r"quality images|featured pictures|valued images", text, re.I)) - 2 * ("crop" in title.lower())
    return {"title": title, "page_url": info["descriptionurl"], "page_id": page["pageid"], "file_url": info["url"].split("?")[0], "thumb_url": info["thumburl"].split("?")[0],
            "sha1": info["sha1"], "mime": info["mime"], "width": width, "height": height, "bytes": info["size"], "uploaded": info["timestamp"], "uploader": info["user"],
            "licence": allowed[0], "licence_url": allowed[1], "creator": plain(meta.get("Artist", {}).get("value")), "credit": plain(meta.get("Credit", {}).get("value")),
            "attribution": plain(meta.get("Attribution", {}).get("value")), "restrictions": plain(meta.get("Restrictions", {}).get("value")),
            "taken": taken, "year": year, "description": description[:600], "categories": categories, "tier": tier, "tier_reason": why, "score": round(score, 2)}, None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("plan"), parser.add_argument("pool"), parser.add_argument("--per-subject", type=int, default=6), parser.add_argument("--known", nargs="*", default=[])
    args = parser.parse_args()
    plan, began = json.load(open(args.plan)), time.time()
    with ThreadPoolExecutor(3) as pool:
        found = list(pool.map(lambda row: walk(row), plan))
    seen, reasons, out, total = {"File:" + r["title"] for path in args.known for r in json.load(open(path))["files"]}, collections.Counter(), [], 0
    for row, pages in zip(plan, found):
        good = []
        for page in pages:
            total += 1
            if page["title"] in seen:
                reasons["already found"] += 1
                continue
            record, reason = judge(page, row)
            if record:
                good.append(record)
            else:
                reasons[reason] += 1
        good.sort(key=lambda r: -r["score"])
        # at most two pictures of one author's series, so that a sheet shows a choice
        series, chosen = collections.Counter(), []
        for record in good:
            mark = (record["creator"], re.sub(r"[\d\W_]+", "", record["title"])[:18])
            if series[mark] < row.get("series", 2) and len(chosen) < row.get("keep", args.per_subject):
                series[mark] += 1
                chosen.append(record)
        reasons["passed, below the best of the subject"] += len(good) - len(chosen)
        for record in chosen:
            seen.add("File:" + record["title"])
            out.append({"group": row["group"], "subject": row["subject"], **record})
        print(f"{row['group'][:4]} {row['subject']['id'][:28]:28} found {len(pages):3} good {len(good):3} kept {len(chosen)}")
    report = {"subjects": len(plan), "found": total, "kept": len(out), "reasons": dict(reasons.most_common()), "seconds": round(time.time() - began), "http": STATS}
    json.dump({"report": report, "files": out}, open(args.pool, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
