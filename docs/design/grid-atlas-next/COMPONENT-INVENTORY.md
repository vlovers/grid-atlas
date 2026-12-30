# Компоненти: зберегти, об'єднати, замінити

Пораховано за графом імпортів від сторінок: 75 файлів компонентів, 4646 рядків. Стилі: 57 файлів CSS, 248 різних кольорів, 186 значень розміру шрифту, 20 точок зламу (найчастіша 700 px). У `tokens.css` уже є основа змінних, але більшість модулів її обходить.

## Зберегти логіку, переодягнути

| Компонент | Чому |
|---|---|
| `editorial/circuit-corner-map`, `circuit-corner-explorer` | новий, перевірений на трьох ширинах; має текстову заміну |
| `editorial/race-story`, `season-history`, `constructor-history` | однакова будова статті, перевірка цілісності тексту, посилання в тексті. Основа єдиного шаблону статті |
| `history-atlas/workbench`, `flow-network` | доступна мережа зі станом в адресі |
| `time-machine/comparison-stage` | справжнє порівняння двох років |
| `participation/history`, `atlas/career-map` | часова смуга «команда × рік» |
| `championship-table`, `editorial/archive-table`, `stories/race-classification` | таблиці з правильними заголовками й клавіатурою |
| `media/*` | правила ліцензій і підписів. Чекають на перші фото |
| `circuit-layout-registry`, `circuit-outline-credit` | єдиний вхід і єдиний підпис для контурів трас. Нові шаблони беруть контур лише звідси |
| `seo-breadcrumbs`, `lib/seo`, `lib/entity-seo`, `lib/sitemap` | від них залежать адреси й індексація |

Шар перевірки даних (`*-bundle.ts`, `*-data.ts`, `*-encyclopedia.ts`) не чіпати: він не дає показати неперевірений або змінений текст.

## Об'єднати

| Стало б | Тепер окремо |
|---|---|
| **Стаття** (зміст, розділи, джерела, зв'язки) | `race-story`, `season-history`, `constructor-history`, `circuit-dossier-sections`, `circuit-narrative`, `stories/published-chapters`, розмітка моментів |
| **Титул сторінки** | `editorial/primitives` (EditorialHero), `race-cover`, `circuit-cover`, `record-graphic`, `archive-plate` |
| **Рядок фактів** | `identity-facts`, `discovery/quick-facts`, статистика титулів, `archive-highlights` |
| **Шкала років** | `participation/history`, `career-map`, `career-era-rail`, `career-timeline`, `career-signature`, `driver-season-chart` |
| **Пов'язане** | `related-journeys`, `archive-journey`, `discovery-cards`, `connection-preview`, переходи всередині статей |
| **Каталог** | `catalogue`, `archive-features`, `circuit-catalogue-features`, `season-browser` |
| **Мережа зв'язків** | `history-atlas/flow-network` (259 рядків) і `explorer-graph` (754 рядки) малюють те саме |
| **Сторінка траси** | `circuits/[id]/page.tsx` для шести нових трас і `circuit-production-page` для решти 72 |

## Замінити

- `editorial/site-header`, `atlas/navigation`: дев'ять рівнозначних пунктів без пошуку й мобільного меню.
- `driver/driver-showcase` (257 рядків): дванадцять розділів незалежно від кар'єри. Потрібні повний і компактний варіанти.
- `stories/race-constructor-field`: синя сітка, яка повторює класифікацію.
- `editorial/record-reading-note` і повторювані застереження: одна сторінка «Як читати дані» та короткі примітки біля чисел.
- `editorial/circuit-corner-guide`, `circuit-numbered-diagram`: попередник карти поворотів. Лишається лише для трас без нового довідника.

## Не використовується жодною сторінкою

Вісім компонентів: `circuit-newcomer-guide`, `circuit-archive-brief`, `circuit-extra-stories`, `story-reader`, `story-card`, `story-header`, `archive-rhythm`, `circuit-visual-proposal`. Крім них, 17 допоміжних файлів `.ts`, переважно `stories/editorial-*`.

Граф бачить лише імпорти сторінок. Частину цих файлів можуть читати тести або скрипти, тому перед видаленням потрібна окрема перевірка й дозвіл власника. Зараз нічого не видалено.
