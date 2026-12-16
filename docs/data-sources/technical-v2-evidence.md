# Technical Encyclopedia V 2 — primary evidence batch

Checked 16 December 2026. This batch contains 58 source-located assertions(43 known values,15 explicit unknowns) for seven new chassis and four engines. It does not create approval metadata. Existing 39 Honda pilot assertions remain separate. Each extraction hashes subject/property/variant/year/value/unit/conditions and its precise source section. Hashes describe factual extractions rather than remoteHTML bytes. No photographs or articles are reproduced.

## Inspected primary sources

- [Williams FW 09 / Honda](https://global.honda/en/F 1/machine/1984_WilliamsHondaFW 09/): wheelbase,mass,designer,gearbox,monocoque; RA 164 E architecture,capacity,aspiration and conditional power.
- [Williams FW 11 / Honda](https://global.honda/en/F 1/machine/1986_WilliamsHondaFW 11/): physical table and RA 166 E technical table.
- [Williams FW 11 B / Honda](https://global.honda/en/F 1/machine/1987_WilliamsHondaFW 11 B/): physical table and RA 167 E technical table.
- [Lotus 99 T / Honda](https://global.honda/en/F 1/machine/1987_Lotus 99 T/): physical table,designer,active suspension caveat,application-specific RA 167 E output.
- [Lotus 100 T / Honda](https://global.honda/en/F 1/machine/1988_LotusHonda 100 T/): physical table,gearbox,passive suspension and application-specific RA 168 E power.
- [McLaren MP 4/1 / team heritage](https://www.mclaren.com/racing/heritage/formula-1/cars/1981-formula-1-mclaren-mp 4-1/): designer and construction. No unqualified first-ever claim imported.
- [Porsche 804 / Porsche Museum](https://newsroom.porsche.com/en/press-kits/Porsche-Museum/Porsche-Typ-804.html): mass,structure and museum car's engine specification. Engine facts are attached to the source-described car,not inferred canonical 753 fitment.

## Semantic review notes

The two RA 167 E power claims remain separate variants: Williams 1050 PS@11600 rpm and Lotus lower bound 1000 PS@12000 rpm. Their test/boost conditions are not established. RA 164 E 660 PS is explicitly a lower bound. Porsche power retains 132 kW instead of interpreting the source's 180 HP label. Honda mass conditions are unspecified and are not presented as regulated minimums. Unknown dimensions remain SQLNULL on import. Lotus active suspension is not asserted for every race. A typo in the Lotus 100 T narrative("1998") is not imported: year applicability comes from its 1988 title/specification context and pinned identity.

Ferrari's official F 2004 page returned a JavaScript/bot challenge; no specifications were invented from it. Expansion to other priority manufacturers remains research work. These 58 assertions are an enrichment checkpoint,not eleven complete historical dossiers or a 100-car completion claim.

## Reproduction

```sh
python 3 packages/data-importer/import_technical_assertions.py --dataset data/technical-research/v 2-primary.json --archive "$ARCHIVE" --checksums "$CHECKSUMS" --dry-run
```

Actual result:58 assertions,15 unknown,unapproved_research. Exact source subjects validated against the canonical pinned catalogue. Independent historical review is still required before any public use.
