"""Synthetic fixtures only. The gate is off by default and never authorizes publication."""
import copy
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from scripts.driver_publication_gate import (
    GATE_ENABLED, GateInputError, format_revocation, parse_revocations, revision_digest, run_gate,
)

ROOT = Path(__file__).resolve().parents[1]
FX = ROOT / "tests/fixtures/driver_publication_gate"
AS_OF = dt.date(2026, 12, 15)
load = lambda n: json.loads((FX / n).read_text(encoding="utf-8"))


class Base(unittest.TestCase):
    def setUp(self):
        self.en, self.uk = load("en.json"), load("uk.json")
        self.assertions, self.ver = load("assertions.json"), load("verification.json")
        self.facts_bytes = (FX / "facts.json").read_bytes()
        self.facts = json.loads(self.facts_bytes)
        self.revocations = []

    def rebind(self):
        """Re-sign the (synthetic) automated decision for the mutated revision, as the verifier would."""
        d = revision_digest(self.en, self.uk, self.assertions)
        self.ver["revision_sha256"] = d
        self.ver["decision"]["revision_sha256"] = d
        for r in self.ver["reviews"]:
            r["revision_sha256"] = d
        return d

    def run_gate(self):
        return run_gate(self.en, self.uk, self.assertions, self.ver, self.facts,
                        hashlib.sha256(self.facts_bytes).hexdigest(), self.revocations, {"fixture-driver"}, AS_OF)

    def blocked(self, fragment):
        report = self.run_gate()
        self.assertFalse(report["would_pass_if_enabled"], report["blockers"])
        self.assertTrue(any(fragment in b for b in report["blockers"]), report["blockers"])
        self.assertFalse(report["publication_authorized"])


class GateTests(Base):
    def test_off_by_default_and_never_authorizes(self):
        self.assertIs(GATE_ENABLED, False)
        report = self.run_gate()
        self.assertEqual(report["blockers"], [])
        self.assertTrue(report["would_pass_if_enabled"])
        self.assertFalse(report["publication_authorized"])
        self.assertFalse(report["gate_enabled"])

    def test_edit_invalidates_decision(self):
        self.en["claims"][1]["statement"] += " Extra."
        self.blocked("stale or missing digest")

    def test_uk_edit_and_assertion_edit_invalidate(self):
        self.uk["claims"][0]["statement"] += " "
        self.blocked("stale or missing digest")

    def test_sources_edit_invalidates(self):
        self.en["sources"][0]["version"] = "Synthetic v2"
        self.blocked("stale or missing digest")

    def test_unavailable_source_blocks(self):
        self.ver["source_checks"][0]["fetch_status"] = "timeout"
        self.ver["source_checks"][0]["http_status"] = None
        self.blocked("unavailable")

    def test_missing_source_record_blocks(self):
        del self.ver["source_checks"][1]
        self.blocked("no independent verification record")

    def test_single_independence_group_blocks_nonstatistical(self):
        for s in self.en["sources"] + self.uk["sources"]:
            s["independence_group"] = "same"
        self.rebind()
        self.blocked("2 required")

    def test_contradiction_blocks(self):
        self.ver["source_checks"][1]["claims"][0]["verdict"] = "contradicts"
        self.blocked("contradicting")

    def test_unsupported_claim_blocks(self):
        self.ver["source_checks"][0]["claims"][1]["verdict"] = "unsupported"
        self.blocked("not verified as supporting")

    def test_historical_superlative_needs_two_supports(self):
        self.en["claims"][0]["statement"] = "Fixture Driver was the first from Exampleton, born in 1950."
        self.rebind()
        self.blocked("two independent supports")

    def test_f1db_assertion_reexecuted(self):
        self.facts["drivers"]["fixture-driver"]["birth_year"] = 1951
        self.facts_bytes = json.dumps(self.facts).encode()
        self.ver["f1db"]["archive_sha256"] = hashlib.sha256(self.facts_bytes).hexdigest()
        self.blocked("re-executed assertion failed")

    def test_recorded_f1db_result_cannot_lie(self):
        self.assertions[0]["expected"] = 1949
        self.rebind()
        self.ver["f1db"]["results"][0]["passed"] = True
        self.blocked("re-executed assertion failed")

    def test_f1db_pin_mismatch_blocks(self):
        self.ver["f1db"]["archive_sha256"] = "0" * 64
        self.blocked("pinned archive_sha256")

    def test_parity_numbers(self):
        self.uk["claims"][1]["statement"] = self.uk["claims"][1]["statement"].replace("3", "4")
        self.rebind()
        self.blocked("numbers/dates differ")

    def test_parity_claim_ids_and_sources(self):
        self.uk["claims"][1]["evidence"].pop()
        self.rebind()
        self.blocked("evidence sources differ")

    def test_parity_names(self):
        self.uk["claims"][0]["statement"] = self.uk["claims"][0]["statement"].replace("Екземплтоні", "Інше")
        self.rebind()
        self.blocked("declared UK name")

    def test_open_gap_blocks(self):
        self.en["gaps"] = ["Conflicting birth date in two sources"]
        self.rebind()
        self.blocked("open gap")

    def test_unresolved_conflicting_gap_blocks(self):
        self.ver["gaps"] = [{"claim_id": "fixture-driver-birth", "kind": "conflicting_sources", "status": "open"}]
        self.blocked("conflicting_sources")

    def test_sensitive_claim_ai_only_blocks_and_human_clears(self):
        self.en["claims"][1]["statement"] = "Fixture Driver won 3 titles before 1970; his father died in 1960."
        self.uk["claims"][1]["statement"] = "Фікстюр виграв 3 титули до 1970; його батько помер 1960 року."
        self.rebind()
        self.ver["reviews"] = [{"actor": "automated", "kind": "ai", "by": "synthetic-model", "claim_ids": "all",
                                "revision_sha256": self.rebind()}]
        self.blocked("sensitive claim")
        self.ver["reviews"].append({"actor": "human", "kind": "person", "by": "Fixture Editor",
                                    "claim_ids": ["fixture-driver-early"], "revision_sha256": self.rebind()})
        report = self.run_gate()
        self.assertFalse(any("sensitive" in b for b in report["blockers"]), report["blockers"])

    def test_unapproved_biography_never_passes(self):
        approved = self.ver["reviews"][0]
        for change in ({"actor": "automated", "kind": "ai"}, {"decision": "commented"}, {"claim_ids": ["fixture-driver-early"]},
                       {"revision_sha256": "0" * 64}):
            with self.subTest(change=change):
                self.ver["reviews"] = [{**approved, **change}]
                self.blocked("approval: no named person")
        self.ver["reviews"] = []
        self.blocked("approval: no named person")

    def test_picture_needs_rights_confirmed_by_a_person_for_the_same_file(self):
        del self.ver["media"]
        self.blocked("media: list of pictures missing")
        good = {"sha256": "a" * 64, "rights_review": {"actor": "human", "kind": "person", "by": "Fixture Editor",
                                                          "decision": "confirmed", "sha256": "a" * 64}}
        self.ver["media"] = [good]
        self.assertEqual(self.run_gate()["blockers"], [])
        for change in ({"sha256": "b" * 64}, {"rights_review": None},
                       {"rights_review": {**good["rights_review"], "actor": "automated", "kind": "ai"}},
                       {"rights_review": {**good["rights_review"], "by": "Claude"}}):
            with self.subTest(change=change):
                self.ver["media"] = [{**good, **change}]
                self.blocked("media[0]")

    def test_ai_labelled_human_rejected(self):
        self.ver["reviews"] = [{"actor": "human", "kind": "ai", "by": "Claude", "claim_ids": "all",
                                "revision_sha256": self.rebind()}]
        self.blocked("never be labelled human")

    def test_decision_must_be_automated_label(self):
        self.ver["decision"]["actor"] = "human"
        self.blocked("labelled human")

    def test_revocation_makes_revision_unpublishable(self):
        d = revision_digest(self.en, self.uk, self.assertions)
        line = format_revocation(driver_id="fixture-driver", revision_sha256=d, action="withdraw",
                                 actor="human", by="Fixture Editor", recorded_on="2026-12-14", reason="Synthetic test")
        self.revocations = parse_revocations(line + "\n")
        self.blocked("revoked")

    def test_revocation_of_old_digest_does_not_block_new_one(self):
        line = format_revocation(driver_id="fixture-driver", revision_sha256="a" * 64, action="revoke",
                                 actor="automated", by="synthetic-monitor", recorded_on="2026-12-14", reason="old")
        self.revocations = parse_revocations(line)
        self.assertEqual(self.run_gate()["blockers"], [])


class RevocationLogTests(unittest.TestCase):
    def mk(self, prev=None, **kw):
        base = dict(driver_id="d", revision_sha256="b" * 64, action="revoke", actor="human", by="Editor One",
                    recorded_on="2026-12-14", reason="r", prev_line=prev)
        base.update(kw)
        return format_revocation(**base)

    def test_chain_detects_tamper_and_removal(self):
        a = self.mk()
        b = self.mk(prev=a, reason="second")
        self.assertEqual(len(parse_revocations(a + "\n" + b + "\n")), 2)
        with self.assertRaises(GateInputError):
            parse_revocations(b + "\n")  # first record removed
        with self.assertRaises(GateInputError):
            parse_revocations(a.replace('"r"', '"edited"') + "\n" + b + "\n")

    def test_ai_cannot_be_human_actor(self):
        with self.assertRaises(GateInputError):
            self.mk(by="GPT assistant")

    def test_formatter_writes_nothing(self):
        before = sorted(p.name for p in Path(tempfile.gettempdir()).iterdir())
        self.mk()
        self.assertEqual(before, sorted(p.name for p in Path(tempfile.gettempdir()).iterdir()))


class CliTests(unittest.TestCase):
    def args(self, *extra):
        return [sys.executable, str(ROOT / "scripts/driver_publication_gate.py"),
                *(a for n in ("en", "uk", "assertions", "verification", "facts") for a in (f"--{n}", str(FX / f"{n}.json"))),
                "--revocations", str(FX / "revocations.jsonl"), "--as-of", "2026-12-15", *extra]

    def snapshot(self):
        return {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in ROOT.joinpath("tests/fixtures/driver_publication_gate").iterdir()}

    def test_dry_run_writes_nothing(self):
        before = self.snapshot()
        status = subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout
        out = subprocess.run(self.args("--require-pass"), cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stderr)
        report = json.loads(out.stdout)
        self.assertEqual(report["files_written"], [])
        self.assertFalse(report["publication_authorized"])
        self.assertEqual(before, self.snapshot())
        self.assertEqual(status, subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout)

    def test_fails_closed_on_garbage(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "x.json"
            bad.write_text("{not json")
            args = self.args()
            args[args.index("--en") + 1] = str(bad)
            out = subprocess.run(args, cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(out.returncode, 1)
        self.assertIn("failed closed", out.stderr)

    def test_no_output_option_exists(self):
        out = subprocess.run(self.args("--output", "x"), cwd=ROOT, capture_output=True, text=True)
        self.assertNotEqual(out.returncode, 0)


if __name__ == "__main__":
    unittest.main()
