"""Fetch the originals of approved pictures. Each file is accepted only when it is the very file that was inspected (SHA-1).

Usage: python3 scripts/media_factory/originals.py <jobs.json> <folder> [--cache <folder with earlier downloads>] [--pace seconds]
jobs.json: [{"id", "page", "sha1", "mime"}], written by pipeline.mjs. The run can be stopped and repeated: finished files are kept.
Commons gives a client without a name about 9 originals in 10 minutes, hence the pace. It is not to be worked around.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote

from common import fetch

SUFFIX = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/tiff": "tif"}
FILES = "https://upload.wikimedia.org/wikipedia/commons"


def address(page, base=FILES):
    """The original behind a file page of Commons; None for other sources."""
    if not page.startswith("https://commons.wikimedia.org/wiki/File:"):
        return None
    name = unquote(page.split("/wiki/File:", 1)[1]).replace(" ", "_")
    digest = hashlib.md5(name.encode()).hexdigest()
    return f"{base}/{digest[0]}/{digest[:2]}/{quote(name, safe='()!,;:@$*')}"


def collect(jobs, folder, cache=None, get=fetch, pace=70):
    folder.mkdir(parents=True, exist_ok=True)
    index_file = folder / "index.json"
    index = json.loads(index_file.read_text()) if index_file.exists() else {}
    problems = {}
    for job in jobs:
        target = folder / f"{job['id']}.{SUFFIX[job['mime']]}"
        if target.exists() and hashlib.sha1(target.read_bytes()).hexdigest() == job["sha1"]:
            if job["id"] in index:
                continue
        url, body = address(job["page"]), target.read_bytes() if target.exists() else None
        if body is None or hashlib.sha1(body).hexdigest() != job["sha1"]:
            kept = next((p for p in sorted(cache.glob(f"{job['sha1']}.*"))), None) if cache else None
            body = kept.read_bytes() if kept else None
        if body is None or hashlib.sha1(body).hexdigest() != job["sha1"]:
            if not url:
                problems[job["id"]] = "the source is not Commons: put the original into the cache folder by hand"
                continue
            try:
                body = get(url, pace=pace)
            except (HTTPError, URLError, TimeoutError, ValueError) as error:
                problems[job["id"]] = f"not received: {error}"
                continue
        if hashlib.sha1(body).hexdigest() != job["sha1"]:
            problems[job["id"]] = "the file at the source is not the one that was inspected: inspect and approve it again"
            continue
        part = target.with_suffix(".part")
        part.write_bytes(body)
        part.replace(target)
        target.chmod(0o444)
        index[job["id"]] = {"file": target.name, "source": url or job["page"], "sha1": job["sha1"], "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}
        index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    (folder / "problems.json").write_text(json.dumps(problems, ensure_ascii=False, indent=1) + "\n")
    return index, problems


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("jobs", type=Path)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--pace", type=float, default=70)
    args = parser.parse_args()
    wanted = json.loads(args.jobs.read_text())
    done, bad = collect(wanted, args.folder, args.cache, pace=args.pace)
    print(sum(j["id"] in done for j in wanted), "originals of", len(wanted), "problems:", bad or "none")
