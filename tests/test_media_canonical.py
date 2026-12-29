"""One picture has one record: links of a repeated file are kept, the file is not."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/media_factory"))
import canonical  # noqa: E402
import collect  # noqa: E402
from common import SIZES, fits  # noqa: E402


def entry(**more):
    return {"links": {"drivers": ["a"], "races": []}, "roles": ["editorial"], "checks": [], "tobacco_branding": False, **more}


ASSET = {"file_page_url": "https://x.y/crop", "source_revision": "r"}


class Canonical(unittest.TestCase):
    def test_a_crop_leaves_its_frame_and_its_person(self):
        kept, crop = entry(), entry(links={"drivers": ["b"], "races": ["7"]}, roles=["portrait"], checks=["rights"])
        canonical.fold_in(kept, crop, ASSET, {"relation": "crop", "drop": "crop", "why": "w"}, {"box": [0, 0, .5, 1], "score": .95})
        self.assertEqual(kept["links"], {"drivers": ["a", "b"], "races": ["7"]})
        self.assertIn("portrait", kept["roles"])
        self.assertEqual((kept["folded"][0]["box"], kept["folded"][0]["drivers"]), ([0, 0, .5, 1], ["b"]))

    def test_the_second_upload_of_a_frame_gives_only_its_links(self):
        kept = entry()
        canonical.fold_in(kept, entry(links={"drivers": ["a"], "races": ["7"]}, checks=["rights"]), ASSET, {"relation": "same frame", "drop": "x", "why": "w"}, None)
        self.assertEqual(kept["links"]["drivers"], ["a"])
        self.assertEqual(kept["checks"], [])
        self.assertNotIn("box", kept["folded"][0])


class Rules(unittest.TestCase):
    def test_every_purpose_has_its_own_size(self):
        self.assertTrue(fits("portrait", 469, 569))
        for role in ("hero", "editorial", "gallery"):
            self.assertFalse(fits(role, 469, 569), role)
        self.assertGreater(SIZES["hero"], SIZES["editorial"])

    def test_a_namesake_from_a_search_is_refused(self):
        for text in ("jim hall jazz guitarist", "chris lawrence rugby league player"):
            self.assertIsNone(collect.RACING.search(text), text)
        self.assertIsNotNone(collect.RACING.search("jim hall chaparral at the grand prix"))


if __name__ == "__main__":
    unittest.main()
