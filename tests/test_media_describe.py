"""Texts and links of the media library are made from the pinned F1DB; these tests need the archive that the factory uses."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/media_factory"))
import describe  # noqa: E402
from refresh_facts import refresh  # noqa: E402
import harvest  # noqa: E402

ARCHIVE = Path("/tmp/grid-atlas-f1db/f1db-json-splitted.zip")


class Marks(unittest.TestCase):
    def test_a_mark_is_read_and_a_wrong_one_is_refused(self):
        self.assertEqual(describe.parse_mark("12 c*x d=- y=1976"), (12, "c", {"*", "x"}, {"d": "-", "y": "1976"}))
        for wrong in ("12 z", "12 pq"):
            self.assertRaises(ValueError, describe.parse_mark, wrong)

    def test_known_tobacco_seasons_are_held_without_reading_the_livery(self):
        self.assertEqual(describe.tobacco_by_season(["ferrari"], 1996), "Marlboro")
        self.assertIsNone(describe.tobacco_by_season(["ferrari"], 1966))
        self.assertIsNone(describe.tobacco_by_season(["lotus"], None))

    def test_ukrainian_counts(self):
        words = ("старт", "старти", "стартів")
        self.assertEqual([describe.count_uk(n, *words) for n in (1, 2, 5, 11, 21, 104, 112)], ["1 старт", "2 старти", "5 стартів", "11 стартів", "21 старт", "104 старти", "112 стартів"])

    def test_near_duplicates(self):
        self.assertTrue(harvest.close("ffff0000ffff0000", "ffff0000ffff0001"))
        self.assertFalse(harvest.close("ffff0000ffff0000", "0000ffff0000ffff"))


@unittest.skipUnless(ARCHIVE.exists(), "the pinned F1DB archive is not on this machine")
class Records(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.archive = describe.Archive(ARCHIVE)
        cls.writer = describe.Writer(cls.archive)
        cls.people = {"Mario Andretti": "mario-andretti", "Jim Clark": "jim-clark", "Niki Lauda": "niki-lauda"}

    def make(self, mark, title, categories, subject=("driver", "mario-andretti"), taken="", year=None, **more):
        record = {"sha1": "a" * 40, "title": title, "categories": categories, "subject": dict(zip(("type", "id"), subject)), "taken": taken, "year": year, "description": "", "width": 2400, "height": 1600, "colour": 40, **more}
        return describe.pick(f"0 {mark}", record, self.archive, self.writer, self.people)

    def test_a_car_in_a_race(self):
        pick = self.make("c", "Andretti.jpg", ["1977 Monaco Grand Prix", "Lotus 78 of Mario Andretti in 1977"], taken="1977-05-22", year=1977)
        self.assertEqual(pick["links"], {"drivers": ["mario-andretti"], "constructors": ["lotus"], "circuits": ["monaco"], "races": ["286"], "seasons": [1977]})
        self.assertEqual(pick["caption"]["uk"], "Маріо Андретті на Lotus 78. Гран-прі Монако, 22 травня 1977 року. Гонку закінчив на п'ятому місці.")
        self.assertEqual(pick["caption"]["en"], "Mario Andretti in the Lotus 78. Monaco Grand Prix, 22 May 1977. Finished the race 5th.")
        self.assertTrue(pick["tobacco"])
        self.assertIn("можливо", pick["brands"])

    def test_the_day_of_a_scan_is_not_the_day_of_the_picture(self):
        pick = self.make("p", "Jim Clark portrait.jpg", ["Jim Clark"], ("driver", "jim-clark"), taken="2011-04-02", year=2011)
        self.assertIsNone(pick["year"])
        self.assertNotIn("2011", pick["caption"]["uk"])
        pick = self.make("c", "1975 Lauda.jpg", ["Niki Lauda"], ("driver", "niki-lauda"), taken="2008-01-07", year=2008)
        self.assertEqual(pick["year"], 1975)

    def test_someone_who_did_not_enter_the_race_does_not_get_its_link(self):
        pick = self.make("p", "Clark.jpg", ["1977 Monaco Grand Prix", "Jim Clark"], ("driver", "jim-clark"))
        self.assertEqual(pick["links"]["races"], [])

    def test_a_car_on_show_keeps_the_day_of_the_picture(self):
        pick = self.make("m", "1977 Lotus 78.jpg", ["Lotus 78", "Goodwood Festival of Speed 2014"], ("constructor", "lotus"), taken="2014-06-28", year=2014)
        self.assertEqual(pick["year"], 2014)
        self.assertIn("Фестиваль швидкості в Гудвуді", pick["caption"]["uk"])
        self.assertEqual(pick["picture"], "exhibit")
        self.assertIn("Сучасний знімок", pick["caption"]["uk"])

    def test_a_later_run_or_a_later_portrait_is_never_shown_as_a_period_picture(self):
        run = self.make("c d=-", "Lotus 78.jpg", ["Lotus 78", "Goodwood Festival of Speed 2014"], ("constructor", "lotus"), taken="2014-06-28", year=2014)
        self.assertEqual(run["picture"], "modern_run")
        self.assertIn("не кадр із гонки того часу", run["caption"]["uk"])
        late = self.make("p", "Andretti 2007.jpg", ["Mario Andretti"], taken="2007-06-28", year=2007)
        self.assertEqual(late["picture"], "after_career")
        self.assertIn("Знято вже після останньої участі", late["caption"]["uk"])
        self.assertEqual(self.make("p", "Andretti 1977.jpg", ["Mario Andretti"], taken="1977-01-01", year=1977)["picture"], "career")
        self.assertEqual(self.make("c d=- replica=1", "Lotus 78.jpg", ["Lotus 78"], ("constructor", "lotus"), year=2014)["picture"], "replica")

    def test_the_first_of_january_is_a_year_not_a_day(self):
        self.assertNotIn("січня", self.make("p", "Andretti.jpg", ["Mario Andretti"], taken="1977-01-01", year=1977)["caption"]["uk"])

    def test_a_small_rare_picture_is_a_portrait_and_nothing_larger(self):
        self.assertEqual(self.make("p", "Clark.jpg", ["Jim Clark"], ("driver", "jim-clark"), width=469, height=569)["roles"], ["portrait", "thumbnail"])
        self.assertEqual(self.make("c*", "Andretti.jpg", ["Lotus 78 of Mario Andretti"], width=640, height=480)["roles"], ["thumbnail"])

    def test_small_pictures_never_become_covers(self):
        self.assertNotIn("cover", self.make("c*", "Andretti.jpg", ["Lotus 78 of Mario Andretti"], width=1200, height=800))

    def test_a_newer_release_changes_only_the_sentences_of_the_factory(self):
        pairs = {"driver": [("На рахунку 1 старт.", "На рахунку 2 старти."), ("1 start.", "2 starts.")]}
        asset = lambda: {"caption": {"uk": "Хтось. На рахунку 1 старт.", "en": "Someone Jr.. 1 start."}, "historical_context": {"description": "Someone Jr.. 1 start.", "year": 2000}}
        entry = {"text": "template", "links": {"drivers": ["driver"]}}
        fresh = asset()
        self.assertTrue(refresh(fresh, entry, pairs))
        self.assertEqual(fresh["caption"], {"uk": "Хтось. На рахунку 2 старти.", "en": "Someone Jr. 2 starts."})
        self.assertEqual(fresh["historical_context"]["description"], "Someone Jr. 2 starts.")
        self.assertFalse(refresh(fresh, entry, pairs))
        written = asset()
        self.assertFalse(refresh(written, {"links": {"drivers": ["driver"]}}, pairs))
        self.assertEqual(written, asset())


if __name__ == "__main__":
    unittest.main()
