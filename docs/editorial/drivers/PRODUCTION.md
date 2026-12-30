# Drivers: how a biography is written and checked

Style: [EDITORIAL_STYLE.md](../EDITORIAL_STYLE.md) and [MOTORSPORT_GLOSSARY.md](../MOTORSPORT_GLOSSARY.md). Sensitive claims: [EDITORIAL_APPROVAL_POLICY.md](../EDITORIAL_APPROVAL_POLICY.md). Tools: [CONTENT_FACTORY.md](../CONTENT_FACTORY.md). Order of work: `tiers.json`. State of all 921: `DRIVERS.csv`.

## What a biography is

A life told as a story, not a career table with verbs. The page around it already shows every season, result, team-mate and total. Say a number only where it explains something.

- **One idea holds the article together**: the contradiction, the gift, the piece of luck, the decision that made this person unlike the others. Choose it before writing.
- **The opening belongs to this driver alone**: a decision, a scene that a source describes, a paradox. Never a birth date, never "X was one of the...", never "Few drivers...". Neighbouring biographies never open alike.
- **Cover, as far as the sources go:** origins and how racing began; the road to Formula 1; the teams and why they came and went; the races and seasons that mattered; achievements; setbacks and turning points; the end of the career; the later life; what remained. Order them as the story needs, and leave out what the sources do not tell. Do not say "little is known": tell what is known and stop.
- **People.** Team-mates, rivals, engineers and team owners belong in a biography when a source says what passed between them. A relationship, a motive or a feeling is a claim with a source, usually with its speaker named.
- **Accidents, deaths, illness, family tragedy, courts:** plainly, briefly, only as far as the passages go, with no detail for effect. A driver's life is not told as a road to their death.
- **Careers outside the championship** (Le Mans, Indianapolis, rallying, business, the war) often matter more than the starts. Drivers of the Indianapolis 500 between 1950 and 1960 belong to the American story: explain in half a sentence that the race counted towards the championship.
- A driver who never started is still a person with a road to that entry. Tell that.

| Tier | English words | Shape |
|---|---|---|
| S legends | 1,500-2,500, up to 3,000 if every paragraph earns it | 5-8 chapters |
| A winners, long careers | 800-1,500 | 4-6 chapters |
| B podiums, poles, 30 starts | 300-800 | 2-4 chapters |
| C all others | 80-300 | 1-2 chapters |

The material decides; coverage of the life matters more than a count, and thin sources give a short article. A guide is never reached with padding.

## Evidence

`content-factory.mjs pack <id>` prints: F1DB facts (every season and result, v2026.23.0); `UK NAMES`; `DRAFT` lines of the older research (an idea of what matters, never proof, and never to be copied: rewrite); `KNOWN` lines, checked sentences of race, season and team articles with the passages they rest on (use the fact and its numbers, not the wording); and numbered `SOURCE` passages.

- F1DB proves entries, results, grid places, points, team-mates, dates of birth and death. It never proves a motive, a character, a friendship, a contract or a private circumstance. Its cause of retirement is a label, not a diagnosis.
- A count in a source (wins, starts, poles) that differs from F1DB is replaced by the F1DB figure or left out. "First", "only", "youngest", "most" need a passage that says so **and** no F1DB line against it, and are dated if they could have changed ("until 2008").
- Sources that contradict each other on a fact of the life (birthplace, age, the first race): prefer the one nearest to the event or the person, say in half a sentence that accounts differ when it matters, and record it in a `!` line.
- `formulaonehistory.com` and other sites without named authors are good for the outline of a career. A striking claim that only they carry is left out or named as theirs.
- Quotations exact, short, with the speaker named, at most three in a long article. In Ukrainian a quotation is translated.
- Living people: no health, family or money details beyond what they or a reputable publisher made public in connection with the career.

## Output

```
@jo-siffert
# English chapter title | Український заголовок
English sentence. || Українське речення. [a12 c3 f1db]
! a limit of the sources or a contradiction, one line
? a question that stays open
```

One sentence pair a line, each with its own references. The first `#` is the title of the first chapter; the driver's name stands above it on the page, so no title repeats it. Every chapter needs at least one published source. Name in full at first mention every other driver, team and circuit that has a page (`Pedro Rodríguez`, `Rob Walker`): the site links that first mention by itself, from the canonical identifiers. Nothing is linked by hand.

## Roles

Writer, literary editor, checker, second checker of sensitive sentences. Nobody checks a text they wrote or edited, and nobody edits a checker's answers. For tier C the checker also does the literary edit. The result is `AUTOMATED_CHECK_PASSED`: every sentence supported by an AI checker, sensitive ones `AI_VERIFIED`. It is **not** a human approval, and no biography reaches the public page until the editor decides (`OWNER-DECISIONS.md`).
