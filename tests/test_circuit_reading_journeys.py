"""Content coverage and reader-path safeguards for source-backed circuit stories."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ED = ROOT / "apps/web/src/components/editorial"
SOURCE = (ED / "circuit-narrative.tsx").read_text(encoding="utf-8")
PAGE = (ED / "circuit-production-page.tsx").read_text(encoding="utf-8")

class CircuitReadingJourneysTests(unittest.TestCase):
    def test_all_73_capsules_unique_and_bilingual(self):
        files = ["circuit-extra-stories.json", "circuit-next20-stories.json", "circuit-final33-stories.json"]
        cohorts = [json.loads((ED / file).read_text(encoding="utf-8")) for file in files]
        self.assertEqual([len(group) for group in cohorts], [20, 20, 33])
        records = [item for group in cohorts for item in group]
        self.assertEqual(len({item["id"] for item in records}), 73)
        for item in records:
            for locale in ("en", "uk"):
                self.assertGreater(len(item["description"][locale].strip()), 0)
                self.assertTrue(item["title"][locale].strip())
            self.assertRegex(item["source"], r"^https://")
        self.assertIn("getPublicCircuitStory(circuitId)", SOURCE)
        helper = (ED / "circuit-public-moments.ts").read_text(encoding="utf-8")
        self.assertIn("archive-summaries/circuit-extra-stories.json", helper)

    def test_private_reader_helpers_preserve_exact_links_without_bypassing_trusted_publication(self):
        renderer = (ED / "circuit-narrative.tsx").read_text(encoding="utf-8")
        self.assertIn("CircuitMoments", PAGE)
        self.assertIn("circuit-narrative", PAGE)
        self.assertIn("getOptionalPublishedCircuitArticle(id, lang)", PAGE)
        self.assertIn("{publishedArticle ? <CircuitReviewedArticle article={publishedArticle}", PAGE)
        self.assertIn("href={`/races/${race.race_id}`}", PAGE)
        self.assertIn("href={`/drivers/${winner.driver_id}`}", PAGE)
        helper = (ED / "circuit-public-moments.ts").read_text(encoding="utf-8")
        self.assertIn("uniqueRaceInYear(history, moment.raceYear)", renderer)
        self.assertIn("race.season_year !== year", helper)
        self.assertIn("if (match) return null", helper)
        self.assertIn("return /^\\d{4}$/.test(label) ? Number(label) : null", helper)
        self.assertIn("href={`/races/${race.race_id}`}", renderer)
        self.assertIn("href={`/drivers/${winner.driver_id}`}", renderer)
        self.assertIn("isCircuitEditionApproved(circuitId)", renderer)
        self.assertIn("Independent editorial approval remains pending", renderer)

    def test_one_grand_prix_archive_replaces_overlapping_timelines(self):
        self.assertEqual(PAGE.count('data-testid="circuit-history-table"'), 1)
        for duplicate in ["ArchiveRhythm", "ArchiveJourney", "CircuitArchiveBrief", "CircuitExtraStories", "circuit-archive-overview"]:
            self.assertNotIn(duplicate, PAGE)
        self.assertIn('name="q" type="search"', PAGE)
        self.assertIn("filtered.slice(offset, offset + CIRCUIT_PAGE_SIZE)", PAGE)

    def test_corner_guides_are_bilingual_and_provenanced(self):
        guides = json.loads((ED / "circuit-corner-guides.json").read_text(encoding="utf-8"))
        source_files = ["circuit-extra-stories.json", "circuit-next20-stories.json", "circuit-final33-stories.json"]
        archived = {row["id"] for name in source_files for row in json.loads((ED / name).read_text(encoding="utf-8"))}
        flagship = {"silverstone", "monaco", "monza", "suzuka", "spa-francorchamps"}
        self.assertEqual(len(guides), 78)
        self.assertEqual({g["id"] for g in guides}, archived | flagship)
        self.assertEqual(len({g["id"] for g in guides}), 78)
        for guide in guides:
            self.assertGreaterEqual(len(guide["sections"]), 1)
            for corner in guide["sections"]:
                self.assertTrue(corner["label"].strip())
                for locale in ("en","uk"):
                    self.assertGreater(len(corner[locale].strip()), 0)
                self.assertTrue(corner["source"].startswith("https://"))
        # Preserve all bilingual research without restoring the old AI-only
        # fallback whose own disclosure says independent approval is pending.
        # One template serves every circuit now, so the gate itself is asserted: no guide for the
        # reviewed cohort and none next to the checked corner reference.
        self.assertIn("const cornerGuide = !cornerBundle && !cohort && (legacyNamedCircuitIds.includes(", PAGE)
        self.assertEqual(PAGE.count("<CircuitCornerGuide"), 1)
        self.assertIn("{cornerGuide && <section id=\"circuit-corner-names\"", PAGE)

    def test_archive_only_stories_are_not_mislabeled_corner_history(self):
        renderer = (ED / "circuit-corner-guide.tsx").read_text(encoding="utf-8")
        self.assertIn("cornerGuideFor(circuitId, availableLayouts)", renderer)
        self.assertIn("legacyGuides.find", renderer)
        self.assertIn("A corner-name guide is not available", renderer)
        guides = json.loads((ED / "circuit-corner-guides.json").read_text(encoding="utf-8"))
        purely_archival = [
            guide["id"] for guide in guides
            if all("/f1db/f1db/blob/" in item["source"] for item in guide["sections"])
        ]
        # Earlier coverage deliberately had archive-only filler. The source-led
        # editorial batches have now replaced it; never require filler to return.
        self.assertFalse(purely_archival, "no circuit should regress to classification-only corner filler")
        for guide in guides:
            self.assertTrue(
                any("/f1db/f1db/blob/" not in item["source"] for item in guide["sections"]),
                guide["id"] + ": requires a race report or independent venue source",
            )
            for item in guide["sections"]:
                self.assertNotEqual(item["label"], "Start with the race record")
                self.assertNotEqual(item["label"], "How to explore this historic venue")
        # The renderer still distinguishes a sourced race story from a
        # verified, individually named corner guide.

    def test_year_extraction_does_not_invent_race_ids(self):
        years = [int(match.group(0)) for match in re.finditer(r"\b(?:19|20)\d{2}\b", "1973–1975")]
        self.assertEqual(years, [1973, 1975])
        # A range such as this one is not a race identifier: only a single full year is.
        helper = (ED / "circuit-public-moments.ts").read_text(encoding="utf-8")
        self.assertIn("return /^\\d{4}$/.test(label) ? Number(label) : null", helper)
        self.assertIn("parseSingleCircuitYear(", SOURCE)

if __name__ == "__main__":
    unittest.main()
