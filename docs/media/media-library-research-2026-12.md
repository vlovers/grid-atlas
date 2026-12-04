# Historical media library — research batch of 4 December 2026

Status: **research only. Twelve candidates, zero approved, zero published.** Every record in
[`batch-2026-12-research.json`](batch-2026-12-research.json) is `status: candidate`, `review: null`, has empty
`delivery`, and is rejected by `selectMediaCollection` (asserted by `tests/media-batch-2026-12.test.mjs`).
No image bytes are committed. No generated image is used or represented as photography.

## Candidates

| id | subject | year | creator (as shown on Commons) | licence | size | source |
|---|---|---|---|---|---|---|
| `senna-mp4-6-phoenix-1991` | driver:ayrton-senna | 1991 | wileynorwichphoto | CC BY 2.0 | 3980×2678 | [file page](https://commons.wikimedia.org/wiki/File:Ayrton_Senna_McLaren_MP4-6_1991_United_States.jpg) |
| `senna-mp4-8-silverstone-1993` | driver:ayrton-senna | 1993 | Martin Lee from London, UK | CC BY-SA 2.0 | 2339×1353 | [file page](https://commons.wikimedia.org/wiki/File:Ayrton_Senna_-_Mclaren_MP4-8_at_the_1993_British_Grand_Prix_(32844043794).jpg) |
| `ferrari-312t-monza-1975` | constructor:ferrari | 1975 | Ercole Colombo | Public domain | 2235×1393 | [file page](https://commons.wikimedia.org/wiki/File:1975_Italian_GP_-_Niki_Lauda_-_Ferrari_312T.jpg) |
| `ferrari-312t-silverstone-1975` | constructor:ferrari | 1975 | Gillfoto | CC BY-SA 3.0 | 1000×625 | [file page](https://commons.wikimedia.org/wiki/File:Ferrari_312T_Pits_JPGP_75_16.jpg) |
| `mclaren-mp4-7a-museum-1992` | constructor:mclaren | 1992 | Dima Moroz | CC BY 2.0 | 1258×913 | [file page](https://commons.wikimedia.org/wiki/File:McLaren_MP4_7A_of_Ayrton_Senna,_1992.jpg) |
| `mclaren-mp4-4-goodwood` | constructor:mclaren | 1988 | Bahnfrend | CC BY-SA 4.0 | 3008×2000 | [file page](https://commons.wikimedia.org/wiki/File:1988_McLaren-Honda_MP4_4_Goodwood,_2009_(01).jpg) |
| `mercedes-w196-fangio-demo` | constructor:mercedes | 1986 | Lothar Spurzem | CC BY-SA 2.0 de | 984×769 | [file page](https://commons.wikimedia.org/wiki/File:Fangio-MB-W196-3lMotor-1986.jpg) |
| `mercedes-w196-goodwood` | constructor:mercedes | 1954 | Bahnfrend | CC BY-SA 4.0 | 1797×2252 | [file page](https://commons.wikimedia.org/wiki/File:1954_Mercedes-Benz_W196_Goodwood,_2009_(01).jpg) |
| `williams-fw14b-frost` | constructor:williams | 1992 | Andrew & Alan Frost from Essex, United Kingdom | CC BY 2.0 | 5472×3648 | [file page](https://commons.wikimedia.org/wiki/File:Williams_FW14B_(35029084126).jpg) |
| `williams-fw14b-merrett` | constructor:williams | 1992 | David Merrett from Daventry, England | CC BY 2.0 | 5458×3629 | [file page](https://commons.wikimedia.org/wiki/File:1992_Williams_FW14B_(49379465223).jpg) |
| `monza-parabolica-1971` | circuit:monza | 1971 | Unknown author | Public domain | 2742×3534 | [file page](https://commons.wikimedia.org/wiki/File:1971_Monza_1000Kms_-_Porsche_917_K_at_Parabolica.jpg) |
| `monza-start-1975` | circuit:monza | 1975 | Rainer W. Schlegelmilch | Public domain | 2234×1398 | [file page](https://commons.wikimedia.org/wiki/File:1975_Italian_GP_race_start_-_Niki_Lauda_%26_Clay_Regazzoni_(Ferrari_312T).jpg) |

Subjects use F1DB identifiers (verified against the imported archive: `mercedes`, `williams`, `mclaren`, `monza`).
The Mercedes identity is the F1DB constructor `mercedes`; the W196 images show the 1954–55 era and must be captioned as such.

## What the research did and did not establish

* Exact Commons file page, creator string, licence short name and URL, pixel size, page revision (`oldid`) and original SHA-1 were read from the Commons API on 2026-12-04.
* The three public-domain items (`ferrari-312t-monza-1975`, `monza-parabolica-1971`, `monza-start-1975`) are tagged `PD-Italy` and `PD-1996` on Commons. That is Commons' assertion; the Italian basis for a news-agency photograph must be confirmed against the agency source before approval.
* Several CC records are scans, museum cars or modern recreations (for example the 1986 Fangio demonstration, Goodwood display cars). Captions must say what the picture shows and when it was taken, never that it is a race photograph of that season.
* Creator strings come from Commons metadata and may omit an upstream Flickr chain; the existing reviewer step reopens the original source.
* Visible sponsor marks and trademarks appear in several frames. Editorial use is the intended context; a reviewer must record that decision.

## Attribution obligations to carry into the registry

CC BY 2.0 / 4.0: creator, licence name and link, source link, and a note of any modification (crop, resize).
CC BY-SA 2.0 / 2.0 de / 3.0 / 4.0: the same, plus the derivative (crop or resize) is shared under the same licence; the caption must say so.
Public domain: no attribution is required legally, but the creator, source and basis are still shown.

## Path from candidate to published (unchanged gates)

1. Reviewer reopens the original source and verifies creator, date, licence and subject identity (existing `approved-imagery-workflow.md`).
2. Bytes are fetched once from the pinned Commons revision, hashed (`content_sha256`), and stored under `apps/web/public/media/` (never hotlinked).
3. UK and EN alt text and captions are written and approved; `review` is filled by a human reviewer who is not the researcher.
4. Only then is the record copied into `publication.json`. `pnpm audit:media` and `tests/public-media-raster.test.mjs` verify the real bytes.

I cannot approve rights, and nothing in this batch has been approved.

## Visual evaluation (private, not shipped)

For design evaluation only, five of the open-licence thumbnails (1200 px) were downloaded to a local scratch folder and injected into
the running constructors page by a Playwright script at screenshot time. The application code, registry and repository are untouched,
and the preview images are not committed. The overlay shows creator and licence on the image, as an approved caption would.
