"""What was decided after a look at a normal size, written into the finished parts: covers, frames, watermarks and the kind of every picture.

Usage: python3 scripts/media_factory/apply_review.py <f1db.zip> <cover-review.json> <part folder>...
A picture that lost its place among the recommended covers stays in the library. A second run changes nothing.
"""
import collections
import json
import re
import sys
from pathlib import Path

from common import ROOT
from describe import Archive, picture_type
from finalize import record_hash

SHOW = re.compile(r"музе|вистав|експон|museum|display|exhibit|show car|motor show", re.I)


def kind_of(asset, entry, archive):
    """The kind of a picture whose record was written by hand and has no mark of the viewer."""
    links, year = entry["links"], asset["historical_context"]["year"]
    text = " ".join([asset["caption"]["uk"], asset["caption"]["en"], asset["alt"]["en"]])
    title = re.sub(r"[-_]|%20", " ", asset["file_page_url"].rsplit("/", 1)[-1])
    named = archive.model.search(f"{text} {title}".lower())
    model = archive.models[named[1]] if named else None
    people, race = links.get("drivers", []), (links.get("races") or [None])[0]
    if asset["subject"]["type"] == "circuit" and not people and not race:
        view = "t"
    elif entry["roles"][0] == "portrait" or people and not links.get("constructors"):
        view = "p"
    else:
        view = "m" if SHOW.search(text) else "c"
    kind = picture_type(view, year, race, people, model, links.get("constructors", []), archive)
    return "modern_run" if kind == "after_career" and links.get("constructors") and view == "c" else kind


def portraits_to_drivers(assets, entries, identities, archive):
    """The pages of the site look for photographs by the subject only: a face filed under a race never reaches its driver."""
    links, have, moved = {e["id"]: e["links"].get("drivers", []) for e in entries}, {(s["type"], s["id"]) for s in identities["subjects"]}, 0
    for asset in assets:
        if asset["kind"] == "portrait" and asset["subject"]["type"] == "race" and len(links[asset["id"]]) == 1:
            driver = links[asset["id"]][0]
            asset["subject"], moved = {"type": "driver", "id": driver}, moved + 1
            if ("driver", driver) not in have:
                have.add(("driver", driver))
                row = archive.drivers[driver]
                identities["subjects"].append({"type": "driver", "id": driver, "name": row["fullName"], "record_sha256": record_hash(row)})
    return moved


def main():
    archive, review, parts = Archive(sys.argv[1], None), json.load(open(sys.argv[2])), [Path(p) for p in sys.argv[3:]]
    names = json.load(open(ROOT / "docs/media/media-factory/library-sources/uk-names.json"))
    unproven = set(names["drivers"]) - set(names["attested"])
    counted, missing = collections.Counter(), set(review["changes"])
    for part in parts:
        path = part / "evidence.json"
        records, known = json.loads((part / "candidates.json").read_text()), json.loads((part / "identities.json").read_text())
        data, assets = json.loads(path.read_text()), {a["id"]: a for a in records["assets"]}
        if portraits_to_drivers(records["assets"], data["entries"], known, archive):
            for name, value in (("candidates", records), ("identities", known)):
                (part / f"{name}.json").write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n")
        for entry in data["entries"]:
            entry.setdefault("picture", None)
            if not entry["picture"]:
                entry["picture"] = kind_of(assets[entry["id"]], entry, archive)
            # a transcription nobody has published yet waits for an editor
            entry["names_to_check"] = [d for d in entry["links"].get("drivers", []) if d in unproven] if entry.get("text") == "template" else []
            change = review["changes"].get(entry["id"])
            if change:
                missing.discard(entry["id"])
                entry["focus"] = change.get("focus", entry["focus"])
                entry["picture"] = change.get("picture", entry["picture"])
                if change.get("replica"):
                    entry["picture"] = "replica"
                if entry.get("cover") and change.get("top") is False:
                    entry["cover"]["top"] = False
                    entry["cover_note"] = change["reason"]
                    entry["roles"] = sorted(entry["roles"], key=lambda r: r == "hero")
                if change.get("hero") is False:
                    entry["cover"], entry["roles"] = None, [r for r in entry["roles"] if r != "hero"] or ["gallery"]
                    entry["cover_note"] = change["reason"]
            counted[entry["picture"]] += 1
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    print(dict(counted), "not found:", sorted(missing))


if __name__ == "__main__":
    main()
