# Указатель блока kernel — Ядро

Паспорт блока: `src/blocks/kernel/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/core/bus.js (69 строк)

bus — the event bus of the kernel: blocks announce what happened (emit) and other blocks react (on) without importing each other

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `bus` | 15 | э | Event bus of the kernel (plumbing 2, catalog 1, model 1) |

### src/core/env.js (45 строк)

Environment: DOM handles of the main canvas and command input, colour constants, math constants

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `APP_VER` | 7 | э | Version of the program (shown in «Справка → О программе» and on the logo) (io 1, shell 1) |
| `INPUT` | 9 | э | Input scale: pick and snap radii in px are multiplied by k (touch screens — larger) (view2d 2, model 1, shell 1) |
| `TAU` | 10 | э | (plumbing 9, electrical 8, drafting 7, building 6, furniture 4, geometry 4, hvac 4, catalog 2, io 2, routing 2, view2d 2, views 2, finishes 1, network 1, shell 1, view3d 1) |
| `D2R` | 11 | э | (building 8, drafting 8, plumbing 5, shell 5, furniture 3, commands 2, electrical 2, hvac 2, io 2, view2d 2, view3d 2, views 2, routing 1, uikit 1) |
| `$` | 12 | э | (shell 27, view3d 7, plumbing 5, building 4, furniture 4, drafting 3, views 3, finishes 2, io 2, spec 2, uikit 2, electrical 1, hvac 1) |
| `cv` | 13 | э | (shell 5, io 1, view2d 1, views 1) |
| `cin` | 14 | э | (shell 12, building 2, plumbing 2, commands 1, drafting 1, electrical 1, hvac 1, io 1, uikit 1, view2d 1, view3d 1) |
| `ctx` | 16 | э | The 2D context everything on the plan draws to; swapped temporarily to render sheets off-screen (swapCtx) (building 21, drafting 10, electrical 7, finishes 6, hvac 6, plumbing 6, views 6, furniture 5, network 3, commands 2, routing 2, view2d 2, heating 1, view3d 1) |
| `swapCtx` | 17 | э | (views 2, io 1) |
| `TFONT` | 22 | э | (building 8, views 7, electrical 4, finishes 3, drafting 2, hvac 2, network 2, routing 2, commands 1, model 1, view2d 1, view3d 1) |
| `C` | 23 | э | (building 11, drafting 5, furniture 5, hvac 5, electrical 3, network 3, plumbing 2, commands 1, finishes 1, heating 1, io 1, shell 1, view2d 1, views 1) |
| `DS` | 44 | э | (drafting 4, model 2, views 1) |
| `HAS3` | 45 | э | (shell 2, view3d 2, views 2, io 1) |
