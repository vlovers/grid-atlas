# Content factory

One tool, `scripts/content-factory.mjs`, one loop per batch: **sheet → research only the gaps → write → check → independent verdicts → fix → release gate → browser check**.

## Depth

S ≈ 1500–3000 words per language, A ≈ 500–1200, B ≈ 150–500. The guide is never a reason to pad. If verified material runs out, stop and say so in `limitations`.

## Writer

Edit only `apps/web/src/components/editorial/circuit-dossiers/<id>.json` for your circuits. Never run git, other scripts or test suites; other agents share this checkout.

1. `node scripts/content-factory.mjs sheet <id>` is everything already known. Do not read the rest of the repository.
2. `hidden_researched_text` is researched but not shown to readers. Reuse its facts and good sentences first; correct anything `known_problems` disproves.
3. Search only for what is still missing: `missing_sections`, `missing_layouts`, thin history. `fetch <url>` caches a page, `find <url> <words>` reads only the relevant sentences.
4. Add or extend `sections` (`origins`, `formula1_history`, `legacy_present_day`, `historical_fact` with `year: null`; `defining_moment` with an F1DB season as `year`). Every section: `id` `<circuit>:<kind>:<n or year>`, `kind`, `year`, `title`, `text` {en, uk}, `sources` [{url, publisher, locator}], `review_status: "independent_review_pending"`. `formula1_history` may appear several times, one per era.
5. `layout_timeline` entries copy seasons, length and turns exactly from the sheet.
6. `check <id>` must pass.

Text rules:
- Explain why the place matters: who built it and why, what the track asks of cars and drivers, what changed and for what reason, which races decided something. The page already shows results, winners, calendars and records from F1DB; do not list them.
- Every sentence must be supported by a source cited in its own section, or by the F1DB rows in the sheet. Read the passage before you cite it. No Wikipedia, no invented quotes, corner names, dates, causes or measurements.
- When sources disagree, say so or leave it out. Keep existing correct text; change a sentence only to fix an error or a repetition.
- Original wording, plain and specific. No meta-text about the archive, sources, "this dossier" or missing data in reader text.
- Ukrainian is written as good Ukrainian, not word for word, with the same facts and the same digits (`uk_names` gives approved names). Same number of sentences in both languages.

## Checker

A different agent from the writer. `packet <id>` lists each displayed sentence with candidate passages. Read the cached source when a passage is not enough. Verdicts: `supported` (needs `url` + a short exact `quote`, or `f1db`), `partial`, `unsupported`, `contradicted`, `source_unavailable`. Also compare the Ukrainian sentence with the English one. Write `{"checker":"<name>","verdicts":[{"key","verdict","url","quote","f1db","note"}]}` and run `verdicts <id> <file>`. Only hashes and offsets of quotes are stored.

Verdicts are bound to the sentence, so an edited sentence loses its verdict and only that sentence is checked again. Deaths, injuries, health and legal matters keep `human_review` in the note until a person has read them.
