"""Pictures from outside Wikimedia Commons: records of the Openverse index and of the Swedish heritage service K-samsök.

Usage: python3 scripts/media_factory/external.py <out pool.json> <f1db.zip> --openverse answer.json ... [--heritage items.json] [--known pool.json ...]
The licence is the one the index states. The page of the author is not opened by this program, so every record stays on a separate rights check.
Openverse gives an anonymous client ten searches a day; the answers are saved and never asked for twice.
"""
import argparse
import hashlib
import json
import re
import subprocess

from collect import AGENCY
from common import ROOT, WORK, f1db, fetch, fold

NAMES = {"by": "CC BY", "by-sa": "CC BY-SA", "cc0": "CC0", "pdm": "Public domain"}


def openverse(row):
    """One search result as a pool record, or None when the rules of the library refuse it."""
    if row["license"] not in NAMES or row["source"] == "wikimedia" or max(row["width"] or 0, row["height"] or 0) < 1000 or min(row["width"] or 0, row["height"] or 0) < 550:
        return None
    if AGENCY.search(f"{row['creator']} {row['title']}"):
        return None
    version = row["license_version"]
    licence = {"cc0": "CC0 1.0", "pdm": "Public domain"}.get(row["license"], f"{NAMES[row['license']]} {version}")
    return {"title": row["title"], "page_url": row["foreign_landing_url"], "file_url": row["url"], "licence": licence, "licence_url": row["license_url"], "creator": row["creator"],
            "index": f"Openverse record {row['id']}", "index_name": "Openverse", "provider": row["source"], "description": ""}


def events(title, races):
    found = re.search(r"\b((?:19|20)\d\d)\b(.{0,25}?)\b([A-Z][a-z]+) (?:GP|Grand Prix)", title) or None
    name = f"{found[1]} {found[3]} Grand Prix" if found else None
    return [name] if name in races else []


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out"), parser.add_argument("archive"), parser.add_argument("--openverse", nargs="*", default=[]), parser.add_argument("--heritage"), parser.add_argument("--known", nargs="*", default=[])
    args = parser.parse_args()
    prix = {g["id"]: g["fullName"] for g in f1db(args.archive, "grands-prix")}
    races = {f"{r['year']} {prix[r['grandPrixId']]}" for r in f1db(args.archive, "races")}
    people = {fold(d["name"]): d for d in f1db(args.archive, "drivers")}
    rows = [r for path in args.openverse for r in (openverse(x) for x in json.load(open(path)).get("results", [])) if r]
    rows += json.load(open(args.heritage)) if args.heritage else []
    prints = [r["hash"] for path in args.known for r in json.load(open(path))["files"] if r.get("hash")]
    folder, fresh = WORK / "originals", WORK / "external-new"
    fresh.mkdir(exist_ok=True)
    out, seen = [], set()
    for r in rows:
        words = fold(r["title"])
        drivers = [d for name, d in people.items() if re.search(rf"\b{re.escape(name)}\b", words)]
        if r["page_url"] in seen or not (drivers or r.get("subject")):
            continue
        seen.add(r["page_url"])
        cached = WORK / "external" / (hashlib.sha256(r["file_url"].encode()).hexdigest()[:24] + ".jpg")
        cached.parent.mkdir(exist_ok=True)
        if not cached.exists():
            cached.write_bytes(fetch(r["file_url"], pace=1, limit=20_000_000, tries=3))
        body = cached.read_bytes()
        sha = hashlib.sha1(body).hexdigest()
        (folder / f"{sha}.jpeg").write_bytes(body), (WORK / "previews" / f"{sha}.jpg").write_bytes(body), (fresh / f"{sha}.jpg").write_bytes(body)
        year = re.search(r"\b(19[5-9]\d|20[0-2]\d)\b", r["title"])
        out.append({"external": True, "group": "driver", "subject": r.get("subject") or {"type": "driver", "id": drivers[0]["id"]}, "label": (drivers[0]["id"] if drivers else r["subject"]["id"]), "sha1": sha, "mime": "image/jpeg", "thumb_url": r["file_url"], "bytes": len(body),
                    "uploaded": "", "uploader": r["creator"] or r["provider"], "credit": r["index"], "attribution": f"{r['creator'] or 'Author not named'} · {r['licence']} · {r['provider']}, via {r['index_name']}", "restrictions": "", "taken": r.get("taken", ""), "year": int(year[0]) if year else None,
                    "categories": [d["name"] for d in drivers] + events(r["title"], races), "tier": "C3", "tier_reason": f"licence stated by {r['index_name']}; open the page of the source and confirm that it still states the same licence", "score": 0, **r})
    subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "hash", str(fresh), str(WORK / "external-marks.json")], check=True, capture_output=True)
    marks, kept = json.loads((WORK / "external-marks.json").read_text()), []
    for r in out:
        mark = marks[f"{r['sha1']}.jpg"]
        if "error" in mark or any(bin(int(mark["hash"], 16) ^ int(h, 16)).count("1") <= 8 for h in prints):
            continue
        prints.append(mark["hash"])
        kept.append({**r, **mark, "width": mark["width"], "height": mark["height"]})
    json.dump({"files": kept}, open(args.out, "w"), ensure_ascii=False, indent=1)
    print(len(rows), "records,", len(out), "with a known person,", len(kept), "new")


if __name__ == "__main__":
    main()
