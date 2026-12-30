# Content factory

One tool, `scripts/content-factory.mjs`, one loop per batch: **sheet → research only the gaps → write → check → independent verdicts → fix → release gate → browser check**.

Every writer and checker reads [EDITORIAL_STYLE.md](EDITORIAL_STYLE.md) first: it sets the opening, the storytelling and the final read for all new text.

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

A different agent from the writer. `packet <id>` prints the displayed sentences that have no verdict yet, numbered, with the best passages of the cited sources; `find <url> <words>` searches a cached source. The answer is one line per sentence, recorded with `verdicts <id> <file> <checker>`:

```
12 S 2                       supported by its passage (2)
13 S f1db                    supported by the F1DB rows
14 S <url> | <exact quote>   supported by another passage
15 P <what is not supported> (U unsupported, C contradicted, N no readable source)
```

Append ` ## UK: <correction>` for a language error and ` ## human_review` for deaths, injuries and legal matters: this mark sends the sentence to the second check described in [EDITORIAL_APPROVAL_POLICY.md](EDITORIAL_APPROVAL_POLICY.md). `findings <id>` lists what the editor must fix. The release gate accepts a circuit only when every displayed sentence is `supported`, once the circuit has been checked this way.

The checker also writes a replacement for every sentence that is not `S` or has a language error (`[{"n": 15, "en": "…", "uk": "…"}]`, empty strings to remove it). `fixes <id> <file>` applies them, and another checker reads only the changed sentences. No separate fixing agent is needed.

Five or six circuits per checker worked best: the passages stay in one reading and the agent finishes in about ten turns.

`review` builds the local page `.grid-atlas/HUMAN_REVIEW.html` with the statements that the second check left open, if any; `decisions <file>` records what the owner exported from it. Agents never write decisions.

## Constructors

Text lives in `docs/editorial/constructors/dossiers/<id>.json`, one source list per sentence. The writer and the checker each read one prepared pack and write one answer file, so an agent finishes in about five to ten turns.

1. `pack <ids>`: archive facts and numbered source sentences. `build <file>` turns the writer's answer into dossiers.
2. `morepack <earlier pack> <ids>`: only source sentences the writer has not seen. `extend <file>` inserts the additions; run it once per file.
3. `checkpack <ids>`: only sentences without a verdict, with their evidence. `accept <file> <checker>` records the verdicts and applies the checker's corrections.
4. `matrix constructors` prints the status table; `review constructors` lists what the second check left open in `docs/editorial/constructors/HUMAN_REVIEW.csv`.
5. `python3 scripts/ingest-constructor-content.py` publishes a dossier to the reader only when every sentence has a `supported` verdict; until then the older manuscript stays.

F1DB groups constructors for display. That grouping is not proof that one team, company or chassis maker succeeded another; a succession needs a source.

Verdicts are bound to the sentence, so an edited sentence loses its verdict and only that sentence is checked again. Deaths, injuries, health and legal matters then need the second check, by an agent that neither wrote nor first checked them:

```sh
node scripts/content-factory.mjs sensitive pack constructors > pack.txt   # open statements with passages from all stored sources
node scripts/content-factory.mjs sensitive accept answers.txt <checker>   # ok | fix | cut, or need | owner when it stays open
node scripts/content-factory.mjs sensitive sample circuits 40 <seed>      # random shown sentences for an audit
```

The result is `AI_VERIFIED`, never a human approval. `tests/editorial-approval-policy.test.mjs` fails while a shown sensitive statement lacks it.

## Seasons

Rules and the answer format: [seasons/PRODUCTION.md](seasons/PRODUCTION.md). The commands are the constructor ones with a year in place of an id: `pack 1976`, `build`, `checkpack`, `accept`, `sensitive pack seasons`, `matrix seasons`. Results come from `docs/editorial/seasons/archive/`, built by `scripts/build-season-facts.py` from an F1DB release. `python3 scripts/ingest-season-content.py` shows a season to readers only when every sentence is checked.

A writer gets the source list before it starts. Look for the famous dispute, accident and rule of the year first: adding a passage after the article is written costs a second round for both the writer and the checker.
