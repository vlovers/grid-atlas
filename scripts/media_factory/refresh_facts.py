"""Bring the career sentences of finished parts to a newer F1DB release. Only sentences that the factory wrote itself are replaced.

Usage: python3 scripts/media_factory/refresh_facts.py <old f1db.zip> <new f1db.zip> <part folder>...
A changed caption changes the fingerprint, so an earlier decision about that picture has to be made again. A second run changes nothing.
"""
import json
import sys
from pathlib import Path

from describe import Archive, Writer


def replacements(old, new, drivers):
    """{old sentence: new sentence} for the drivers whose numbers changed."""
    pairs = {}
    for driver in drivers:
        for locale in ("uk", "en"):
            before, after = old.career(driver, locale), new.career(driver, locale)
            if before != after:
                pairs.setdefault(driver, []).append((before, after))
    return pairs


def refresh(asset, entry, pairs):
    if entry.get("text") != "template":
        return False
    swaps, changed = [p for d in entry["links"].get("drivers", []) for p in pairs.get(d, [])] + [("Jr..", "Jr.")], False
    for holder in (asset["caption"], asset["historical_context"]):
        for key in ("uk", "en", "description"):
            text = holder.get(key)
            if not text:
                continue
            for before, after in swaps:
                text = text.replace(before, after)
            changed, holder[key] = changed or text != holder[key], text
    return changed


def main():
    old, new = (Writer(Archive(path, None)) for path in sys.argv[1:3])
    pairs, done = replacements(old, new, old.a.drivers), []
    for part in map(Path, sys.argv[3:]):
        path = part / "candidates.json"
        data, entries = json.loads(path.read_text()), {e["id"]: e for e in json.loads((part / "evidence.json").read_text())["entries"]}
        found = [a["id"] for a in data["assets"] if refresh(a, entries[a["id"]], pairs)]
        if found:
            path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
        done += found
    print(len(done), "captions changed")


if __name__ == "__main__":
    main()
