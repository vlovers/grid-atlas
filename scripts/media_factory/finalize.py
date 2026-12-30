"""Turn chosen files into registry candidates: check the facts, fetch and verify the originals, prepare web copies.

Usage: python3 scripts/media_factory/finalize.py <pool.json> <picks.json> <f1db.zip> <out folder> --inspected-on YYYY-MM-DD
A pick is {"sha1", "id", "subject", "kind", "year", "links": {"drivers", "constructors", "circuits", "races", "seasons"},
"alt": {"uk", "en"}, "caption": {"uk", "en"}, "focus": [x, y], "tobacco": true|false,
"roles": "main role first" as a list of ROLES, "identity": "confirmed"|"unconfirmed", "brands": "tobacco names seen"?, "cover": {"fit": "wide"|"tall", "top": true|false}?, "seen": "what the picture shows and how that was checked"}.
--library names the finished parts, whose files and ids must not appear again.
--base takes a finished batch into the new one without touching its records; --base-marks adds {"id": {"roles", "identity"}} to it.
Nothing here approves a picture: status stays "candidate", review stays null.
"""
import argparse
import hashlib
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

from collect import AGENCY
from common import ROOT, STATS, WORK, api, f1db, fetch

LICENCE_URLS = {"CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/"}
# sizes that Commons keeps ready; any other size would have to be made for us
STEPS = (1920, 1280, 960, 500)
# hero: a large cover; portrait: a recognisable person; editorial: shows an event or tells a story; gallery: complements a set; thumbnail: reads at a small size
ROLES = ("portrait", "hero", "editorial", "gallery", "thumbnail")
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


def rendition(width):
    """The largest ready copy smaller than the original, or None when only the original is left."""
    return next((step for step in STEPS if step < width), None)


def separate_checks(tier, tobacco, identity, requests):
    """Questions a person must close one by one; such pictures never enter a group decision."""
    disputed = tier[0] == "C" or tier == "B2" or any("asks not to alter" in x for x in requests)
    return [name for name, needed in (("rights", disputed), ("identity", identity != "confirmed"), ("tobacco", tobacco)) if needed]


def role_problems(roles, cover, links):
    found = []
    if not roles or len(set(roles)) != len(roles) or not set(roles) <= set(ROLES):
        found.append("roles must be a list of known roles without repeats")
    if "hero" in roles and not cover:
        found.append("a hero needs a checked cover crop")
    if "portrait" in roles and not links.get("drivers"):
        found.append("a portrait needs a linked driver")
    return found


def barred_source(credit, links):
    """Agencies, official archives and copied web images stay out even when Commons calls them free."""
    return bool(AGENCY.search(" ".join([credit, *links])) or any(re.search(r"invisioncic|wallpaper|/wp-content/uploads/", u, re.I) for u in links))


def source_page(links):
    """The first link to an exact page: a bare site address proves nothing and the registry refuses it."""
    exact = (u.replace("http://", "https://").rstrip(".,;)'") for u in links)
    return next((u for u in exact if re.fullmatch(r"https://[\w-]+(\.[\w-]+)+/[^\s?#][^\s]*", u)), None)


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
        found += role_problems(pick.get("roles") or [], pick.get("cover"), links)
        if pick.get("identity") not in ("confirmed", "unconfirmed"):
            found.append("say whether the people are confirmed")
        if pick.get("cover") and pick["cover"].get("fit") not in ("wide", "tall"):
            found.append("cover must be wide or tall")
        return found


def main():
    parser = argparse.ArgumentParser()
    for name in ("pool", "picks", "archive", "out"):
        parser.add_argument(name)
    parser.add_argument("--inspected-on", required=True), parser.add_argument("--base"), parser.add_argument("--base-marks"), parser.add_argument("--library", nargs="*", default=[])
    args = parser.parse_args()
    pool = {r["sha1"]: r for r in json.load(open(args.pool))["files"]}
    picks, facts = json.load(open(args.picks)), Facts(args.archive)
    bad = {p["id"]: facts.problems(p) for p in picks}
    bad = {k: v for k, v in bad.items() if v}
    base = {name: json.load(open(f"{args.base}/{name}.json")) for name in ("candidates", "evidence", "identities")} if args.base else None
    marks = json.load(open(args.base_marks)) if args.base_marks else {}
    for folder in args.library:
        for a in json.load(open(f"{folder}/candidates.json"))["assets"]:
            sha = re.search(r"SHA-1 (\w+)", a["source_revision"])[1]
            for p in picks:
                if p["id"] == a["id"] or p["sha1"] == sha:
                    bad.setdefault(p["id"], []).append(f"already in {folder} as {a['id']}")
    if base:
        taken = {a["id"] for a in base["candidates"]["assets"]} | {re.search(r"SHA-1 (\w+)", a["source_revision"])[1] for a in base["candidates"]["assets"]}
        repeated = [p["id"] for p in picks if p["id"] in taken or p["sha1"] in taken]
        if repeated:
            bad["base"] = [f"already in the base batch: {i}" for i in repeated]
        for entry in base["evidence"]["entries"]:
            mark = marks.get(entry["id"], {})
            wrong = role_problems(mark.get("roles") or [], entry["cover"], entry["links"]) + ([] if mark.get("identity") in ("confirmed", "unconfirmed") else ["identity is not marked"])
            if wrong:
                bad[entry["id"]] = wrong
    if len({p["id"] for p in picks}) != len(picks) or len({p["sha1"] for p in picks}) != len(picks):
        bad["picks"] = ["an id or a file is used twice"]
    if bad:
        raise SystemExit(json.dumps(bad, ensure_ascii=False, indent=1))

    titles, live = ["File:" + pool[p["sha1"]]["title"] for p in picks if not pool[p["sha1"]].get("external")], {}
    for i in range(0, len(titles), 25):
        data = api(action="query", prop="revisions|imageinfo", rvprop="ids|content", rvslots="main", iiprop="sha1|size", titles="|".join(titles[i:i + 25]))
        live.update({p["title"][5:]: p for p in data["query"]["pages"]})
    originals = WORK / "originals"
    originals.mkdir(parents=True, exist_ok=True)

    def picture(pick):
        """The original when it is on disk or very small; otherwise the largest copy that Commons itself keeps.

        The server of originals gives a generic client about nine files in ten minutes. Full originals are needed only for approved pictures.
        """
        record = pool[pick["sha1"]]
        path = originals / f"{pick['sha1']}.{record['mime'].split('/')[1]}"
        step = rendition(record["width"])
        if path.exists() or not step:
            body = path.read_bytes() if path.exists() else fetch(record["file_url"], pace=8, limit=80_000_000)
            if hashlib.sha1(body).hexdigest() != pick["sha1"]:
                raise ValueError(f"{record['title']}: downloaded bytes differ from the published SHA-1")
            path.write_bytes(body)
            return pick["sha1"], path, hashlib.sha256(body).hexdigest(), len(body)
        path = originals / f"{pick['sha1']}-{step}.jpg"
        if not path.exists():
            seen = WORK / "previews" / f"{pick['sha1']}.jpg"
            path.write_bytes(seen.read_bytes() if step == 500 and seen.exists() else fetch(record["thumb_url"].replace("/500px-", f"/{step}px-"), pace=4))
        return pick["sha1"], path, None, None

    # small originals last: their long pauses must not hold back the quick copies
    queue = sorted(picks, key=lambda p: not rendition(pool[p["sha1"]]["width"]))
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
        r = pool[pick["sha1"]]
        # a picture from another index has no Commons page; its file on disk is the one the index names
        page = live[r["title"]] if not r.get("external") else {"imageinfo": [{"sha1": r["sha1"]}], "revisions": [{"revid": None, "slots": {"main": {"content": ""}}}]}
        if page["imageinfo"][0]["sha1"] != pick["sha1"]:
            raise ValueError(f"{r['title']}: the file on Commons has changed since the search")
        text = page["revisions"][0]["slots"]["main"]["content"]
        tier, reason = refine(r["tier"], r["tier_reason"], text)
        templates = sorted({t.strip() for t in re.findall(r"\{\{\s*([^|{}\n]*(?:PD|CC|Cc|cc|self|Self|FlickrReview|Flickrreview|VRT|OTRS|Permission|Nationaal|Anefo|Bundesarchiv|Attribution|Personality|Trademark)[^|{}\n]*)", text)})
        source = re.search(r"\|\s*[Ss]ource\s*=\s*(.+?)(?=\n\s*\||\n\}\})", text, re.S)
        links = re.findall(r"https?://[^\s|\]}<>\"]+", source[1]) if source else []
        if barred_source(f"{r['creator']} {r['credit']}", links):
            raise ValueError(f"{pick['id']}: the source is an agency, an official archive or a copied web image: {r['credit'][:120]}")
        if re.search(r"\{\{\s*Not-PD-US", text):
            raise ValueError(f"{pick['id']}: Commons says the picture is not free in the United States")
        revision = page["revisions"][0]["revid"]
        # an unnamed author stays unnamed; the uploader is not presented as the author
        creator = re.sub(r"^(.+?) \1$", r"\1", r["creator"] or r["credit"]) or None
        licence_url = r["licence_url"] or LICENCE_URLS.get(r["licence"])
        basis = next((t for t in templates if re.match(r"PD[ -]", t)), None)
        if not licence_url and basis and not base:
            # the page that states the claimed legal basis of the public domain
            licence_url = "https://commons.wikimedia.org/wiki/Template:" + re.sub(r"\s+", "_", basis.strip())
        assets.append({
            "id": pick["id"], "subject": {"type": pick["subject"]["type"], "id": str(pick["subject"]["id"])}, "kind": pick["kind"], "ai_generated": False,
            "historical_context": {"year": pick["year"], "description": pick["caption"]["en"], "source_url": r["page_url"]},
            "source_url": source_page(links) or r["page_url"], "file_page_url": r["page_url"], "creator": creator,
            "attribution": r["attribution"] or f"{creator or 'Author not named, uploaded by ' + r['uploader']} · {r['licence']} · Wikimedia Commons",
            "license": {"identifier": r["licence"], "url": licence_url, "restrictions": [x for x in (
                r["restrictions"], "Tobacco branding is visible: editorial candidate only; the owner decides on publication after a rights and legal check." if pick["tobacco"] else "", "Share-alike: a cropped or altered version stays under the same licence." if "SA" in r["licence"] else "",
                "The public-domain claim needs a human decision on its legal basis and country." if r["licence"] == "Public domain" else "", *author_requests(text)) if x]},
            "image": {"mime": "image/png" if pick["sha1"] in tiffs else "image/jpeg" if r["mime"] == "image/tiff" else r["mime"], "width": r["width"], "height": r["height"]}, "status": "candidate", "review": None,
            "delivery": {"local_path": None, "remote_url": None}, "source_revision": f"{r['index']}; file SHA-1 {pick['sha1']}" if r.get("external") else f"Commons page oldid={revision}; file SHA-1 {pick['sha1']}; file timestamp {r['uploaded']}",
            "inspected_on": args.inspected_on, "content_sha256": files[pick["sha1"]][1], "modifications": ("TIFF original converted to PNG without loss. " if pick["sha1"] in tiffs else "") + ("" if files[pick["sha1"]][1] else f"Made from the {rendition(r['width'])} px copy published by Commons; the original was not downloaded and its SHA-1 is the one Commons states. ") + f"Web copy: resized to at most {2560 if pick.get('cover') else 1600} px and saved as WebP. No retouching, no crop.",
            "rights_note": f"Evidence level {tier}: {reason}. Collected automatically; a human has not confirmed the rights yet.",
            "alt": pick["alt"], "caption": pick["caption"], "layout": None})
        requests = author_requests(text)
        evidence.append({"id": pick["id"], "roles": pick["roles"], "checks": separate_checks(tier, pick["tobacco"], pick["identity"], requests), "links": pick["links"], "focus": pick["focus"], "identity_check": pick["seen"], "evidence_level": tier, "tobacco_branding": pick["tobacco"], "tobacco_names": pick.get("brands") or None, "cover": pick.get("cover"), **({k: pick[k] for k in ("quality", "text", "picture") if k in pick}), "licence_templates": templates,
                         "source_links": links[:4], "original_bytes": files[pick["sha1"]][2], "commons_description": r["description"][:300], "web": web[pick["id"]]})
    from pathlib import Path
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    needed = sorted({(k, str(i)) for p in picks for k, name in KINDS.items() for i in p["links"].get(name, [])})
    subjects = [{"type": k, "id": i, "name": (row := facts.rows[k][i]).get("fullName") or row.get("name") or row.get("officialName"), "record_sha256": record_hash(row)} for k, i in needed]
    source = json.load(open(ROOT / "docs/media/pilot-identities.json"))["source"]
    if base:
        restrictions = {a["id"]: a["license"]["restrictions"] for a in base["candidates"]["assets"]}
        old = [{"id": e["id"], "roles": marks[e["id"]]["roles"], "checks": separate_checks(e["evidence_level"], e["tobacco_branding"], marks[e["id"]]["identity"], restrictions[e["id"]]), **{k: v for k, v in e.items() if k != "id"}}
               for e in base["evidence"]["entries"]]
        assets, evidence = base["candidates"]["assets"] + assets, old + evidence
        have = {(x["type"], x["id"]) for x in base["identities"]["subjects"]}
        subjects = sorted(base["identities"]["subjects"] + [x for x in subjects if (x["type"], x["id"]) not in have], key=lambda x: (x["type"], x["id"]))
    for name, value in (("candidates", {"schema_version": 2, "lane": "candidates", "assets": assets}), ("evidence", {"schema_version": 1, "approval": "none", "entries": evidence}),
                        ("identities", {"source": source, "subjects": subjects, "layouts": []})):
        (out / f"{name}.json").write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n")
    print(len(assets), "candidates", STATS)


if __name__ == "__main__":
    main()
