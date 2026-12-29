"""Originals of approved pictures. Synthetic bytes only; no request leaves the machine."""
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "media_factory"))
from originals import address, collect  # noqa: E402

BODY = b"synthetic original"
SHA1 = hashlib.sha1(BODY).hexdigest()
PAGE = "https://commons.wikimedia.org/wiki/File:Synthetic_%C3%89pingle_(1).jpg"


def job(name="one", page=PAGE, sha1=SHA1):
    return {"id": name, "page": page, "sha1": sha1, "mime": "image/jpeg"}


class Originals(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.TemporaryDirectory()
        self.addCleanup(self.root.cleanup)
        self.out = Path(self.root.name) / "originals"
        self.asked = []

    def get(self, body=BODY):
        def reply(url, pace):
            self.asked.append(url)
            return body
        return reply

    def test_address_of_a_commons_file(self):
        name = "Synthetic_Épingle_(1).jpg"
        digest = hashlib.md5(name.encode()).hexdigest()
        self.assertEqual(address(PAGE), f"https://upload.wikimedia.org/wikipedia/commons/{digest[0]}/{digest[:2]}/Synthetic_%C3%89pingle_(1).jpg")
        self.assertIsNone(address("https://www.flickr.com/photos/1/2"))

    def test_a_finished_file_is_not_requested_again_and_is_read_only(self):
        for _ in range(2):
            index, problems = collect([job()], self.out, get=self.get())
        self.assertEqual((len(self.asked), problems), (1, {}))
        self.assertEqual(index["one"]["sha256"], hashlib.sha256(BODY).hexdigest())
        self.assertEqual((self.out / "one.jpg").stat().st_mode & 0o222, 0)

    def test_a_replaced_file_is_refused(self):
        index, problems = collect([job()], self.out, get=self.get(b"another file"))
        self.assertEqual(index, {})
        self.assertIn("approve it again", problems["one"])
        self.assertFalse((self.out / "one.jpg").exists())

    def test_the_cache_is_checked_and_other_sources_are_left_to_a_person(self):
        cache = Path(self.root.name) / "cache"
        cache.mkdir()
        (cache / f"{SHA1}.jpg").write_bytes(BODY)
        wrong = "0" * 40
        (cache / f"{wrong}.jpg").write_bytes(b"damaged")
        flickr = "https://www.flickr.com/photos/1/2"
        index, problems = collect([job("kept", flickr), job("hand", flickr, wrong)], self.out, cache, get=self.get())
        self.assertEqual((sorted(index), self.asked), (["kept"], []))
        self.assertIn("by hand", problems["hand"])

    def test_one_failure_does_not_stop_the_others(self):
        def reply(url, pace):
            raise ValueError("over the limit") if "bad" in url else None
        index, problems = collect([job("bad", PAGE.replace("Synthetic", "bad"))], self.out, get=reply)
        self.assertIn("not received", problems["bad"])
        index, problems = collect([job("bad", PAGE.replace("Synthetic", "bad")), job("one")], self.out, get=lambda url, pace: BODY)
        self.assertEqual((sorted(index), problems), (["bad", "one"], {}))
        self.assertEqual(json.loads((self.out / "problems.json").read_text()), {})


if __name__ == "__main__":
    unittest.main()
