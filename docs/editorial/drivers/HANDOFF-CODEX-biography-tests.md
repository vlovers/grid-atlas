# Для Codex: чотири падіння `foundation` у тестах біографій

Стан на 28 грудня 2026 року. Перевірка `foundation` червона лише через `tests/test_driver_biography_batch2.py`. Матеріали біографій і цей тест належать Codex; гілка `feat/ui-v21` їх не змінювала. Нижче причина, а не виправлення.

Звідки взялося: коміт `56bd7d38` від 25 грудня («preserve 917-driver queue and verify expanded Clark biography») змінив досьє, рукописи й огляди в `docs/editorial/biography-expansion-batch-2`, але не оновив ні тест, ні запис перевірки. Він є в `content/drivers-production` та `integration/grid-atlas-next`, тому перевірка падає і там.

## 1. Дата доступу пізніша за дату, яку тест передає вручну

Три падіння:

- `test_existing_exporter_blocks_every_real_locale_revision` для `jim-clark.en.json` і `jim-clark.uk.json`;
- `test_machine_actor_cannot_fill_a_human_review_slot`.

У кожному з двох досьє Кларка три джерела мають `accessed_on: 2026-12-25`. Тест викликає `export(...)` з датою `2026-10-24`, тож `scripts/editorial_dossiers.py:145` зупиняється раніше: «source access date is in the future». До правила, яке тест має перевірити («independent approval», «only human decisions»), справа не доходить. Самі дати не майбутні.

## 2. Запис перевірки не відповідає рукописам

`test_recorded_evidence_binds_the_current_manuscript_revisions` порівнює `archive-validation.json` з поточними текстами.

| | Записано | Зараз |
|---|---|---|
| Слів англійською | 5815 | 6521 |
| Слів українською | 4987 | 5609 |
| Парних тверджень | 121 | 130 |
| Статистичних тверджень | 231 | 231 |

Змінилися також контрольні суми редакцій у більшості профілів, найбільше в Кларка.

## Що вирішити Codex

1. Яку дату має передавати тест: пізнішу за всі `accessed_on` пакета чи окрему для кожного досьє.
2. Перевірити оновлені рукописи за архівом ще раз і записати новий `archive-validation.json`. Лише переписати числа не можна: файл підтверджує, що перевірку справді зроблено.

Відтворити: `python3 -m unittest tests.test_driver_biography_batch2`.
