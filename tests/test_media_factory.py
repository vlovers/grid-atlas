import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/media_factory"))
import collect  # noqa: E402
import common  # noqa: E402
import finalize  # noqa: E402


def page(**change):
    meta = {"LicenseShortName": "CC BY-SA 4.0", "Artist": "A. Person", "Credit": "Own work", "DateTimeOriginal": "1965", "ImageDescription": "Jim Clark, Lotus"}
    meta.update(change.pop("meta", {}))
    info = {"mime": "image/jpeg", "width": 2000, "height": 1400, "size": 1, "sha1": "a" * 40, "timestamp": "t", "user": "u", "url": "https://x/y.jpg",
            "thumburl": "https://x/t.jpg", "descriptionurl": "https://x/File:y", "extmetadata": {k: {"value": v} for k, v in meta.items()}}
    info.update(change.pop("info", {}))
    return {"title": change.pop("title", "File:Clark 1965.jpg"), "pageid": 1, "imageinfo": [info], "categories": [{"title": "Category:" + c} for c in change.pop("categories", ["Jim Clark"])]}


class Rules(unittest.TestCase):
    row = {"must": "clark", "years": [1958, 1968]}

    def reason(self, **change):
        return collect.judge(page(**change), self.row)[1]

    def test_only_licences_for_commercial_use_and_cropping_pass(self):
        for name in ("CC BY 2.0", "CC BY-SA 3.0 de", "CC0", "Public domain"):
            self.assertIsNone(self.reason(meta={"LicenseShortName": name}), name)
        for name in ("CC BY-NC 2.0", "CC BY-ND 4.0", "CC BY-NC-SA 2.0", "GFDL", "Fair use", "", "All rights reserved"):
            self.assertEqual(self.reason(meta={"LicenseShortName": name}), "licence", name)

    def test_agencies_marks_and_drawings_are_refused(self):
        self.assertEqual(self.reason(meta={"Credit": "Getty Images"}), "agency")
        self.assertEqual(self.reason(meta={"Artist": "LAT Photographic"}), "agency")
        self.assertEqual(self.reason(categories=["Jim Clark", "Images with watermarks"]), "flagged on Commons")
        self.assertEqual(self.reason(categories=["Jim Clark", "AI-generated images"]), "flagged on Commons")
        self.assertEqual(self.reason(title="File:Clark stamp 1965.jpg"), "not a photograph of the subject")

    def test_size_subject_and_years(self):
        self.assertEqual(self.reason(info={"width": 900, "height": 700}), "resolution")
        self.assertEqual(self.reason(meta={"ImageDescription": "x"}, title="File:Hill.jpg", categories=["Hill"]), "subject not named")
        self.assertEqual(self.reason(meta={"DateTimeOriginal": "2019-05-01"}), "outside the years")

    def test_evidence_levels(self):
        level = lambda **c: collect.judge(page(**c), self.row)[0]["tier"]
        self.assertEqual(level(meta={"LicenseShortName": "CC0", "Credit": "Nationaal Archief"}), "A1")
        self.assertEqual(level(categories=["Clark", "Items with VRTS permission confirmed"]), "A2")
        self.assertEqual(level(meta={"Credit": "Flickr"}, categories=["Clark", "Flickr images reviewed by FlickreviewR 2"]), "A3")
        self.assertEqual(level(categories=["Clark", "Self-published work"]), "B2")
        self.assertEqual(level(meta={"LicenseShortName": "Public domain"}), "C2")
        self.assertEqual(level(), "C3")


class FlatPlan(unittest.TestCase):
    def test_a_flat_row_reads_its_own_categories_only(self):
        asked = []
        original, collect.listing = collect.listing, lambda name, flat=False: (asked.append((name, flat)) or [page(title=f"File:{name}.jpg")], ["below"])
        try:
            found = collect.walk({"flat": True, "categories": ["One", "Two"]})
        finally:
            collect.listing = original
        self.assertEqual(asked, [("One", True), ("Two", True)])
        self.assertEqual([p["title"] for p in found], ["File:One.jpg", "File:Two.jpg"])


class Links(unittest.TestCase):
    def facts(self):
        facts = finalize.Facts.__new__(finalize.Facts)
        facts.rows = {"driver": {"jim-clark": {"dateOfBirth": "1936-03-04"}, "x": {"dateOfBirth": "1970-01-01"}}, "constructor": {"lotus": {}, "brm": {}},
                      "circuit": {"spa": {}, "monza": {}}, "race": {"5": {"year": 1965, "circuitId": "spa"}}}
        facts.seasons, facts.present = {"1965"}, {"5": ({"jim-clark"}, {"lotus"})}
        return facts

    def pick(self, **links):
        text = {"uk": "Джим Кларк у Спа, 1965 рік", "en": "Jim Clark at Spa in 1965"}
        return {"id": "a", "subject": {"type": "driver", "id": "jim-clark"}, "year": 1965, "tobacco": False, "identity": "confirmed", "roles": ["gallery"], "alt": text, "caption": text,
                "links": {"drivers": ["jim-clark"], "races": ["5"], "seasons": [1965], **links}}

    def test_links_must_agree_with_the_archive(self):
        check = self.facts().problems
        self.assertEqual(check(self.pick(constructors=["lotus"], circuits=["spa"])), [])
        self.assertEqual(check(self.pick(constructors=["brm"])), ["brm did not enter race 5"])
        self.assertEqual(check(self.pick(circuits=["monza"])), ["race 5 was held at spa"])
        self.assertIn("x did not enter race 5", check(self.pick(drivers=["jim-clark", "x"])))
        self.assertIn("unknown race 9", check(self.pick(races=["9"])))
        self.assertEqual(check({**self.pick(), "tobacco": None}), ["say whether tobacco branding is visible"])
        self.assertIn("race 5 belongs to 1965", check({**self.pick(), "year": 1966}))

    def test_tobacco_names_and_covers_are_checked(self):
        check = self.facts().problems
        self.assertEqual(check({**self.pick(), "brands": "Marlboro"}), ["tobacco names without the tobacco mark"])
        self.assertEqual(check({**self.pick(), "cover": {"fit": "square"}}), ["cover must be wide or tall"])
        self.assertEqual(check({**self.pick(), "tobacco": True, "brands": "Marlboro", "cover": {"fit": "wide", "top": True}}), [])

    def test_roles_need_what_they_promise(self):
        check = self.facts().problems
        self.assertEqual(check({**self.pick(), "roles": []}), ["roles must be a list of known roles without repeats"])
        self.assertEqual(check({**self.pick(), "roles": ["poster"]}), ["roles must be a list of known roles without repeats"])
        self.assertEqual(check({**self.pick(), "roles": ["hero"]}), ["a hero needs a checked cover crop"])
        self.assertIn("a portrait needs a linked driver", check({**self.pick(drivers=[]), "roles": ["portrait"]}))
        self.assertEqual(check({**self.pick(), "identity": None}), ["say whether the people are confirmed"])

    def test_disputed_pictures_are_held_for_a_separate_check(self):
        held = finalize.separate_checks
        self.assertEqual(held("A1", False, "confirmed", []), [])
        self.assertEqual(held("B1", False, "confirmed", ["The file page says the picture was retouched."]), [])
        self.assertEqual(held("C2", True, "unconfirmed", []), ["rights", "identity", "tobacco"])
        self.assertEqual(held("B2", False, "confirmed", []), ["rights"])
        self.assertEqual(held("A3", False, "confirmed", finalize.author_requests("do not alter this image without asking")), ["rights"])

    def test_the_file_page_can_raise_the_evidence_level(self):
        labw = "{{Landesarchiv-bw-image|id=W 134 Nr. 1|permlink=5-1}} {{LABW|Landesarchiv}}"
        self.assertEqual(finalize.refine("C3", "x", labw)[0], "A1")
        self.assertEqual(finalize.refine("C3", "x", "{{LABW|Landesarchiv}}")[0], "C3")
        self.assertEqual(finalize.refine("C3", "x", "{{LicenseReview|site=https://a.b/c|user=Someone|date=2019-03-17}}")[0], "A3")
        self.assertEqual(finalize.refine("C3", "x", "{{LicenseReview}}")[0], "C3")
        self.assertEqual(finalize.refine("C3", "x", "{{FinnaReview}}")[0], "C3")
        self.assertEqual(finalize.refine("C2", "x", labw)[0], "C2")

    def test_wishes_of_the_author_are_kept(self):
        self.assertEqual(len(finalize.author_requests("Das Bild bitte nicht ohne Abstimmung mit dem Autor verändern!")), 1)
        self.assertEqual(len(finalize.author_requests("Dieses Bild bitte nicht ohne Rücksprache mit dem Autor verändern.")), 1)
        self.assertEqual(len(finalize.author_requests("{{Retouched picture|dust}}")), 1)
        self.assertEqual(finalize.author_requests("{{cc-by-sa-4.0}}"), [])

    def test_the_pause_of_the_server_is_kept_in_full(self):
        self.assertEqual(common.retry_pause("600", 0), 600)
        self.assertEqual(common.retry_pause(None, 1), 6)
        self.assertEqual(common.retry_pause("1", 4), 48, "a short answer repeated many times still means: slow down")
        self.assertEqual(common.retry_pause("Mon, 28 Dec 2026 14:18:14 GMT", 9), 120)

    def test_the_largest_ready_copy_is_taken(self):
        self.assertEqual([finalize.rendition(w) for w in (6000, 1921, 1920, 1000, 960, 500)], [1920, 1920, 1280, 960, 500, None])

    def test_a_free_label_does_not_admit_a_barred_source(self):
        self.assertTrue(finalize.barred_source("Rainer W. Schlegelmilch, SportWeek", []))
        self.assertTrue(finalize.barred_source("Ferrari Archive", []))
        self.assertTrue(finalize.barred_source("Unknown", ["https://content-eu.invisioncic.com/a/b.jpg"]))
        self.assertTrue(finalize.barred_source("[2]", ["https://www.blog.example/wp-content/uploads/2015/07/g04.jpg"]))
        self.assertFalse(finalize.barred_source("Joop van Bilsen / Anefo", ["https://hdl.handle.net/10648/a"]))

    def test_a_bare_site_address_is_no_source(self):
        self.assertEqual(finalize.source_page(["http://de.wikipedia.org", "http://a.org/x"]), "https://a.org/x")
        self.assertIsNone(finalize.source_page(["https://de.wikipedia.org/"]))
        self.assertIsNone(finalize.source_page(["https://http://a.org/x", "https:///x", "https://a.org/?id=1", "https://a.org:x/y"]))

    def test_record_hash_matches_the_identity_snapshot_rule(self):
        import json
        archive = Path("/tmp/grid-atlas-f1db/f1db-json-splitted.zip")
        known = json.loads((Path(__file__).resolve().parents[1] / "docs/media/pilot-identities.json").read_text())["subjects"][0]
        self.assertEqual(finalize.record_hash({"b": 1, "a": "é"}), finalize.record_hash({"a": "é", "b": 1}))
        if archive.exists():
            row = next(r for r in common.f1db(archive, "drivers") if r["id"] == known["id"])
            self.assertEqual(finalize.record_hash(row), known["record_sha256"])


class Text(unittest.TestCase):
    def test_metadata_becomes_plain_text(self):
        self.assertEqual(common.plain("<style>a{}</style><a href='x'>Joop&nbsp;van  Bilsen</a>"), "Joop van Bilsen")
        self.assertEqual(common.fold("Räikkönen–Hülkenberg"), "raikkonen hulkenberg")


if __name__ == "__main__":
    unittest.main()
