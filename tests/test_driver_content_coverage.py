import importlib.util, json, os, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "docs/editorial/releases/v3/driver-coverage.json"


class DriverCoverageReport(unittest.TestCase):
    def setUp(self):
        self.r = json.loads(REPORT.read_text(encoding="utf-8"))

    def test_counts_are_consistent(self):
        r = self.r
        self.assertEqual(r["driver_count"], 917)
        self.assertEqual(len(r["drivers"]), 917)
        self.assertEqual(sum(r["state_counts"].values()), 917)
        self.assertEqual(r["editorial_coverage_drivers"], 917 - r["state_counts"]["absent"])

    def test_nothing_is_claimed_published_without_approval(self):
        # No approved review sidecar exists; drafts must never count as published.
        approved = [p for p in (ROOT / "docs/editorial").rglob("*.review.json")
                    if json.loads(p.read_text(encoding="utf-8")).get("stage") == "approved"]
        if not approved:
            self.assertEqual(self.r["state_counts"]["published"], 0)

    def test_report_is_current_when_archive_available(self):
        archive = os.environ.get("F1DB_ARCHIVE")
        if not archive:
            self.skipTest("set F1DB_ARCHIVE to the pinned f1db-json-splitted.zip")
        spec = importlib.util.spec_from_file_location("cov", ROOT / "scripts/audit-driver-content-coverage.py")
        mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
        fresh = json.dumps(mod.build(archive), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
        self.assertEqual(fresh, REPORT.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
