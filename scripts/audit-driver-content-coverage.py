#!/usr/bin/env python3
"""Reproducible, read-only driver editorial coverage audit (all F1DB drivers).

Usage: audit-driver-content-coverage.py --archive f1db-json-splitted.zip \
         [--output docs/editorial/releases/v3/driver-coverage.json] [--check]

Never approves, exports or publishes anything. A driver is "published" only if a
review sidecar with stage `approved` AND a dossier with publication_status
`published` exist; the repository currently has none, and this script will not
infer publication from drafts.
"""
import argparse, hashlib, json, sys, zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ED = ROOT / "docs/editorial"
PINNED_SHA = "0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8"
LOCALES = ("en", "uk")


def load_archive(path):
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != PINNED_SHA:
        raise SystemExit(f"archive digest {digest} != pinned {PINNED_SHA}")
    with zipfile.ZipFile(path) as z:
        def rd(n):
            return json.loads(z.read(n))
        return digest, rd("f1db-drivers.json"), rd("f1db-races-race-results.json"), rd("f1db-races.json")


def champion_ids(drivers):
    return {d["id"] for d in drivers if (d.get("totalChampionshipWins") or 0) > 0}


def tier_for(d, last_year):
    wins = d.get("totalRaceWins") or 0
    if (d.get("totalChampionshipWins") or 0) > 0:
        return 1, "world_champion"
    if wins >= 1:
        return 2, "race_winner"
    if (d.get("totalRaceStarts") or 0) >= 100:
        return 3, "100_plus_starts"
    if last_year.get(d["id"], 0) >= 2015 and (d.get("totalRaceStarts") or 0) > 0:
        return 3, "modern_driver"
    if (d.get("totalRaceStarts") or 0) > 0:
        return 4, "other_starter"
    return 5, "no_recorded_start"


def scan_dossiers():
    """driver_id -> locale -> {claims, sources, groups, status, sections, words, path}."""
    found = defaultdict(lambda: defaultdict(list))
    patterns = [ED.glob("dossiers/*.json"), ED.glob("biography-expansion-batch-2/dossiers/*.json"),
                ED.glob("pilots/*/*.dossier.json"), ED.glob("drivers/*/dossiers/*.json")]
    for gen in patterns:
        for p in sorted(gen):
            try:
                d = json.loads(p.read_text(encoding="utf-8"))
            except Exception:
                continue
            if not isinstance(d, dict) or "driver_id" not in d or "claims" not in d:
                continue
            rel = p.relative_to(ROOT).as_posix()
            srcs = d.get("sources", [])
            found[d["driver_id"]][d.get("locale")].append({
                "path": rel, "claims": len(d["claims"]), "sections": len(d.get("sections", [])),
                "sources": len({s["source_url"] for s in srcs}),
                "independence_groups": len({s.get("independence_group") for s in srcs}),
                "status": d.get("status"), "publication_status": d.get("publication_status")})
    return found


def scan_reviews():
    approved = set()
    for p in ED.rglob("*.review.json"):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        if isinstance(r, dict) and r.get("stage") == "approved":
            approved.add(p.relative_to(ROOT).as_posix())
    return approved


def scan_narratives():
    """driver_id -> {'en': n_chapters, 'uk': n_chapters} from narrative-chapter batches."""
    out = defaultdict(lambda: {"en": 0, "uk": 0})
    for p in sorted(ED.glob("batches/drivers-30-v1/narrative-chapters-v*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        for st in d.get("stories", []):
            for ch in st.get("chapters", []):
                for loc in LOCALES:
                    if ch.get(loc, {}).get("body"):
                        out[st["driver_id"]][loc] += 1
    return out


def scan_research_cards():
    out = {}
    for p in sorted(ED.glob("batches/drivers-30-v1/research/*.json")):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        out[p.stem] = len(d.get("claims", [])) if isinstance(d, dict) else 0
    return out


def scan_manuscripts():
    out = defaultdict(set)
    for p in ED.glob("biography-expansion-batch-2/manuscripts/*.md"):
        drv, loc = p.name[:-3].rsplit(".", 1)
        out[drv].add(loc)
    for p in ED.glob("drivers/*/manuscripts/*.md"):
        drv, loc = p.name[:-3].rsplit(".", 1)
        out[drv].add(loc)
    return out


def classify(rec, approved_paths):
    if rec["published_locales"] == list(LOCALES):
        return "published"
    full = [l for l in LOCALES if rec["dossiers"].get(l, {}).get("claims", 0) >= 6
            and rec["dossiers"][l]["sections"] >= 4]
    if len(full) == 2 and rec["manuscripts"] == list(LOCALES):
        return "ready_for_review"
    if rec["dossiers"] or rec["narrative_chapters"]["en"] or rec["narrative_chapters"]["uk"] or rec["research_card_claims"]:
        return "incomplete"
    return "absent"


def build(archive):
    digest, drivers, results, races = load_archive(archive)
    year = {r["id"]: r["year"] for r in races}
    last_year = {}
    for r in results:
        y = year.get(r["raceId"])
        if y:
            last_year[r["driverId"]] = max(last_year.get(r["driverId"], 0), y)
    dos, narr, cards, mans, appr = scan_dossiers(), scan_narratives(), scan_research_cards(), scan_manuscripts(), scan_reviews()
    rows = []
    for d in sorted(drivers, key=lambda x: x["id"]):
        i = d["id"]
        tier, reason = tier_for(d, last_year)
        loc = {}
        for l in LOCALES:
            cands = dos.get(i, {}).get(l, [])
            if cands:
                best = max(cands, key=lambda c: c["claims"])
                loc[l] = best
        rec = {"driver_id": i, "name": d["name"], "tier": tier, "tier_reason": reason,
               "championships": d.get("totalChampionshipWins") or 0, "wins": d.get("totalRaceWins") or 0,
               "starts": d.get("totalRaceStarts") or 0, "last_season": last_year.get(i),
               "dossiers": loc, "manuscripts": sorted(mans.get(i, [])),
               "narrative_chapters": dict(narr.get(i, {"en": 0, "uk": 0})),
               "research_card_claims": cards.get(i, 0),
               "published_locales": [l for l in LOCALES if loc.get(l, {}).get("publication_status") == "published"
                                      and any(a.endswith(f"{i}.{l}.review.json") or a.endswith(f"/{l}.review.json") for a in appr)]}
        rec["state"] = classify(rec, appr)
        rows.append(rec)
    counts = defaultdict(int)
    for r in rows:
        counts[r["state"]] += 1
    editorial_cover = sum(1 for r in rows if r["state"] != "absent")
    return {"schema_version": 1, "archive_sha256": digest, "driver_count": len(rows),
            "state_counts": {k: counts.get(k, 0) for k in ("published", "ready_for_review", "incomplete", "absent")},
            "editorial_coverage_drivers": editorial_cover,
            "tier_counts": {str(t): sum(1 for r in rows if r["tier"] == t) for t in range(1, 6)},
            "total_distinct_dossier_sources": sum(l["sources"] for r in rows for l in r["dossiers"].values()),
            "drivers": rows}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--archive", required=True)
    ap.add_argument("--output")
    ap.add_argument("--check", action="store_true", help="fail if --output is stale")
    a = ap.parse_args()
    report = build(a.archive)
    text = json.dumps(report, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if a.output:
        out = Path(a.output)
        if a.check:
            if not out.exists() or out.read_text(encoding="utf-8") != text:
                print("coverage report is stale", file=sys.stderr)
                return 1
        else:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(text, encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("driver_count", "state_counts", "editorial_coverage_drivers", "tier_counts")}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
