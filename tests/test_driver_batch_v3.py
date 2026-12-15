import json, os, subprocess, sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BATCH = ROOT / "docs/editorial/drivers/v3-batch-01"


class DriverBatchV3(unittest.TestCase):
    def test_unpublished_and_paired(self):
        ids = sorted({p.name.split(".")[0] for p in (BATCH / "dossiers").glob("*.json")})
        self.assertGreaterEqual(len(ids), 9)
        for i in ids:
            en = json.loads((BATCH / f"dossiers/{i}.en.json").read_text(encoding="utf-8"))
            uk = json.loads((BATCH / f"dossiers/{i}.uk.json").read_text(encoding="utf-8"))
            for d in (en, uk):
                self.assertEqual((d["status"], d["publication_status"], d["reviewer"]), ("needs_review", "unpublished", None))
            self.assertEqual([c["claim_id"] for c in en["claims"]], [c["claim_id"] for c in uk["claims"]])
            self.assertTrue(all(c["evidence"] for c in en["claims"]))

    def test_archive_assertions(self):
        a, c = os.environ.get("F1DB_ARCHIVE"), os.environ.get("F1DB_CHECKSUMS")
        if not (a and c):
            self.skipTest("set F1DB_ARCHIVE and F1DB_CHECKSUMS")
        r = subprocess.run([sys.executable, str(ROOT / "scripts/audit-driver-batch-v3.py"), "--batch", str(BATCH),
                            "--archive", a, "--checksums", c], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
