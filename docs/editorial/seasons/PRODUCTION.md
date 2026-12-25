# Seasons: how an article is written and checked

Style: [EDITORIAL_STYLE.md](../EDITORIAL_STYLE.md). Sensitive claims: [EDITORIAL_APPROVAL_POLICY.md](../EDITORIAL_APPROVAL_POLICY.md). Tools: [CONTENT_FACTORY.md](../CONTENT_FACTORY.md). The model for the voice is the article on 1976.

## Writer

Input: one pack a season (`content-factory.mjs pack --cap=130000 <year>`): F1DB lines, the research draft (`NOW`), numbered source sentences. Read it once, find the story, then write.

- **Story, not calendar.** Choose what made this year unlike any other and build the article around it. Leave out races that change nothing. Cover where it matters: what people expected in the spring, rule changes, the decisive engineering idea, the rivalry, the turning point, how the title was settled, what stayed afterwards.
- 1,000-2,000 English words for an ordinary season, 2,000-3,500 for the greatest, and only as many as the sources carry. Five to eight chapters whose titles belong to this year alone.
- Everything comes from the pack. Memory is a reason to look, not a source. If two sources disagree, use what F1DB or the primary source supports and name the difference in a `!` line.
- Points, wins and dates come from F1DB lines. Do not retell tables.
- Never state that somebody cheated, lied or is to blame as a fact of ours; say who said it. Deaths and injuries only as far as the passages go.
- At most three short quotations in an article, exact, with the speaker named. In Ukrainian a quotation is translated.
- Ukrainian is written, not translated: natural word order, no calques. Spelling of names as in the reader text already published: search `apps/web/src/components/editorial/constructor-encyclopedia.json` and `docs/editorial/names/uk-name-registry.json`.

Output, one file a season:

```
@1976
# English chapter title | Український заголовок
English sentence. || Українське речення. [a12 c3 f1db]
! limitation of the sources, one line
? question that stays open
```

One sentence a line, both languages with the same facts and numbers. References are passage numbers, plus `f1db` for the archive lines. Every chapter needs at least one published source. Before `build`, read the whole article aloud in both languages against the ten points of the style standard and rewrite what fails. `build <file>` prints words that are not in the evidence: check each one.

## Checker

Never the writer of that article. Input: `checkpack <year>`: each sentence with only the passages it names. For every sentence ask whether the passages say this, all of it, and whether both languages say the same. A cause, a superlative, "first", "only" and "never" need words in a passage or F1DB lines that prove them. Then read the article once as a reader.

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
