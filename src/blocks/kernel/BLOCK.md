# Блок kernel — Ядро

Слой: 0. Зависит от: — (нет).

## Назначение

Ядро: шина событий `bus` (on, off, emit). Блоки сообщают о происшедшем через emit и реагируют через on, не импортируя друг друга.

Второй файл — `env.js`: дескрипторы DOM основного холста и строки ввода команд, цветовые и математические константы, версия программы.

Блок не содержит логики документа и не зависит ни от одного другого блока.

<!-- auto:begin -->
<!-- Раздел создаётся командой `node tools/block-docs.js`; правьте block.json и код, а не этот текст. -->

## Данные

Ключей документа `S` в собственности нет.

Типов объектов в собственности нет.

## Публичный API

Экспорты файлов блока, которые импортируют другие блоки (в скобках — число импортирующих модулей). Остальные экспорты (0 из 29) используются только внутри блока.

| Имя | Модуль | Используют |
|---|---|---|
| `bus` | `src/core/bus.js` | mep (2), plumbing (2), assembly (1), building (1), catalog (1), electrical (1), furniture (1), model (1), routing (1) |
| `$` | `src/core/env.js` | shell (29), view3d (7), plumbing (5), building (4), furniture (4), drafting (3), uikit (3), views (3), finishes (2), io (2), spec (2), electrical (1), hvac (1), mep (1) |
| `APP_VER` | `src/core/env.js` | io (1), shell (1) |
| `C` | `src/core/env.js` | building (11), drafting (5), furniture (5), hvac (5), electrical (3), network (3), plumbing (2), views (2), commands (1), finishes (1), heating (1), io (1), shell (1), view2d (1) |
| `cin` | `src/core/env.js` | shell (12), building (2), plumbing (2), commands (1), drafting (1), electrical (1), hvac (1), io (1), uikit (1), view2d (1), view3d (1) |
| `ctx` | `src/core/env.js` | building (22), drafting (10), electrical (7), views (7), finishes (6), hvac (6), plumbing (6), furniture (5), network (3), commands (2), routing (2), view2d (2), assembly (1), heating (1), model (1), view3d (1) |
| `cv` | `src/core/env.js` | shell (5), io (1), view2d (1), views (1) |
| `D2R` | `src/core/env.js` | building (8), drafting (8), plumbing (5), shell (5), furniture (3), commands (2), electrical (2), hvac (2), io (2), view2d (2), view3d (2), views (2), assembly (1), routing (1), uikit (1) |
| `DS` | `src/core/env.js` | drafting (3), model (1), views (1) |
| `HAS3` | `src/core/env.js` | shell (2), view3d (2), views (2), io (1) |
| `INPUT` | `src/core/env.js` | view2d (2), model (1), shell (1) |
| `swapCtx` | `src/core/env.js` | views (2), io (1) |
| `TAU` | `src/core/env.js` | plumbing (9), drafting (8), electrical (8), building (6), furniture (4), geometry (4), hvac (4), catalog (2), io (2), routing (2), view2d (2), views (2), assembly (1), finishes (1), network (1), shell (1), view3d (1) |
| `TFONT` | `src/core/env.js` | building (8), views (8), electrical (4), finishes (3), hvac (2), network (2), routing (2), commands (1), drafting (1), model (1), view2d (1), view3d (1) |
| `ensureFont` | `src/core/fonts.js` | drafting (1), furniture (1), shell (1), view2d (1) |
| `FONT_ARCH_PENDING` | `src/core/fonts.js` | shell (1) |
| `FONT_DEFAULT` | `src/core/fonts.js` | shell (2), model (1) |
| `FONT_GROUPS` | `src/core/fonts.js` | drafting (1), shell (1) |
| `FONT_LEGACY` | `src/core/fonts.js` | model (1) |
| `FONT_REG` | `src/core/fonts.js` | shell (2), drafting (1) |
| `FONT_WEIGHTS` | `src/core/fonts.js` | drafting (2) |
| `fontCss` | `src/core/fonts.js` | shell (2), drafting (1), model (1), view2d (1) |
| `fontFaceCss` | `src/core/fonts.js` | furniture (1), shell (1), views (1) |
| `fontHooks` | `src/core/fonts.js` | shell (1) |
| `fontInstalled` | `src/core/fonts.js` | shell (2), drafting (1) |
| `fontKeepsLook` | `src/core/fonts.js` | drafting (1), view2d (1) |
| `fontShown` | `src/core/fonts.js` | drafting (1), shell (1) |
| `fontStack` | `src/core/fonts.js` | shell (1) |
| `fontWeight` | `src/core/fonts.js` | drafting (2), view2d (1) |

## Зависимости

Слой: 0. Объявлено в `depends`: нет. Колонка «Импортов» — модулей блока / имён.

Модули блока не импортируют другие блоки.

## Нарушения границ

Нарушений границ нет (`node tools/boundaries.js`).

## События

Излучает: нет.

Слушает: нет.

## Карта файлов

| Файл | Строк | Назначение (первое предложение шапки) |
|---|---|---|
| `src/core/bus.js` | 69 | bus — the event bus of the kernel: blocks announce what happened (emit) and other blocks react (on) without importing each other |
| `src/core/env.js` | 45 | Environment: DOM handles of the main canvas and command input, colour constants, math constants |
| `src/core/fonts.js` | 148 | Fonts of the drawing text and dimensions: the register (built-in, Windows by name, old ones), the CSS stack with a fallback for every font, the weight of a tex… |

Итого: 3 модулей, 262 строк.
<!-- auto:end -->

## Инварианты

- Слушатели события вызываются синхронно, в порядке подписки (core/bus.js).
- Исключение в одном слушателе записывается через console.error и не останавливает остальных (core/bus.js).
- Версия программы задаётся в core/env.js; она показывается в «Справка → О программе» и на логотипе (core/env.js).
- Общее правило модулей (ARCHITECTURE, раздел 1) действует и здесь: при загрузке модуль только объявляет, а одна функция определяется один раз.

## Типовые задачи → куда смотреть

- подписка на событие или её снятие → src/core/bus.js (on, off)
- публикация события → src/core/bus.js (emit)
- общий холст и контекст рисования → src/core/env.js
- версия программы → src/core/env.js

## Тесты

`npm test -- kernel` — тестов в блоке по tests/blocks.json: 2.
