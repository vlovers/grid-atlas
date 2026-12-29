# Публікація, відкликання й розширення медіатеки

Права підтверджує тільки людина. Жодна команда тут не робить commit, merge або deploy. Усі команди виконувати з кореня робочої копії.

```sh
PARTS="docs/media/media-factory/batch-500 $(ls -d docs/media/media-factory/library/*)"
F1DB=/tmp/grid-atlas-f1db/f1db-json-splitted.zip
```

У zsh замість `$PARTS` писати `${=PARTS}`.

## 1. Приймання

```sh
node scripts/media_factory/acceptance-page.mjs .grid-atlas/media/web .grid-atlas/media/acceptance.html $F1DB $PARTS
open .grid-atlas/media/acceptance.html
```

- У черзі 491 фото: 188 рекомендованих обкладинок і 303 портрети. Два з них, фото Баттона з Гран-прі Канади 2011 року, додано 29 грудня. Спершу йдуть фото головної сторінки, далі обкладинки, потім другі фото.
- Для підтвердження потрібні позначка про перегляд доказів і причина. Відхилене фото звільняє місце наступному.
- Прогрес лишається в браузері після кожної дії; сторінка відкривається там, де ви зупинилися. «Зберегти у файл» створює `decisions-<дата>.json`, а «Відкрити збережене» повертає рішення з файлу.
- Рішення спільні зі сторінкою всієї медіатеки `review.html`, якщо обидві відкриті в тому самому браузері з тієї самої папки.
- Якщо запис змінився після рішення, рішення скасовується.

Якщо `web/` або `acceptance.html` перенести чи відкрити в іншому браузері, прогрес узяти з файлу.

## 2. Файли підтверджених фото

```sh
node scripts/media_factory/pipeline.mjs .grid-atlas/media/web decisions.json $F1DB .grid-atlas/media/files $PARTS --cache .grid-atlas/media/originals
node scripts/media_factory/pipeline.mjs - - - .grid-atlas/media/files --check
```

| Папка | Що в ній |
|---|---|
| `originals/` | файли джерела, лише для читання; SHA-1 звірено із записом, SHA-256 збережено в `index.json` |
| `site/media/` | підписана копія, байт у байт та, яку бачила людина |
| `sizes/` | AVIF і WebP шириною 480, 960, 1440, 1920, 2560 px і мініатюра 320 px, без збільшення й обрізання |
| `manifest.json`, `ATTRIBUTION.md` | контрольні суми, автор, ліцензія, джерело, зв'язки, хто й коли підтвердив |

- **Час:** сервер віддає безіменному клієнту близько 9 оригіналів за 10 хвилин, тож 489 файлів потребують приблизно 9,5 години. Роботу можна зупинити й запустити знову. Обмеження не обходити.
- Pipeline зупиниться, якщо зв'язки не збігаються з F1DB. Якщо файл на Commons замінили або він не схожий на підписану копію, це фото пропускається з поясненням.
- Оригінали поза Commons треба покласти в `--cache` вручну під назвою `<sha1>.jpg`. Таких записів 25, серед пріоритетних їх немає.
- `sizes/` сайт поки не використовує: [що потрібно від UI](ui/README.md).

## 3. Публікація

Працювати в окремій гілці від актуальної інтеграційної гілки.

```sh
node scripts/media_factory/promote.mjs .grid-atlas/media/web decisions.json $PARTS --root <копія сайту>          # план, нічого не змінює
node scripts/media_factory/promote.mjs .grid-atlas/media/web decisions.json $PARTS --root <копія сайту> --write
cd <копія сайту>
node scripts/validate-media-registry.mjs --as-of РРРР-ММ-ДД
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Змінюються лише `publication.json`, `docs/media/pilot-identities.json` і `apps/web/public/media/`. Усе перевіряється до першого запису; чужі записи лишаються на місці. Можна публікувати частинами: порядок обкладинок щоразу складається заново.

**Перша публікація зупинить CI, і це очікувано.** 12 тестів інтеграційної гілки вимагають порожнього реєстру або мають фіксовану дату, ранішу за перевірку фото. У тому самому PR їх треба свідомо оновити, не послаблюючи перевірки прав:

- `tests/circuit-completion-matrix.test.mjs`: перегенерувати матриці;
- `tests/content-media-coverage.test.mjs`, `tests/editorial-media-intake.test.mjs`, `tests/editorial-preview-quality.test.mjs`, `tests/visual-media-foundation.test.mjs`;
- `tests/media-batch-290.test.mjs` (2), `tests/media-first-wave-decisions.test.mjs` (2), `tests/media-readiness.test.mjs`, `tests/media-registry.test.mjs`, `tests/media-research-batch.test.mjs`.

Далі людина переглядає PR і сторінки двома мовами. Після merge і deploy файли до сховища надсилає `media-sync` (`infra/ops.py` інтеграційної гілки).

## 4. Відкликання

```sh
node scripts/media_factory/withdraw.mjs --by "Ім'я" --reason "причина" --root <копія сайту> <id> [<id>…]          # план
node scripts/media_factory/withdraw.mjs --by "Ім'я" --reason "причина" --root <копія сайту> --write <id> [<id>…]
```

- Запис отримує стан `withdrawn`, файл видаляється, причина йде до `withdrawals.json`. Підпис рецензента лишається в історії. Обкладинкою стає наступне фото.
- Цей `id` більше не публікується. Виправлене фото потребує нового запису й нового приймання.
- Після deploy **вручну** видалити файл зі сховища фото й очистити кеш Cloudflare для його адреси: `media-sync` нічого не видаляє.
- Потім перевірити, що сторінка не просить файл, а його адреса не відповідає. Уже завантажені читачами копії відкликати неможливо.
- Прибрати рішення про це фото з `decisions.json` і повторити крок 2: оптимізовані розміри зникнуть, оригінал лишиться.

## 5. Розширення

Масовий збір зупинено рішенням власника 29 грудня 2026 року. Рідкісні фото шукати після отримання ключа Europeana.

1. Нову частину додати за [інструкцією](README.md#як-додати-наступну-частину): збір, перегляд, `finalize.py`, `canonical.py`, `apply_review.py`.
2. Готові частини й файли в `web/` не перестворювати: зміна байтів скасовує рішення.
3. Якщо головна сторінка або історії сайту змінилися, оновити місця: `node scripts/media_factory/placement.mjs <копія сайту> $F1DB`.
4. Перестворити обидві сторінки приймання й [пакет UI](ui/README.md).
5. Якщо сайт перейшов на новий випуск F1DB, додати його SHA-256 до `RELEASES` в `identities.mjs`, оновити числа в підписах (`refresh_facts.py <старий> <новий> <частини>`) і перевірити зв'язки збиранням пакета. Змінені підписи треба підтверджувати заново.
