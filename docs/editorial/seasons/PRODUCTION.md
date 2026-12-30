# Seasons: how an article is written and checked

Style: [EDITORIAL_STYLE.md](../EDITORIAL_STYLE.md). Sensitive claims: [EDITORIAL_APPROVAL_POLICY.md](../EDITORIAL_APPROVAL_POLICY.md). Tools: [CONTENT_FACTORY.md](../CONTENT_FACTORY.md). The model for the voice is the article on 1976.

## Scout

Collects sources before anything is written, for about ten neighbouring seasons. Text of articles is not its business.

1. Read the F1DB lines of the season (`docs/editorial/seasons/archive/`, first 3 lines and the teams) and name for yourself: the main dispute, the fatal or serious accidents, the rule of the year, the engineering idea, one good story away from the title fight.
2. `reuse <years>` lists pages that are already cached. Then two or three web searches a season for what is missing. Best: contemporary Motor Sport reports and season reviews, long features, makers' own heritage pages, statements of the FIA. Never Wikipedia, forums, fan wikis or result databases.
3. `fetch` them. Keep a page only if it is readable and says something about this year; look with `find <url> <word>` instead of reading it all.
4. A death, injury, ruling, insolvency or accusation that the article cannot leave out needs two publishers, or the primary document. Find the second one now.
5. For races that decide the story: `https://www.grandprix.com/races/<adjective>-gp-<year>.html`, three to five a season, slowly.
6. Append the kept addresses to `.grid-atlas/season-sources.json` (`{"1951": [...]}`; never remove or reorder), ten to sixteen a season, the most useful first.

## Writer

Input: one pack a season (`content-factory.mjs pack --cap=130000 <year>`): F1DB lines, the research draft (`NOW`), numbered source sentences. Read it once, find the story, then write.

- **Story, not calendar.** Choose what made this year unlike any other and build the article around it. Leave out races that change nothing. Cover where it matters: what people expected in the spring, rule changes, the decisive engineering idea, the rivalry, the turning point, how the title was settled, what stayed afterwards.
- **Not only the champion.** Every article carries at least one story of another driver, a small team, an engineer, an official or a private entrant, where the sources have one worth telling.
- **Explain the technology where it appears**, in half a sentence and in plain words: what ground effect, a double diffuser, turbo lag or an active suspension does and why it mattered on the road. No glossary, no lecture.
- **Neutral in disputes.** Each side's account, the decision and its grounds; no verdict of ours, no loaded verb.
- Do not list one race after another. If three paragraphs in a row begin with a Grand Prix, the structure is wrong.
- About 900-1,600 English words for an ordinary season, more for the few that changed the sport, and only as many as the sources carry. Stop when the story is told. four to eight chapters whose titles belong to this year alone.
- Everything comes from the pack. Memory is a reason to look, not a source. If two sources disagree, use what F1DB or the primary source supports and name the difference in a `!` line.
- Points, wins and dates come from F1DB lines. Do not retell tables.
- Never state that somebody cheated, lied or is to blame as a fact of ours; say who said it. Deaths and injuries only as far as the passages go.
- At most three short quotations in an article, exact, with the speaker named. In Ukrainian a quotation is translated.
- Ukrainian is written, not translated: natural word order, no calques. `Гран-прі` is masculine (`перший Гран-прі`). Team names keep Latin letters and are feminine (`Ferrari виграла`), a car model is feminine too. Spelling of names as in the reader text already published: search `docs/editorial/names/uk-name-glossary.json` first (drivers by F1DB id, circuits, people), once for all names of your seasons.
- Name a driver in full at the first mention in both languages (`Jochen Rindt`, `Йохен Ріндт`); the site turns that mention into a link to the driver's page. The same happens by itself with teams and circuits.
- Mark the round: `R7` among the references of every sentence that tells something about round 7 of the season (numbers are in the F1DB lines). These marks later give each Grand Prix its own facts.

Output, one file a season:

```
@1976
# English chapter title | Український заголовок
English sentence. || Українське речення. [a12 c3 f1db R7]
! limitation of the sources, one line
? question that stays open
```

One sentence a line, both languages with the same facts and numbers. References are passage numbers, plus `f1db` for the archive lines. Every chapter needs at least one published source. Before `build`, read the whole article aloud in both languages against the ten points of the style standard and rewrite what fails. `build <file>` prints words that are not in the evidence: check each one.

## Literary editor

Not the writer, and before the claim check. Reads each language on its own as a finished article and repairs what a native motorsport journalist would not write, by the "Native language", "Voice" and "Literary edit" sections of the style standard and the [glossary](../MOTORSPORT_GLOSSARY.md). Changes wording, rhythm, order inside a sentence and headings; may split a sentence that carries too much or merge two thin ones. Never changes a fact, a number, a name, the degree of certainty, the attribution, a reference or a round mark, and adds nothing. A sentence that already sounds right stays as it is.

## Checker

Never the writer of that article. Input: `checkpack <year>`: each sentence with only the passages it names. For every sentence ask whether the passages say this, all of it, and whether both languages say the same. A cause, a superlative, "first", "only" and "never" need words in a passage or F1DB lines that prove them. Then read the article once as a reader.

Keep the round marks (`R7`) in a corrected sentence. Leave a sentence alone when it is right and merely not how you would write it.

Output, one file:

```
@1976
ok 1-5 7 9
h 14
fix 6 | English || Українською [a12 f1db]
drop 8
? question
```

`h` marks sentences about death, injury, a legal matter, money trouble or an accusation, in addition to `ok` or `fix`. Prefer a small correction that keeps the voice to a cut, but never keep an unsupported word for its charm. If the needed passage may be elsewhere in the pack, search the pack before cutting.
