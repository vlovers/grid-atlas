# Grid Atlas 2.0 у застосунку

Затверджений візуальний еталон: [версія 2.1](direction-v21/README.md). Цей документ описує, як її перенесено в `apps/web`.

## Де що лежить

| Частина | Файли |
|---|---|
| Кольори, шрифти, теми | `app/tokens.css`, `app/fonts.css`, `components/atlas/theme-script.tsx` |
| Шапка, мобільне меню | `components/editorial/site-header.tsx`, `components/atlas/site-menu.tsx` |
| Спільні частини сторінок | `components/kit/`: розділ, ряд чисел, вкладки-читач, навігація розділами, контур, фото, таблиця |
| Українські назви | `content/names.ts`, `content/place-names.ts`; словники створює `scripts/build-web-names.py` |
| Гран-прі | `app/[locale]/races/[id]`, `components/race/` |
| Сезон | `app/[locale]/seasons/[year]`, `components/season/` |
| Траса | `components/editorial/circuit-production-page.tsx`, `components/circuit/` |
| Команда | `app/[locale]/constructors/[id]`, `components/team/` |
| Пілот | `components/driver/driver-showcase.tsx`, `components/driver/career.tsx` |
| Головна | `app/[locale]/page.tsx`, `components/home/`; вибір редакції — `content/home-selection.ts` |
| Каталоги, `/races`, `/seasons`, пошук | `components/catalogue.tsx`, `components/atlas/catalogue.module.css` |

Кожен шаблон один на всі сутності свого виду. Розділ без даних не показується, а не стоїть порожнім.

## Правила, вбудовані в код

- **Альтернативний фінал чемпіонату** (`lib/title-race.ts`) рахує лише за таблицею очок того самого сезону: 1991–2018 і 2025–2026. До 1991 року діяло відкидання результатів, у 2019–2024 було очко за найшвидше коло, тому там розрахунку немає. Якщо таблиця не відтворює реальні очки гонки, блок теж зникає.
- **Епохи команди** не вигадуються: графік підсвічує роки, які названо в тексті розділу.
- **Моменти пілота** (`content/driver-moments.json`) — розділи перевірених історій Гран-прі, де про пілота йдеться найбільше: щонайбільше один на сезон і дев'ять загалом. Рахунок згадок лише відбирає розділ, він не оцінює пілота.
- **Напарники** порівнюються тільки за гонками, де обидва стартували за одного конструктора.
- **Контури трас** проходять через реєстр прав; на сторінці завжди є підпис автора.

## Фотографії: місця для Media Factory

Єдиний вхід — `components/media/publication.json`. Сторінка бере фото функцією `photosOf(subject)`, і вона віддає лише записи, що пройшли `publicationProblems` з підтвердженням прав людиною. Зараз реєстр порожній, тому фото немає ніде.

| Предмет у реєстрі | Перше фото | Наступні |
|---|---|---|
| `race` | обкладинка Гран-прі, картка на головній | між розділами історії, далі галерея; фото гонок також ілюструють сезон |
| `driver` | обкладинка профілю, портрет на головній | поруч із моментами кар'єри, далі біля команд, галерея |
| `constructor` | широка обкладинка, картка на головній | поруч із розділами історії, галерея |
| `circuit` | фотоархів траси | галерея |

Порядок записів у реєстрі є порядком на сторінці. Обкладинці потрібен горизонтальний кадр від 1600 px, портрету на головній — такий, що витримує обрізання 3:4. Окремого предмета «сезон» немає навмисно: сезон ілюструють фото його гонок.

Знімки з тютюновим брендингом лишаються кандидатами до окремої юридичної перевірки й у `publication.json` не потрапляють.

## Старі компоненти без ужитку

Їх не видалено: потрібен окремий дозвіл. Головні групи: `components/atlas/{career-signature,comparison-launcher,connection-preview,season-browser}`, `components/driver/{driver-season-chart,showcase.module.css}`, `components/editorial/{archive-highlights,archive-plate,circuit-cover,circuit-layout-gallery,circuit-newcomer-guide,circuit-reading-journey,race-cover,race-story,record-graphic}`, `components/stories/{archive-journey,archive-rhythm,race-classification,race-constructor-field,story-card,story-rail,story-reader}`, старі `*.module.css` біля маршрутів. Частину з них читають тести.

## Знімки

Реальний застосунок на базі F1DB v2026.23.0, без фотографій: [production/](production/). Назва файлу: сторінка, ширина, тема, мова.
