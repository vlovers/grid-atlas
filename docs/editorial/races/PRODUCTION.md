# Races: how a story is written and checked

Style: [EDITORIAL_STYLE.md](../EDITORIAL_STYLE.md) and [MOTORSPORT_GLOSSARY.md](../MOTORSPORT_GLOSSARY.md). Sensitive claims: [EDITORIAL_APPROVAL_POLICY.md](../EDITORIAL_APPROVAL_POLICY.md). Plan and order: [PLAN_1172.md](PLAN_1172.md).

## What a race story is

The season article explains the year; the race story tells the day. It has its own subject: a strategy call, a turning point, an engineering answer, an unlikely result, a person, a rule put to the test. A reader who has just read the season must learn something new here.

- The page above and below the story shows the podium, the classification, the laps and the retirements. Do not retell them. A result or a gap appears only when it explains the story.
- One idea a story. Choose it before writing; leave out what does not serve it.
- The first sentence belongs to this race alone. Neighbouring races never open alike: vary between a person, a decision, a machine, a sound or sight that a source describes, a rule, a contradiction. Never the weather by default, a date, "the race at...", or "X arrived at...".
- Do not explain the championship again. One clause of context is enough; the season article is one click away.
- Say why: why the call worked, what the car could do that others could not, what the stewards relied on.
- A lesser known fact the sources carry is worth more than the known one.
- Neutral in disputes; quotations exact, short, with the speaker named, at most two.

| Tier | Words in English | Shape |
|---|---|---|
| A | 400-700, more for an exceptional race | 2-4 chapters |
| B | 200-350 | 1-2 chapters |
| C | 80-150 | one chapter, one idea |

The material decides. A story that is told ends. A C race with a real story may grow, a thin A race shrinks.

Reports written at the time are the best evidence and never the text: the story is told in our own words and order, with at most two short attributed quotations. Unit conversions are checked. An interesting historical detail is not cut to save length.

A long story makes clear why the race matters: what was at stake, what decided it, what followed. A legendary race has no upper limit. A short note may rest on one unusual fact. Technology is explained in half a sentence for a newcomer and keeps the detail an expert looks for.

## Input and output

`content-factory.mjs pack <1976-09>...` prints for each race the F1DB facts, the scout's angle, `SEASON` lines (checked sentences of the season article with their passage numbers: use the fact and its numbers, not the wording), `KNOWN` facts of other articles, and numbered passages. The answer has the format of the seasons:

```
@1976-09
# English headline of the story | Український заголовок
English sentence. || Українське речення. [a12 c3 f1db]
```

The first `#` is the headline of the whole story. Paragraphs of about five sentences are made by the page. No round marks.
F1DB counts stops during a red flag as pit stops, and its cause of retirement is a label, not a diagnosis.

## Roles

Scout, writer, literary editor, checker, second checker, as for the seasons ([PRODUCTION.md](../seasons/PRODUCTION.md)). Nobody checks a text they wrote or edited. One agent works on one tier at a time, so that the cost of a tier is measured.

A sensitive sentence that the second checker rewrote is read by a third one before it is published; the ingest enforces it. A sensitive detail that only one publisher carries names that publisher (`named`); the core of a death, a guilt or an accusation always needs a primary source or two publishers.
