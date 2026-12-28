# Historic circuit SVG artwork · pinned source and attribution

**Source collection:** https://github.com/f1db/f1db/tree/v2026.17.0/src/assets/circuits/white-outline

**Upstream artwork:** Jules Roy, https://github.com/julesr0y/f1-circuits-svg

**Declared license:** Creative Commons Attribution 4.0 International (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/

The website vendors **160 unmodified white-outline SVG assets** from the immutable F1DB v2026.17.0 tree. A separate `circuit-layout-manifest.json` records the source path, upstream git blob SHA, artist, license and modification status for every imported SVG. `test_circuit_svg_assets.py` verifies the original Git blob hash of every byte, the exact 160-item identity set and restricted SVG tags and attributes. These assets do not contain race sectors, DRS, speed-trap coordinates or tyre information.

Attribution shown alongside each image: **Outline: Jules Roy · file in F1DB · CC BY 4.0 · changes by Grid Atlas**, with links to the author's repository, the exact file and the licence. Surrounding Grid Atlas CSS (gradient background and drop-shadow) is an original presentation; the SVG payloads are **unmodified**. SVG identity `austin-1.svg` matches `historical_circuit_layouts.external_layout_id=austin-1`; never substitute another layout, including when no linked race exists.

## Rights decision and proof of origin (28 December 2026)

**Decision.** The project owner approved the use of circuit outlines by Jules Roy on Grid Atlas pages under CC BY 4.0, on the condition that the origin of each file is confirmed. A file whose origin is not confirmed stays hidden. The decision covers these SVG outlines only: no photographs, logos or other media.

**Sources checked**

| | Author's repository | F1DB, where the files were taken from |
|---|---|---|
| Address | https://github.com/julesr0y/f1-circuits-svg | https://github.com/f1db/f1db |
| Version | `v2027.1.0`, commit `0996346652a4b0aab8debefc1e06b2adfb0f670f` | `v2026.17.0`, commit `3c980fd510ef97ea0de577aff7ecee193869de65` |
| Licence | `LICENSE`: Creative Commons Attribution 4.0 International; GitHub reports `CC-BY-4.0` | `LICENSE` and README: CC BY 4.0 |
| Credit | the author's own repository | README credits Jules Roy for "Circuit SVG assets"; he also changed files there himself (pull request 116, 14 March 2026) |

**Result: 160 of 160 files confirmed, by two independent proofs**

1. *Exact bytes.* The git blob hash of every file equals the one in the F1DB tree named above. This also proves which layout a file shows.
2. *Same picture.* The author published his repository anew on 6 December 2026 and re-exported the drawings, so the bytes there differ from ours. `scripts/verify-circuit-outline-origin.py` renders both versions of every file and compares the silhouettes: the overlap is at least 0.95 for all 160 (a drawing of another circuit gives about 0.09). Neighbouring layouts of one circuit look almost alike, which is why the first proof is needed as well. `sirius-1` is `sochi-1` in the author's repository; F1DB renamed the circuit on 2 October 2026.

**Two observations, kept for the record**

- The author's `package.json` has no licence field at the checked commits; the licence stands in `LICENSE`.
- F1DB's README defines an unused link, `CC BY Plaintext`, that points to the text of CC BY-SA. The licence file, the visible licence statement and the author's own repository all say CC BY 4.0, so this is taken for a slip in an unused link.

This records what was checked. It is not a legal guarantee against claims of third parties. Attribution does **not** imply approval by or affiliation with the author, FIA or Formula 1.

**How it is enforced**

- `apps/web/src/components/circuit-outline-rights.json` holds the decision and both proofs for every file.
- `apps/web/src/components/circuit-layout-registry.ts` is the only door: every page takes outlines from `CIRCUIT_ARTWORK`, and a file with a missing or different hash, licence, author or shape does not get in. Setting `decision.status` to anything but `approved` hides all of them.
- `apps/web/src/components/circuit-outline-credit.tsx` is the only attribution: author with a link to his repository, the file in F1DB, the licence, and the changes made by Grid Atlas.
- `tests/circuit-outline-rights.test.mjs` guards all three; `tests/browser/circuit-outline.ts` checks the pages.

**Changes made by Grid Atlas.** The SVG files are unmodified. Around and over them the site adds styling (size, background, shadow) and, on corner maps, interactive markers and turn numbers. The attribution says so on every page.

The SVGs represent **layout shape only**, not surveyed engineering maps or independently proven geographical geometry. The on-page timeline and per-race measurements remain F1DB-sourced and tied to their historical events. Do not add guessed sectors, elevation or 3D models to these images. Corner markers are allowed only from the checked corner reference, with numbers from a dated map (`docs/editorial/circuit-corners/`). Modern DRS terminology is not applicable to F1 2026, which uses Overtake Mode and active aerodynamics.

All SVGs are local static assets; no runtime fetch from GitHub, fonts, raster assets or external scripts. When updating the pinned F1DB release, repeat source licence review, check every SVG, run `python3 scripts/verify-circuit-outline-origin.py <clone of the author's repository> --write`, update the manifest, and run Foundation, Web and real-archive CI.
