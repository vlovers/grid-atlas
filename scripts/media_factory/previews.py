"""Fetch the small preview of every kept file and drop near duplicates and unusable pictures.

Usage: python3 scripts/media_factory/previews.py <pool.json>
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from common import ROOT, STATS, WORK, fetch

path = sys.argv[1]
pool = json.load(open(path))
folder = WORK / "previews"
folder.mkdir(parents=True, exist_ok=True)


def one(record):
    target = folder / (record["sha1"] + ".jpg")
    if not target.exists():
        target.write_bytes(fetch(record["thumb_url"], limit=3_000_000))


with ThreadPoolExecutor(4) as workers:
    list(workers.map(one, pool["files"]))
subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "hash", str(folder), str(WORK / "hashes.json")], check=True)
marks = json.load(open(WORK / "hashes.json"))
kept, dropped = [], {"duplicate": 0, "unreadable": 0, "flat or blurred": 0}
for record in sorted(pool["files"], key=lambda r: -r["score"]):
    mark = marks[record["sha1"] + ".jpg"]
    if "error" in mark:
        dropped["unreadable"] += 1
    elif mark["contrast"] < 18 or mark["sharpness"] < 25:
        dropped["flat or blurred"] += 1
    elif any(bin(int(mark["hash"], 16) ^ int(other["hash"], 16)).count("1") <= 8 for other in kept):
        dropped["duplicate"] += 1
    else:
        kept.append({**record, **mark})
order = {record["sha1"]: n for n, record in enumerate(pool["files"])}
kept.sort(key=lambda r: order[r["sha1"]])
pool["files"], pool["report"]["pictures"] = kept, {"checked": len(order), "dropped": dropped, "http": STATS}
json.dump(pool, open(path, "w"), ensure_ascii=False, indent=1)
print(len(kept), dropped, STATS)
