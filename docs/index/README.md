# Указатель кода docs/index

Назначение: найти место правки по документации, не читая исходники целиком. Путь: задача → блок → функция с точной строкой → `Read` с `offset` и `limit` только этой функции. Файлы создаёт `tools/doc-index.js`; вручную не правятся.

| Файл | Что внутри |
|---|---|
| `<блок>.md` | по каждому файлу блока: назначение (шапка), таблица объявлений — функции, классы, экспорты, регистрации — со строкой, признаком экспорта и описанием |
| `commands.md` | команды командной строки: имя, псевдонимы, раздел и группа палитры, конструктор команды с файлом и строкой |
| `types.md` | типы элементов: имя, блок-владелец, запись `XT.<тип>`, хуки записи и их функции |
| `doc-keys.md` | ключи документа `S`: хозяин, функции записи, чужие записи, читатели |
| `hooks.md` | точки расширения: afterChange, guardChange, afterAdd, afterRestore, docDefaults, uiHooks, migrate.step, события bus, specSection, checkRule, хуки XT |

Блоки: [agent](agent.md), [assembly](assembly.md), [building](building.md), [catalog](catalog.md), [checks](checks.md), [commands](commands.md), [drafting](drafting.md), [electrical](electrical.md), [finishes](finishes.md), [furniture](furniture.md), [geometry](geometry.md), [heating](heating.md), [hvac](hvac.md), [io](io.md), [kernel](kernel.md), [mep](mep.md), [model](model.md), [network](network.md), [plumbing](plumbing.md), [routing](routing.md), [samples](samples.md), [shell](shell.md), [spec](spec.md), [uikit](uikit.md), [view2d](view2d.md), [view3d](view3d.md), [views](views.md).

## Как обновлять

- `npm run docs:index` — перегенерировать указатель после правки кода (строки сдвигаются); `npm test` содержит `node tools/doc-index.js --check` и падает, если указатель устарел.
- Описание функции — первое предложение JSDoc или однострочного комментария вплотную над объявлением. Новая функция без описания роняет `--check`: допустимы только функции из `tools/doc-baseline.json`.
- `node tools/doc-index.js --update-baseline` убирает из базы описанные и удалённые функции; `--update-baseline --add-new` добавляет новые без описания (осознанно, как `node tools/boundaries.js --update`).
- Паспорт блока (назначение, инварианты, API, зависимости) — `src/blocks/<блок>/BLOCK.md`; указатель его дополняет, а не заменяет.

## Сводка

| Показатель | Значение |
|---|---|
| Модулей | 486 |
| Блоков | 27 |
| Функций верхнего уровня | 6695 |
| …из них с описанием | 4937 (73,7 %) |
| …без описания | 1758 |
| Экспортируемых функций | 2888 |
| …из них с описанием | 2194 (76,0 %) |
| Команд | 189 |
| Типов элементов | 68 |
| Ключей документа S | 61 |
