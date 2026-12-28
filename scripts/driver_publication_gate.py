#!/usr/bin/env python3
"""OFF-BY-DEFAULT dry-run verification gate for driver biography revisions.

Proposal only (docs/editorial/DRIVER_PUBLICATION_GATE.md). This tool reads input files and prints a JSON
report on stdout. It writes NOTHING, never edits a dossier, review record, release file or database, and its
report always says `publication_authorized: false`: no driver becomes publishable through it. The existing
human-review path (scripts/editorial_review.py) is unchanged and remains the only active path.
"""
import argparse
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import sys

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.editorial_dossiers import iso_date, load_json, validate_dossier

GATE_ENABLED = False          # constant on purpose: enabling is an owner decision made in a separate PR
SCHEMA_VERSION = 1
GENESIS = "0" * 64
HEX64 = re.compile(r"[0-9a-f]{64}\Z")
AI_NAMES = re.compile(r"\b(claude|gpt|gemini|llm|ai|bot|model|assistant|copilot|automated|script)\b", re.I)

# Claims that need two independent supports (superlatives, firsts, onlys, records, causal language).
HISTORICAL = re.compile(
    r"\b(first|only|record|fastest|youngest|oldest|never|ever|greatest|best|worst|most|least|"
    r"because|due to|caused?|led to|resulted|result of|thanks to|owing to|consequence|"
    r"unique|unprecedented|legend\w*)\b"
    r"|(перш\w*|єдин\w*|рекорд\w*|найшвидш\w*|наймолодш\w*|найстарш\w*|ніколи|будь-коли|найкращ\w*|найгірш\w*|"
    r"найбільш\w*|через|внаслідок|спричин\w*|завдяки|унікальн\w*|безпрецедентн\w*)",
    re.I)
# Sensitive personal claims: AI/automated review alone can never clear these.
SENSITIVE = re.compile(
    r"\b(died|death|dead|killed|fatal\w*|accident|crash\w*|injur\w*|funeral|wife|husband|married|marriage|divorce\w*|"
    r"son|daughter|father|mother|brother|sister|family|health|illness|cancer|disease|hospital\w*|paralys\w*|"
    r"suicide|arrest\w*|convict\w*|lawsuit|sued|court|prison|legal|trial|doping|banned)\b"
    r"|(помер|смерт\w*|загинув\w*|загибел\w*|аварі\w*|травм\w*|пох[оу]рон\w*|дружин\w*|чоловік\w*|одружи\w*|розлуч\w*|"
    r"син\w*|доньк\w*|батьк\w*|мати|брат\w*|сестр\w*|сім'\w*|здоров'\w*|хвороб\w*|рак\w*|лікарн\w*|"
    r"арешт\w*|засуд\w*|позов\w*|суд\w*|в'язниц\w*|судов\w*|допінг\w*)",
    re.I)
NUMBER = re.compile(r"\d[\d.,  ]*\d|\d")
LATIN_NAME = re.compile(r"\b[A-Z][a-zA-Z'\-]{2,}\b")


class GateInputError(ValueError):
    pass


def canonical(value) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
                      allow_nan=False).encode("utf-8")


def revision_digest(en: dict, uk: dict, assertions: list) -> str:
    """sha256 over the exact revision: EN dossier + UK dossier (sources included) + F1DB assertions.

    Any edit to any claim, source, locator, gap or assertion changes the digest and invalidates the decision.
    """
    return hashlib.sha256(canonical({"en": en, "uk": uk, "assertions": assertions})).hexdigest()


def numbers(text: str) -> list[str]:
    return sorted(re.sub(r"[.,\s ]", "", n) for n in NUMBER.findall(text))


def revocation_line_hash(raw_line: str) -> str:
    return hashlib.sha256(raw_line.encode("utf-8")).hexdigest()


def format_revocation(*, driver_id, revision_sha256, action, actor, by, recorded_on, reason, prev_line=None) -> str:
    """Return one JSONL line (no newline) for an operator to append MANUALLY to the append-only log.

    This function does not write anything. `prev` chains each record to the previous raw line, so edits or
    deletions of earlier records are detectable. A revocation binds to one digest and is never reversible:
    republishing requires a new revision with a new digest and a fresh decision.
    """
    if action not in ("revoke", "withdraw"):
        raise GateInputError("action must be revoke or withdraw")
    record = {"schema_version": SCHEMA_VERSION, "driver_id": driver_id, "revision_sha256": revision_sha256,
              "action": action, "actor": actor, "by": by, "recorded_on": recorded_on, "reason": reason,
              "prev": revocation_line_hash(prev_line) if prev_line is not None else GENESIS}
    check_actor(record, "revocation")
    return json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def check_actor(entry: dict, label: str) -> None:
    """Actor labelling: `human` needs kind person and a named person; AI/scripts are always `automated`."""
    actor = entry.get("actor")
    if actor not in ("automated", "human"):
        raise GateInputError(f"{label}.actor: expected automated or human")
    if actor == "human":
        who = entry.get("by") or entry.get("reviewer")
        if entry.get("kind", "person") != "person" or not isinstance(who, str) or not who.strip() \
                or AI_NAMES.search(who):
            raise GateInputError(f"{label}: AI or script output must never be labelled human")


def parse_revocations(text: str) -> list[dict]:
    records, prev_raw = [], None
    for number, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        try:
            record = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise GateInputError(f"revocations line {number}: invalid JSON ({exc})")
        expected = revocation_line_hash(prev_raw) if prev_raw is not None else GENESIS
        if record.get("prev") != expected:
            raise GateInputError(f"revocations line {number}: broken append-only chain (record altered or removed)")
        for key in ("driver_id", "revision_sha256", "action", "actor", "by", "recorded_on", "reason"):
            if not isinstance(record.get(key), str) or not record[key].strip():
                raise GateInputError(f"revocations line {number}: {key} required")
        if record["action"] not in ("revoke", "withdraw") or not HEX64.match(record["revision_sha256"]):
            raise GateInputError(f"revocations line {number}: invalid action or digest")
        check_actor(record, f"revocations line {number}")
        records.append(record)
        prev_raw = raw
    return records


def claim_map(doc):
    return {c["claim_id"]: c for c in doc["claims"]}


def run_gate(en: dict, uk: dict, assertions: list, verification: dict, facts: dict, facts_sha256: str,
             revocations: list, driver_ids: set[str], as_of: dt.date) -> dict:
    blockers: list[str] = []
    notes: list[str] = []

    def block(message):
        blockers.append(message)

    digest = revision_digest(en, uk, assertions)
    # Structural validity of both dossiers (reuses the existing validator; they must stay unapproved drafts).
    for label, doc in (("en", en), ("uk", uk)):
        try:
            validate_dossier(doc, driver_ids, as_of)
        except ValueError as exc:
            block(f"dossier.{label}: invalid ({exc})")
    if en.get("driver_id") != uk.get("driver_id") or (en.get("locale"), uk.get("locale")) != ("en", "uk"):
        block("dossier: EN/UK driver_id or locale mismatch")
    driver_id = en.get("driver_id")
    en_claims, uk_claims = claim_map(en), claim_map(uk)

    # Decision binding.
    decision = verification.get("decision") or {}
    if verification.get("schema_version") != SCHEMA_VERSION:
        block("verification.schema_version: expected 1")
    if decision.get("revision_sha256") != digest or verification.get("revision_sha256") != digest:
        block(f"decision: stale or missing digest binding; current revision is {digest}")
    try:
        check_actor(decision, "decision")
        if decision.get("actor") != "automated" or decision.get("decision") != "automated_verified":
            block("decision: only actor=automated, decision=automated_verified is accepted by this gate")
    except GateInputError as exc:
        block(str(exc))
    if verification.get("driver_id") != driver_id:
        block("verification.driver_id does not match dossiers")
    try:
        if iso_date(verification.get("verified_on")) > as_of:
            block("verification.verified_on is in the future")
    except (ValueError, TypeError):
        block("verification.verified_on: invalid date")

    # Revocation / withdrawal: append-only, digest-bound, permanent for that digest.
    for record in revocations:
        if record["revision_sha256"] == digest and record["driver_id"] == driver_id:
            block(f"revoked: {record['action']} recorded {record['recorded_on']} by {record['actor']}:{record['by']}")

    # EN/UK parity.
    if set(en_claims) != set(uk_claims):
        block("parity: EN and UK claim ids differ")
    if {s["source_id"]: s["source_url"] for s in en.get("sources", [])} != \
            {s["source_id"]: s["source_url"] for s in uk.get("sources", [])}:
        block("parity: EN and UK source ids/urls differ")
    names_map = {n["claim_id"]: n for n in verification.get("names", [])}
    for cid in sorted(set(en_claims) & set(uk_claims)):
        a, b = en_claims[cid], uk_claims[cid]
        if sorted((e["source_id"], e["supports"]) for e in a["evidence"]) != \
                sorted((e["source_id"], e["supports"]) for e in b["evidence"]):
            block(f"parity.{cid}: evidence sources differ between EN and UK")
        if numbers(a["statement"]) != numbers(b["statement"]):
            block(f"parity.{cid}: numbers/dates differ between EN and UK")
        for latin in set(LATIN_NAME.findall(b["statement"])) - set(LATIN_NAME.findall(a["statement"])):
            block(f"parity.{cid}: Latin-script name '{latin}' appears only in UK")
        pair = names_map.get(cid)
        if pair:
            for name in pair.get("en", []):
                if name not in a["statement"]:
                    block(f"parity.{cid}: declared EN name '{name}' missing from EN text")
            for name in pair.get("uk", []):
                if name not in b["statement"]:
                    block(f"parity.{cid}: declared UK name '{name}' missing from UK text")
            if len(pair.get("en", [])) != len(pair.get("uk", [])):
                block(f"parity.{cid}: declared names not paired one-to-one")

    # F1DB reconciliation: pinned archive hash, re-execute every assertion; never trust recorded outcomes.
    f1db = verification.get("f1db") or {}
    if not HEX64.match(str(f1db.get("archive_sha256", ""))) or f1db.get("archive_sha256") != facts_sha256:
        block("f1db: pinned archive_sha256 missing or does not match the archive file used for re-execution")
    if facts.get("archive_sha256") not in (None, facts_sha256):
        block("f1db: archive self-declared hash disagrees with file bytes")
    recorded = {r.get("assertion_id"): r.get("passed") for r in f1db.get("results", [])}
    statistical = set()
    seen_assertions = set()
    for item in assertions:
        aid = item.get("assertion_id")
        if aid in seen_assertions:
            block(f"f1db.{aid}: duplicate assertion")
        seen_assertions.add(aid)
        statistical.add(item.get("claim_id"))
        if item.get("claim_id") not in en_claims:
            block(f"f1db.{aid}: unknown claim")
        row = (facts.get("drivers") or {}).get(item.get("driver_id"))
        observed = row.get(item.get("field")) if isinstance(row, dict) else None
        passed = row is not None and item.get("field") in row and observed == item.get("expected")
        if not passed:
            block(f"f1db.{aid}: re-executed assertion failed (expected {item.get('expected')!r}, observed {observed!r})")
        if recorded.get(aid) is not passed:
            block(f"f1db.{aid}: recorded result disagrees with re-execution")
    if set(recorded) - seen_assertions:
        block("f1db: recorded results for unknown assertions")

    # Independent source verification records.
    dossier_sources = {s["source_id"]: s for s in en.get("sources", [])}
    checks = {c.get("source_id"): c for c in verification.get("source_checks", [])}
    for sid, source in dossier_sources.items():
        check = checks.get(sid)
        if not check:
            block(f"sources.{sid}: no independent verification record")
            continue
        if check.get("fetch_status") != "ok" or check.get("http_status") != 200:
            block(f"sources.{sid}: unavailable ({check.get('fetch_status')}/{check.get('http_status')})")
        if not HEX64.match(str(check.get("content_sha256", ""))):
            block(f"sources.{sid}: content_sha256 missing")
        if check.get("source_url") != source["source_url"]:
            block(f"sources.{sid}: verified URL differs from dossier URL")
        try:
            if iso_date(check.get("fetched_on")) > as_of:
                block(f"sources.{sid}: fetched_on in the future")
        except (ValueError, TypeError):
            block(f"sources.{sid}: fetched_on invalid")
    group_of = {sid: s["independence_group"] for sid, s in dossier_sources.items()}

    # Source-to-claim support, historical-claim checks.
    contested = set()
    for cid, claim in en_claims.items():
        verdicts = {}
        for sid, check in checks.items():
            for entry in check.get("claims", []):
                if entry.get("claim_id") == cid:
                    verdicts[sid] = entry.get("verdict")
        cited = {e["source_id"] for e in claim["evidence"] if e["supports"]}
        if any(v == "contradicts" for v in verdicts.values()) or any(not e["supports"] for e in claim["evidence"]):
            contested.add(cid)
            block(f"claims.{cid}: contradicting source evidence; unresolved conflict")
        for sid in cited:
            if verdicts.get(sid) != "supports":
                block(f"claims.{cid}: cited source {sid} not verified as supporting (verdict {verdicts.get(sid)!r})")
        ok = {sid for sid in cited if verdicts.get(sid) == "supports" and checks.get(sid, {}).get("fetch_status") == "ok"}
        groups = {group_of[sid] for sid in ok}
        needed = 1 if cid in statistical else 2
        if len(groups) < needed:
            block(f"claims.{cid}: {len(groups)} independence group(s) verified, {needed} required")
        text = claim["statement"] + " " + uk_claims.get(cid, {}).get("statement", "")
        if HISTORICAL.search(text) and len(groups) < 2:
            block(f"claims.{cid}: superlative/first/only/record/causal claim lacks two independent supports")

    # Gaps: any recorded gap that is not resolved on a contested claim blocks; any open dossier gap is doubtful.
    for gap in verification.get("gaps", []):
        if gap.get("status") != "resolved" and (gap.get("claim_id") in contested or gap.get("kind") == "conflicting_sources"):
            block(f"gaps.{gap.get('claim_id')}: unresolved {gap.get('kind')} gap")
        elif gap.get("status") not in ("resolved", "accepted_non_contested"):
            block(f"gaps.{gap.get('claim_id')}: unresolved gap ({gap.get('kind')})")
    for label, doc in (("en", en), ("uk", uk)):
        for index, gap in enumerate(doc.get("gaps", [])):
            block(f"dossier.{label}.gaps[{index}]: open gap blocks (conservative): {gap}")

    # Reviewers and sensitive claims: automated/AI never clears them.
    reviews = verification.get("reviews", [])
    for index, review in enumerate(reviews):
        try:
            check_actor(review, f"reviews[{index}]")
        except GateInputError as exc:
            block(str(exc))
        if review.get("revision_sha256") != digest:
            block(f"reviews[{index}]: stale digest")
    human_cover = set()
    for review in reviews:
        if review.get("actor") == "human" and review.get("revision_sha256") == digest and review.get("kind") == "person":
            human_cover |= set(en_claims) if review.get("claim_ids") == "all" else set(review.get("claim_ids") or [])
    for cid in en_claims:
        if SENSITIVE.search(en_claims[cid]["statement"] + " " + uk_claims.get(cid, {}).get("statement", "")) \
                or en_claims[cid]["topic"] == "death":
            if cid not in human_cover:
                block(f"claims.{cid}: sensitive claim (death/accident/family/health/legal) has only AI/automated review")

    # Owner decision 2026-12-29: automation never replaces editorial approval or picture rights.
    if not any(r.get("actor") == "human" and r.get("kind") == "person" and r.get("decision") == "approved"
               and r.get("claim_ids") == "all" and r.get("revision_sha256") == digest for r in reviews):
        block("approval: no named person approved this exact EN and UK revision")
    media = verification.get("media")
    if not isinstance(media, list):
        block("media: list of pictures missing (an empty list states that there are none)")
    for index, item in enumerate(media if isinstance(media, list) else []):
        rights = item.get("rights_review") or {}
        try:
            check_actor(rights, f"media[{index}].rights_review")
        except GateInputError as exc:
            block(str(exc))
        if rights.get("actor") != "human" or rights.get("kind") != "person" or rights.get("decision") != "confirmed" \
                or not HEX64.match(str(item.get("sha256", ""))) or rights.get("sha256") != item.get("sha256"):
            block(f"media[{index}]: rights not confirmed by a named person for this exact file")

    if not en_claims:
        block("dossier: no claims")
    blockers = list(dict.fromkeys(blockers))
    return {
        "gate": "driver_publication_gate", "gate_enabled": GATE_ENABLED, "dry_run": True,
        "driver_id": driver_id, "revision_sha256": digest,
        "would_pass_if_enabled": not blockers, "publication_authorized": False,
        "blockers": blockers, "notes": notes,
        "decision_label": {"actor": decision.get("actor"), "ai_is_human": False},
        "files_written": [],
    }


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("en", "uk", "assertions", "verification", "facts"):
        p.add_argument(f"--{name}", type=Path, required=True)
    p.add_argument("--revocations", type=Path, help="append-only JSONL; read only")
    p.add_argument("--as-of", required=True, help="fixed YYYY-MM-DD; never the wall clock")
    p.add_argument("--require-pass", action="store_true", help="exit 1 when blockers exist")
    args = p.parse_args(argv)
    try:
        en, uk = load_json(args.en), load_json(args.uk)
        assertions, verification = load_json(args.assertions), load_json(args.verification)
        raw_facts = args.facts.read_bytes()
        facts = load_json(args.facts)
        revocations = parse_revocations(args.revocations.read_text(encoding="utf-8")) if args.revocations else []
        if not isinstance(assertions, list):
            raise GateInputError("assertions: expected array")
        report = run_gate(en, uk, assertions, verification, facts, hashlib.sha256(raw_facts).hexdigest(),
                          revocations, set(facts.get("drivers", {})), iso_date(args.as_of))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        p.exit(1, f"Driver publication gate failed closed: {exc}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.require_pass and blockers_exist(report):
        p.exit(1, "Blocked (dry run; nothing was written).\n")


def blockers_exist(report):
    return bool(report["blockers"])


if __name__ == "__main__":
    main()
