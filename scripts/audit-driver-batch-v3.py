#!/usr/bin/env python3
"""Read-only validator for docs/editorial/drivers/<batch> dossiers (V3). Never approves or publishes."""
import argparse, datetime as dt, json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.editorial_dossiers import load_json, render_draft, validate_dossier, read_drivers
from scripts.audit_driver_biography_batch2 import checked_assertion, SHA
import zipfile


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", required=True)
    ap.add_argument("--archive", required=True)
    ap.add_argument("--checksums", required=True)
    a = ap.parse_args()
    batch = Path(a.batch)
    identities, digest = read_drivers(Path(a.archive), Path(a.checksums))
    assert digest == SHA, "unexpected archive digest"
    canonical = {r[0] for r in identities}
    tables = {}
    with zipfile.ZipFile(a.archive) as z:
        def rows(t):
            if t not in tables:
                tables[t] = json.loads(z.read(f"f1db-{t}.json"))
            return tables[t]
        ids = sorted({p.name.split(".")[0] for p in (batch / "dossiers").glob("*.json")})
        errors, n_claims, n_assert, urls = [], 0, 0, set()
        for i in ids:
            docs = {}
            for loc in ("en", "uk"):
                p = batch / "dossiers" / f"{i}.{loc}.json"
                if not p.exists():
                    errors.append(f"{i}: missing {loc}"); continue
                d = load_json(p); docs[loc] = d
                try:
                    validate_dossier(d, canonical, dt.date(2026, 12, 15))
                except Exception as e:
                    errors.append(f"{i}.{loc}: {e}")
                m = batch / "manuscripts" / f"{i}.{loc}.md"
                if not m.exists() or m.read_text(encoding="utf-8") != render_draft(d):
                    errors.append(f"{i}.{loc}: manuscript stale/missing")
                if d.get("status") != "needs_review" or d.get("publication_status") != "unpublished" or d.get("reviewer"):
                    errors.append(f"{i}.{loc}: false approval state")
                urls |= {s["source_url"] for s in d["sources"]}
            if len(docs) == 2:
                en, uk = docs["en"], docs["uk"]
                if [c["claim_id"] for c in en["claims"]] != [c["claim_id"] for c in uk["claims"]]:
                    errors.append(f"{i}: EN/UK claim ids differ")
                if en["sources"] != uk["sources"]:
                    errors.append(f"{i}: EN/UK sources differ")
                n_claims += len(en["claims"])
            ap_ = batch / "assertions" / f"{i}.json"
            if not ap_.exists():
                errors.append(f"{i}: no assertions"); continue
            for case in load_json(ap_)["assertions"]:
                try:
                    checked_assertion(case, rows(case["table"])); n_assert += 1
                except Exception as e:
                    errors.append(f"{i}: {e}")
    print(json.dumps({"drivers": len(ids), "claims": n_claims, "assertions_checked": n_assert,
                      "distinct_source_urls": len(urls), "errors": errors}, ensure_ascii=False))
    return 1 if errors else 0

if __name__ == "__main__":
    raise SystemExit(main())
