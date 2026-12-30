"""Europeana joins thousands of institutions: every file is judged by its own rights statement."""
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/media_factory"))
import europeana  # noqa: E402

BY = "http://creativecommons.org/licenses/by-sa/4.0/"
ITEM = {"id": "/1/a", "title": ["Nino Farina, Grand Prix"], "rights": [BY], "dataProvider": ["A museum"], "edmIsShownBy": ["https://m.org/a.jpg"], "edmIsShownAt": ["https://m.org/a"], "year": ["1951"]}
ROW = {"subject": {"type": "driver", "id": "nino-farina"}, "must": r"\bnino farina\b"}


def answer(web=None, whole=BY):
    return {"object": {"aggregations": [{"edmRights": {"def": [whole]}, "edmIsShownBy": "https://m.org/a.jpg", "webResources": [{"about": "https://m.org/a.jpg", **({"webResourceEdmRights": {"def": [web]}} if web else {})}]}]}}


class Europeana(unittest.TestCase):
    def test_only_free_statements(self):
        self.assertEqual(europeana.licence(BY), ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"))
        self.assertEqual(europeana.licence("http://creativecommons.org/publicdomain/mark/1.0/")[0], "Public domain")
        for wrong in ("http://rightsstatements.org/vocab/InC/1.0/", "http://creativecommons.org/licenses/by-nc/4.0/", "http://creativecommons.org/licenses/by-nd/4.0/", "http://rightsstatements.org/vocab/NoC-OKLR/1.0/", "", None):
            self.assertIsNone(europeana.licence(wrong), wrong)

    def test_the_record_must_name_the_subject(self):
        self.assertEqual(europeana.candidate(ITEM, ROW)[0]["licence"], "CC BY-SA 4.0")
        self.assertEqual(europeana.candidate({**ITEM, "title": ["A Grand Prix"]}, ROW)[1], "subject not named")
        self.assertEqual(europeana.candidate({**ITEM, "title": ["Nino Farina, sculptor"]}, ROW)[1], "nothing about racing")

    def test_the_file_may_be_stricter_than_its_record(self):
        record = europeana.candidate(ITEM, ROW)[0]
        self.assertIsNotNone(europeana.confirmed(record, answer()))
        self.assertIsNone(europeana.confirmed(record, answer("http://rightsstatements.org/vocab/InC/1.0/")))
        self.assertIsNone(europeana.confirmed(record, answer(BY, "http://rightsstatements.org/vocab/InC/1.0/")))
        self.assertIsNone(europeana.confirmed({**record, "file_url": "https://m.org/b.jpg"}, answer()))

    def test_without_a_key_it_says_so_and_stops(self):
        env = {k: v for k, v in os.environ.items() if k != "EUROPEANA_API_KEY"}
        run = subprocess.run([sys.executable, str(ROOT / "scripts/media_factory/europeana.py"), "plan.json", "out.json"], env=env, capture_output=True, text=True)
        self.assertNotEqual(run.returncode, 0)
        self.assertIn("EUROPEANA_API_KEY is not set", run.stderr)


if __name__ == "__main__":
    unittest.main()
