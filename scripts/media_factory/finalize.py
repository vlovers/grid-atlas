"""Turn chosen files into registry candidates: check the facts, fetch and verify the originals, prepare web copies.

Usage: python3 scripts/media_factory/finalize.py <pool.json> <picks.json> <f1db.zip> <out folder> --inspected-on YYYY-MM-DD
A pick is {"sha1", "id", "subject", "kind", "year", "links": {"drivers", "constructors", "circuits", "races", "seasons"},
"alt": {"uk", "en"}, "caption": {"uk", "en"}, "focus": [x, y], "tobacco": true|false,
"brands": "tobacco names seen"?, "cover": {"fit": "wide"|"tall", "top": true|false}?, "seen": "what the picture shows and how that was checked"}.
Nothing here approves a picture: status stays "candidate", review stays null.
"""
import argparse
import hashlib
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

from common import ROOT, STATS, WORK, api, f1db, fetch

LICENCE_URLS = {"CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/"}
RENDITION = 1920
KINDS = {"driver": "drivers", "constructor": "constructors", "circuit": "circuits", "race": "races"}


def record_hash(row):
    return hashlib.sha256(json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def refine(tier, reason, text):
    """The file page knows more than the metadata: an archive's own template or a recorded review raises the level."""
    if tier == "C3" and re.search(r"\{\{\s*LABW\b", text) and re.search(r"Landesarchiv-bw-image|permlink", text):
        return "A1", "uploaded with the record number of the archive that holds the original (Landesarchiv Baden-Württemberg)"
    if tier == "C3" and re.search(r"\{\{\s*LicenseReview\s*\|[^}]*user\s*=\s*\w", text):
        return "A3", "licence at the publisher's page confirmed by a Commons reviewer"
    if re.search(r"\{\{\s*FinnaReview", text):
        return tier, "licence stated by the Finnish archive portal Finna; Commons has not reviewed it yet: open the archive page"
    if re.search(r"\{\{\s*Noord-Hollands Archief", text):
        return tier, "licence stated by the Noord-Hollands Archief template: open the archive page"
    return tier, reason


def author_requests(text):
    """Wishes of the author that go beyond the licence. They do not bind, but the owner should know them."""
    found = []
    if re.search(r"nicht ohne (?:\w+ )?(?:Abstimmung|Rücksprache|Absprache)[^\n]{0,40}(?:ver)?änder", text, re.I) or re.search(r"do not alter this image without", text, re.I):
        found.append("The author asks not to alter the picture without agreement: contact the author before cropping.")
    if re.search(r"\{\{\s*Retouched", text, re.I):
        found.append("The file page says the picture was retouched.")
    return found


def source_page(links):
    """The first link to an exact page: a bare site address proves nothing and the registry refuses it."""
    return next((u.replace("http://", "https://") for u in links if re.match(r"https?://[^/]+/.", u)), None)


class Facts:
    """Every link of a picture must exist in the pinned F1DB, and people and cars must have taken part in the linked race."""

    def __init__(self, archive):
        self.rows = {kind: {str(r["id"]): r for r in f1db(archive, name)} for kind, name in KINDS.items()}
        self.seasons = {str(r["year"]) for r in f1db(archive, "seasons")}
        self.present = {}
        for name in ("race-results", "qualifying-results", "pre-qualifying-results", "free-practice-1-results", "starting-grid-positions"):
            for r in f1db(archive, "races-" + name):
                entry = self.present.setdefault(str(r["raceId"]), (set(), set()))
                entry[0].add(r["driverId"]), entry[1].add(r["constructorId"])

    def problems(self, pick):
        links, found = pick["links"], []
        for kind, name in KINDS.items():
            found += [f"unknown {kind} {i}" for i in links.get(name, []) if str(i) not in self.rows[kind]]
        found += [f"unknown season {y}" for y in links.get("seasons", []) if str(y) not in self.seasons]
        if str(pick["subject"]["id"]) not in map(str, links.get(KINDS[pick["subject"]["type"]], [])):
            found.append("the main subject is missing in the links")
        for race in map(str, links.get("races", [])):
            row = self.rows["race"].get(race)
            if not row:
                continue
            drivers, constructors = self.present.get(race, (set(), set()))
            found += [f"{d} did not enter race {race}" for d in links.get("drivers", []) if d not in drivers]
            found += [f"{c} did not enter race {race}" for c in links.get("constructors", []) if c not in constructors]
            if links.get("circuits") and row["circuitId"] not in links["circuits"]:
                found.append(f"race {race} was held at {row['circuitId']}")
            if pick["year"] != row["year"]:
                found.append(f"race {race} belongs to {row['year']}")
        for d in links.get("drivers", []):
            born = self.rows["driver"].get(d, {}).get("dateOfBirth")
            if born and pick["year"] and pick["year"] < int(born[:4]):
                found.append(f"{d} was not born in {pick['year']}")
        if not isinstance(pick.get("tobacco"), bool):
            found.append("say whether tobacco branding is visible")
        for field in ("alt", "caption"):
            for locale in ("uk", "en"):
                text = pick[field].get(locale, "")
                if len(text) < 15:
                    found.append(f"{field}.{locale} is missing")
                if len(text) > 260:
                    found.append(f"{field}.{locale} is too long")
                if locale == "uk" and not re.search(r"[іїєґа-щьюя]", text, re.I):
                    found.append(f"{field}.uk is not Ukrainian")
        if pick.get("brands") and not pick.get("tobacco"):
            found.append("tobacco names without the tobacco mark")
        if pick.get("cover") and pick["cover"].get("fit") not in ("wide", "tall"):
            found.append("cover must be wide or tall")
        return found


def main():
    parser = argparse.ArgumentParser()
    for name in ("pool", "picks", "archive", "out"):
        parser.add_argument(name)
    parser.add_argument("--inspected-on", required=True)
    args = parser.parse_args()
    pool = {r["sha1"]: r for r in json.load(open(args.pool))["files"]}
    picks, facts = json.load(open(args.picks)), Facts(args.archive)
    bad = {p["id"]: facts.problems(p) for p in picks}
    bad = {k: v for k, v in bad.items() if v}
    if len({p["id"] for p in picks}) != len(picks) or len({p["sha1"] for p in picks}) != len(picks):
        bad["picks"] = ["an id or a file is used twice"]
    if bad:
        raise SystemExit(json.dumps(bad, ensure_ascii=False, indent=1))

    titles, live = ["File:" + pool[p["sha1"]]["title"] for p in picks], {}
    for i in range(0, len(titles), 25):
        data = api(action="query", prop="revisions|imageinfo", rvprop="ids|content", rvslots="main", iiprop="sha1|size", titles="|".join(titles[i:i + 25]))
        live.update({p["title"][5:]: p for p in data["query"]["pages"]})
    originals = WORK / "originals"
    originals.mkdir(parents=True, exist_ok=True)

    def picture(pick):
        """The original when it is on disk or small; otherwise the 1920 px copy that Commons itself makes.

        The server of originals gives a generic client about nine files in ten minutes. Full originals are needed only for approved pictures.
        """
        record = pool[pick["sha1"]]
        path = originals / f"{pick['sha1']}.{record['mime'].split('/')[1]}"
        if path.exists() or record["width"] <= RENDITION:
            body = path.read_bytes() if path.exists() else fetch(record["file_url"], pace=8, limit=80_000_000)
            if hashlib.sha1(body).hexdigest() != pick["sha1"]:
                raise ValueError(f"{record['title']}: downloaded bytes differ from the published SHA-1")
            path.write_bytes(body)
            return pick["sha1"], path, hashlib.sha256(body).hexdigest(), len(body)
        path = originals / f"{pick['sha1']}-{RENDITION}.jpg"
        if not path.exists():
            path.write_bytes(fetch(record["thumb_url"].replace("/500px-", f"/{RENDITION}px-"), pace=2))
        return pick["sha1"], path, None, None

    # small originals last: their long pauses must not hold back the quick copies
    queue = sorted(picks, key=lambda p: pool[p["sha1"]]["width"] <= RENDITION)
    with ThreadPoolExecutor(1) as workers:
        files = {sha: (path, digest, size) for sha, path, digest, size in workers.map(picture, queue)}
    tiffs = [p["sha1"] for p in picks if pool[p["sha1"]]["mime"] == "image/tiff" and files[p["sha1"]][1]]
    for sha in tiffs:
        # the registry knows no TIFF; PNG keeps every pixel
        source, target = files[sha][0], originals / f"{sha}.png"
        subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "png", str(source), str(target)], check=True)
        body = target.read_bytes()
        files[sha] = (target, hashlib.sha256(body).hexdigest(), len(body))
    # covers fill a wide screen, so their copies are larger
    jobs = [{"id": p["id"], "file": str(files[p["sha1"]][0]), "max": 2560 if p.get("cover") else 1600} for p in picks]
    (WORK / "web-jobs.json").write_text(json.dumps(jobs))
    subprocess.run(["node", str(ROOT / "scripts/media_factory/images.mjs"), "web", str(WORK / "web-jobs.json"), str(WORK / "web")], check=True)
    web = json.loads((WORK / "web" / "index.json").read_text())

    assets, evidence = [], []
    for pick in picks:
        r, page = pool[pick["sha1"]], live[pool[pick["sha1"]]["title"]]
        if page["imageinfo"][0]["sha1"] != pick["sha1"]:
            raise ValueError(f"{r['title']}: the file on Commons has changed since the search")
        text = page["revisions"][0]["slots"]["main"]["content"]
        tier, reason = refine(r["tier"], r["tier_reason"], text)
        templates = sorted({t.strip() for t in re.findall(r"\{\{\s*([^|{}\n]*(?:PD|CC|Cc|cc|self|Self|FlickrReview|Flickrreview|VRT|OTRS|Permission|Nationaal|Anefo|Bundesarchiv|Attribution|Personality|Trademark)[^|{}\n]*)", text)})
        source = re.search(r"\|\s*[Ss]ource\s*=\s*(.+?)(?=\n\s*\||\n\}\})", text, re.S)
        links = re.findall(r"https?://[^\s|\]}<>\"]+", source[1]) if source else []
        revision = page["revisions"][0]["revid"]
        creator = r["creator"] or r["credit"]
        licence_url = r["licence_url"] or LICENCE_URLS.get(r["licence"])
        assets.append({
            "id": pick["id"], "subject": {"type": pick["subject"]["type"], "id": str(pick["subject"]["id"])}, "kind": pick["kind"], "ai_generated": False,
            "historical_context": {"year": pick["year"], "description": pick["caption"]["en"], "source_url": r["page_url"]},
            "source_url": source_page(links) or r["page_url"], "file_page_url": r["page_url"], "creator": creator,
            "attribution": r["attribution"] or f"{creator} · {r['licence']} · Wikimedia Commons",
            "license": {"identifier": r["licence"], "url": licence_url, "restrictions": [x for x in (
                r["restrictions"], "Tobacco branding is visible: editorial candidate only; the owner decides on publication after a rights and legal check." if pick["tobacco"] else "", "Share-alike: a cropped or altered version stays under the same licence." if "SA" in r["licence"] else "",
                "The public-domain claim needs a human decision on its legal basis and country." if r["licence"] == "Public domain" else "", *author_requests(text)) if x]},
            "image": {"mime": "image/png" if pick["sha1"] in tiffs else r["mime"], "width": r["width"], "height": r["height"]}, "status": "candidate", "review": None,
            "delivery": {"local_path": None, "remote_url": None}, "source_revision": f"Commons page oldid={revision}; file SHA-1 {pick['sha1']}; file timestamp {r['uploaded']}",
            "inspected_on": args.inspected_on, "content_sha256": files[pick["sha1"]][1], "modifications": ("TIFF original converted to PNG without loss. " if pick["sha1"] in tiffs else "") + ("" if files[pick["sha1"]][1] else f"Made from the {RENDITION} px copy published by Commons; the original was not downloaded and its SHA-1 is the one Commons states. ") + f"Web copy: resized to at most {2560 if pick.get('cover') else 1600} px and saved as WebP. No retouching, no crop.",
            "rights_note": f"Evidence level {tier}: {reason}. Collected automatically; a human has not confirmed the rights yet.",
            "alt": pick["alt"], "caption": pick["caption"], "layout": None})
        evidence.append({"id": pick["id"], "links": pick["links"], "focus": pick["focus"], "identity_check": pick["seen"], "evidence_level": tier, "tobacco_branding": pick["tobacco"], "tobacco_names": pick.get("brands") or None, "cover": pick.get("cover"), "licence_templates": templates,
                         "source_links": links[:4], "original_bytes": files[pick["sha1"]][2], "commons_description": r["description"][:300], "web": web[pick["id"]]})
    from pathlib import Path
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    needed = sorted({(k, str(i)) for p in picks for k, name in KINDS.items() for i in p["links"].get(name, [])})
    subjects = [{"type": k, "id": i, "name": (row := facts.rows[k][i]).get("fullName") or row.get("name") or row.get("officialName"), "record_sha256": record_hash(row)} for k, i in needed]
    source = json.load(open(ROOT / "docs/media/pilot-identities.json"))["source"]
    for name, value in (("candidates", {"schema_version": 2, "lane": "candidates", "assets": assets}), ("evidence", {"schema_version": 1, "approval": "none", "entries": evidence}),
                        ("identities", {"source": source, "subjects": subjects, "layouts": []})):
        (out / f"{name}.json").write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n")
    print(len(assets), "candidates", STATS)


if __name__ == "__main__":
    main()
