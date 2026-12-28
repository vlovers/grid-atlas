"""Pictures from outside Commons are held for a person: nobody has opened the page of the author yet."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/media_factory"))
import external  # noqa: E402
import finalize  # noqa: E402

ROW = {"id": "x", "title": "Mario Andretti - Lotus 80 at the 1979 Monaco Grand Prix", "creator": "A Person", "license": "by-sa", "license_version": "2.0", "license_url": "https://creativecommons.org/licenses/by-sa/2.0/",
       "source": "flickr", "width": 1024, "height": 683, "url": "https://x.y/a.jpg", "foreign_landing_url": "https://x.y/a"}


class External(unittest.TestCase):
    def test_only_free_licences_of_enough_size_from_outside_commons(self):
        self.assertEqual(external.openverse(ROW)["licence"], "CC BY-SA 2.0")
        for change in ({"license": "by-nc"}, {"license": "by-nd"}, {"source": "wikimedia"}, {"width": 500, "height": 400}, {"creator": "Getty Images"}):
            self.assertIsNone(external.openverse({**ROW, **change}), change)

    def test_the_race_is_read_from_the_title(self):
        races = {"1979 Monaco Grand Prix"}
        self.assertEqual(external.events(ROW["title"], races), ["1979 Monaco Grand Prix"])
        self.assertEqual(external.events("Race of Champions 1979", races), [])

    def test_every_such_picture_waits_for_a_separate_check(self):
        self.assertIn("rights", finalize.separate_checks("C3", False, "confirmed", []))


if __name__ == "__main__":
    unittest.main()
