# Editorial approval policy

Owner decision, 2026-12-25. The owner approves the standards below, not each historical sentence. It extends the decision of 2026-12-01 about circuits to all encyclopedia text. Merge, deploy, publication to a database and image rights still need the owner.

## What makes a text ready

| Step | Recorded as |
|---|---|
| Every shown sentence is supported by a passage in a stored source or by the pinned F1DB release, read by an agent that did not write it | `verdict: supported` with URL, offset and checksum |
| EN and UK say the same, with the same numbers | `structural_check: passed` |
| Every sensitive sentence passed the second check below | `sensitive.status: AI_VERIFIED` |
| No unresolved material contradiction in the shown text | nothing left with `owner` in the queue |

A dossier with all four is `EDITORIAL_READY`. These are results of automated and AI checks. They are never written or shown as `HUMAN_APPROVED`, and no human name is attached to them.

## Sensitive sentences

Deaths, injuries, accidents, health, insolvency, courts and accusations. A mention alone does not need a person. It needs:

1. an authoritative primary source (official body, court or company record, the circuit or team on its own history, a participant's own words, a journalist's report from the time), **or** two independent reliable publishers. Two pages of one publisher, or a page that copies another, are one source;
2. direct support of the sentence itself. A shared keyword is not evidence;
3. neutral wording, with no guess about cause, guilt or motive;
4. correct year, place and context.

A detail that cannot be confirmed is removed, and the rest stays. One unconfirmed sentence never holds back a category.

## What still goes to the owner

Disputed accusations, legal claims about a person, and contradictions that neutral wording cannot resolve. Such a sentence is left out of the reader text until the owner decides.

## Audit

After a package is finished, a different agent re-reads a random sample and the riskiest sentences against the sources. If errors repeat, the whole package is checked again. The result and the sample size are published with the package.

## Names

`docs/editorial/names/uk-name-registry.json` holds one Ukrainian spelling per name. Other spellings are search aliases and may not appear in reader text; a test enforces this.
