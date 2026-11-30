# Указатель блока spec — Спецификация

Паспорт блока: `src/blocks/spec/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/blocks/spec/index.js (2 строк)

Публичный API блока spec; генерируется tools/imports.js — не править вручную

Объявлений верхнего уровня нет.

### src/blocks/spec/spec.js (159 строк)

Specification (bill of quantities) of the whole project, across levels; the Specification tab

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `specSection` | 40 | э | Registers a section of the specification (see the header) (shell 2, building 1, electrical 1, finishes 1, hvac 1, network 1, plumbing 1) |
| `q2` | 47 | — |  |
| `gather` | 54 | — | Runs the sections over the visible elements and assembles the tables: { T: base tables [title, rows] with the base rows joined in and the f… |
| `xSpec` | 121 | — | The tables filled through put() (rows of the element types, panel, collector, colours …): [title, rows], in the display order |
| `renderSpecLevel` | 126 | — | specification |
| `renderSpec` | 145 | э | Specification tab: all levels of the project (shell 2, views 2, view3d 1) |
| `initSpec` | 150 | э | Wires this module to the page (DOM events, initial UI state) (shell 1) |
