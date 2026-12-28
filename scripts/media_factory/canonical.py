"""One picture, one record: repeated files are folded into the canonical record.

Usage: python3 scripts/media_factory/canonical.py <duplicates.json> <folder with web copies> <part folder>...
duplicates.json: [{"keep": id, "drop": id, "relation": "crop"|"same frame", "why": text}], decided after both pictures were looked at.
The canonical record receives every link of the dropped one. A crop made on Commons becomes a frame of the full picture ("crops"), so a portrait of a
person inside a group is not lost and not published twice. A second run changes nothing.
"""
import json
import subprocess
import sys
from pathlib import Path

from common import ROOT, WORK

BOX = """import {cropMatch} from '%s/scripts/media_factory/dedupe.mjs';import {createRequire} from 'node:module';import path from 'node:path';
const sharp=createRequire(createRequire(path.join('%s','apps/web/package.json')).resolve('next'))('sharp');
const load=async f=>{const {data,info}=await sharp(f).greyscale().resize(160,160,{fit:'inside'}).raw().toBuffer({resolveWithObject:true});return {px:data,w:info.width,h:info.height,ratio:info.width/info.height}};
console.log(JSON.stringify(cropMatch(await load(process.argv[2]),await load(process.argv[3]),Array.from({length:45},(_,i)=>0.96*0.96**i),16)));"""


def place(web, keep, drop):
    """Where the crop sits in the full frame: [left, top, width, height] as shares of the frame."""
    script = WORK / "crop-box.mjs"
    script.write_text(BOX % (ROOT, ROOT))
    out = subprocess.run(["node", str(script), str(web / f"{keep}.webp"), str(web / f"{drop}.webp")], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def fold_in(kept, dropped, dropped_asset, rule, found):
    for kind, ids in dropped["links"].items():
        kept["links"][kind] = kept["links"].get(kind, []) + [i for i in ids if i not in kept["links"].get(kind, [])]
    entry = {"relation": rule["relation"], "id": rule["drop"], "file_page_url": dropped_asset["file_page_url"], "source_revision": dropped_asset["source_revision"], "why": rule["why"]}
    if rule["relation"] == "crop":
        # a crop only narrows the frame: the place is found by the program, the person by the record of the crop
        entry |= {"box": found["box"], "match": found["score"], "roles": dropped["roles"], "drivers": dropped["links"].get("drivers", [])}
        if "portrait" in dropped["roles"] and "portrait" not in kept["roles"]:
            kept["roles"].append("portrait")
    kept.setdefault("folded", []).append(entry)
    kept["checks"] = sorted(set(kept["checks"]) | set(dropped["checks"]) - {"rights"} if rule["relation"] == "crop" else set(kept["checks"]))
    kept["tobacco_branding"] = kept["tobacco_branding"] or dropped["tobacco_branding"]


def main():
    rules, web, parts = json.load(open(sys.argv[1])), Path(sys.argv[2]), [Path(p) for p in sys.argv[3:]]
    data = {p: {n: json.loads((p / f"{n}.json").read_text()) for n in ("candidates", "evidence")} for p in parts}
    where = {a["id"]: p for p in parts for a in data[p]["candidates"]["assets"]}
    entry = lambda i: next(e for e in data[where[i]]["evidence"]["entries"] if e["id"] == i)
    asset = lambda i: next(a for a in data[where[i]]["candidates"]["assets"] if a["id"] == i)
    changed = 0
    for rule in rules:
        if rule["keep"] not in where:
            if rule["drop"] in where:
                print("waits for its full picture:", rule["drop"])
            continue
        if rule["drop"] not in where:
            continue
        found = place(web, rule["keep"], rule["drop"]) if rule["relation"] == "crop" else None
        fold_in(entry(rule["keep"]), entry(rule["drop"]), asset(rule["drop"]), rule, found)
        part = data[where[rule["drop"]]]
        part["candidates"]["assets"] = [a for a in part["candidates"]["assets"] if a["id"] != rule["drop"]]
        part["evidence"]["entries"] = [e for e in part["evidence"]["entries"] if e["id"] != rule["drop"]]
        changed += 1
        print(rule["drop"], "->", rule["keep"], found or "")
    for p, files in data.items():
        for name, content in files.items():
            text = json.dumps(content, ensure_ascii=False, indent=1) + "\n"
            if changed and json.loads((p / f"{name}.json").read_text()) != content:
                (p / f"{name}.json").write_text(text)
    print(changed, "records folded;", sum(len(d["candidates"]["assets"]) for d in data.values()), "remain")


if __name__ == "__main__":
    main()
