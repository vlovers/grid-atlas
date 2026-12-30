"""One resumable run from plan to contact sheets: metadata, automatic rules, previews, duplicates, sheets of 63.

Usage: python3 scripts/media_factory/harvest.py <plan.json> <pool.json> <sheet folder> [--known pool.json ...] [--minutes 600]
The pool is saved after every row; a second start continues where the first one stopped and never offers a file twice.
"""
import argparse
import collections
import fcntl
import json
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from collect import judge, named, walk
from common import ROOT, WORK, fetch

IMAGES = str(ROOT / "scripts/media_factory/images.mjs")


def close(a, b):
    return bin(int(a, 16) ^ int(b, 16)).count("1") <= 8


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("plan"), parser.add_argument("pool"), parser.add_argument("sheets"), parser.add_argument("--known", nargs="*", default=[]), parser.add_argument("--minutes", type=int, default=600)
    args = parser.parse_args()
    path, sheets, until = Path(args.pool), Path(args.sheets), time.time() + 60 * args.minutes
    sheets.mkdir(parents=True, exist_ok=True)
    guard = open(path.with_suffix(".lock"), "w")
    try:
        fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        raise SystemExit(f"another harvest is writing {path}") from None
    state = json.loads(path.read_text()) if path.exists() else {"done": [], "found": 0, "reasons": {}, "sheets": 0, "shown": 0, "files": []}
    known, prints = {r["title"] for r in state["files"]}, [r["hash"] for r in state["files"] if r.get("hash") and not r.get("out")]
    for name in args.known:
        for r in json.load(open(name))["files"]:
            known.add(r["title"])
            if r.get("hash"):
                prints.append(r["hash"])
    done, reasons = set(state["done"]), collections.Counter(state["reasons"])
    previews, fresh = WORK / "previews", WORK / "harvest-new"
    fresh.mkdir(exist_ok=True)

    def preview(record):
        target = previews / f"{record['sha1']}.jpg"
        if not target.exists():
            target.write_bytes(fetch_image(record["thumb_url"]))

    def fetch_image(url):
        return fetch(url, pace=.3, limit=3_000_000)

    def sheet(final=False):
        waiting = [i for i, r in enumerate(state["files"]) if not r.get("out") and i >= state["shown"]]
        while len(waiting) >= 63 or final and waiting:
            batch, waiting = waiting[:63], waiting[63:]
            jobs, picture = sheets / f"S{state['sheets']:03}.json", sheets / f"S{state['sheets']:03}.jpg"
            jobs.write_text(json.dumps([{"file": str(previews / f"{state['files'][i]['sha1']}.jpg"), "title": f"{i} {state['files'][i]['label']}"[:31], "lines": []} for i in batch]))
            subprocess.run(["node", IMAGES, "sheet", str(jobs), str(picture), "9", "200"], check=True, capture_output=True)
            state["sheets"], state["shown"] = state["sheets"] + 1, batch[-1] + 1

    with ThreadPoolExecutor(4) as workers:
        for row in json.load(open(args.plan)):
            key = json.dumps(row.get("files") or [row["subject"], row.get("search") or row["categories"]], sort_keys=True)
            if key in done or time.time() > until:
                continue
            pages, good = named(list(row["files"])) if "files" in row else walk(row), []
            state["found"] += len(pages)
            for page in pages:
                if page["title"][5:] in known:
                    reasons["already found"] += 1
                    continue
                # a file found in an article about a person must name that person itself
                record, reason = judge(page, {**row, "must": row["musts"].get(page["title"])} if "musts" in row else row)
                if not record:
                    reasons[reason] += 1
                    continue
                named_for = row.get("files", {}).get(page["title"])
                subject = named_for if isinstance(named_for, dict) else {"type": "driver", "id": named_for} if named_for else row.get("subject")
                if subject:
                    good.append({"group": row["group"], "subject": subject, "label": subject["id"] if subject["type"] != "race" or "files" in row else row["name"] if "name" in row else row["categories"][0].replace(" Grand Prix", ""), **record})
            good.sort(key=lambda r: -r["score"])
            series, chosen = collections.Counter(), []
            for record in good:
                mark = (record["creator"], re.sub(r"[\d\W_]+", "", record["title"])[:18])
                if "files" in row or series[mark] < row["series"] and len(chosen) < row["keep"]:
                    series[mark] += 1
                    chosen.append(record)
            reasons["below the best of the category"] += len(good) - len(chosen)
            list(workers.map(preview, chosen))
            for old in fresh.iterdir():
                old.unlink()
            for record in chosen:
                (fresh / f"{record['sha1']}.jpg").symlink_to(previews / f"{record['sha1']}.jpg")
            if chosen:
                subprocess.run(["node", IMAGES, "hash", str(fresh), str(WORK / "harvest-marks.json")], check=True, capture_output=True)
                marks = json.loads((WORK / "harvest-marks.json").read_text())
                for record in chosen:
                    mark = marks[f"{record['sha1']}.jpg"]
                    # the size of the original stays; the mark knows only the preview
                    record.update({k: v for k, v in mark.items() if k not in ("width", "height")})
                    bad = "unreadable" if "error" in mark else "flat or blurred" if mark["contrast"] < 18 or mark["sharpness"] < 25 else "duplicate" if any(close(mark["hash"], h) for h in prints) else None
                    if bad:
                        reasons[bad], record["out"] = reasons[bad] + 1, bad
                    else:
                        prints.append(mark["hash"])
                    known.add(record["title"])
                    state["files"].append(record)
            if not row.get("refused"):
                done.add(key)
            sheet()
            state |= {"done": sorted(done), "reasons": dict(reasons)}
            path.with_suffix(".tmp").write_text(json.dumps(state, ensure_ascii=False))
            path.with_suffix(".tmp").replace(path)
    sheet(final=True)
    path.write_text(json.dumps(state, ensure_ascii=False))
    print("finished:", len(done), "rows,", len(state["files"]), "files,", state["sheets"], "sheets")


if __name__ == "__main__":
    main()
