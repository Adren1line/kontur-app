# Указатель блока kernel — Ядро

Паспорт блока: `src/blocks/kernel/BLOCK.md`. Таблица: объявление — строка в файле — экспорт (э — через index.js блока / используется другими блоками, в — только внутри блока, — нет) — описание (первое предложение комментария над объявлением; для экспорта в скобках блоки-потребители и число их модулей). «Регистрация» — запись в реестр (XT, defineTools, specSection, checkRule, afterChange, migrate.step, …). Читать функцию: `Read` с `offset` = строка.

### src/core/bus.js (69 строк)

bus — the event bus of the kernel: blocks announce what happened (emit) and other blocks react (on) without importing each other

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `bus` | 15 | э | Event bus of the kernel (mep 3, plumbing 2, assembly 1, building 1, catalog 1, electrical 1, furniture 1, model 1, routing 1) |

### src/core/env.js (45 строк)

Environment: DOM handles of the main canvas and command input, colour constants, math constants

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `APP_VER` | 7 | э | Version of the program (shown in «Справка → О программе» and on the logo) (io 1, shell 1) |
| `INPUT` | 9 | э | Input scale: pick and snap radii in px are multiplied by k (touch screens — larger) (view2d 2, model 1, shell 1) |
| `TAU` | 10 | э | (plumbing 9, drafting 8, electrical 8, building 6, furniture 4, geometry 4, hvac 4, catalog 2, io 2, routing 2, view2d 2, views 2, assembly 1, finishes 1, network 1, shell 1, view3d 1) |
| `D2R` | 11 | э | (building 8, drafting 8, plumbing 5, shell 5, assembly 3, furniture 3, commands 2, hvac 2, io 2, view2d 2, view3d 2, views 2, electrical 1, routing 1, uikit 1) |
| `$` | 12 | э | (shell 29, view3d 7, plumbing 5, building 4, furniture 4, drafting 3, uikit 3, views 3, finishes 2, io 2, spec 2, electrical 1, hvac 1, mep 1) |
| `cv` | 13 | э | (shell 5, io 1, view2d 1, views 1) |
| `cin` | 14 | э | (shell 12, building 2, plumbing 2, commands 1, drafting 1, electrical 1, hvac 1, io 1, uikit 1, view2d 1, view3d 1) |
| `ctx` | 16 | э | The 2D context everything on the plan draws to; swapped temporarily to render sheets off-screen (swapCtx) (building 22, drafting 10, electrical 7, views 7, finishes 6, hvac 6, plumbing 6, furniture 5, network 3, commands 2, routing 2, view2d 2, assembly 1, heating 1, model 1, view3d 1) |
| `swapCtx` | 17 | э | (views 2, io 1) |
| `TFONT` | 22 | э | (building 8, views 8, electrical 4, finishes 3, hvac 2, network 2, routing 2, commands 1, drafting 1, model 1, view2d 1, view3d 1) |
| `C` | 23 | э | (building 11, drafting 5, furniture 5, hvac 5, electrical 3, network 3, plumbing 2, views 2, commands 1, finishes 1, heating 1, io 1, shell 1, view2d 1) |
| `DS` | 44 | э | (drafting 3, model 1, views 1) |
| `HAS3` | 45 | э | (shell 2, view3d 2, views 2, io 1) |

### src/core/fonts.js (148 строк)

Fonts of the drawing text and dimensions: the register (built-in, Windows by name, old ones), the CSS stack with a fallback for every font, the weight of a tex…

| Имя | Строка | Экспорт | Описание |
|---|---|---|---|
| `FONT_DEFAULT` | 10 | э | The font of new projects and of the program for drawing text (shell 2, model 1) |
| `FONT_LEGACY` | 12 | э | The font that old projects were drawn with (not embedded; a system font if present): stays for them until the owner changes it (model 1) |
| `FONT_REG` | 24 | э | Register of fonts (shell 2, drafting 1) |
| `FONT_ARCH_PENDING` | 57 | э | The place of the architectural (drawing) font is taken: «ГОСТ тип А / Б» (GOST 2.304, OpenGOST under SIL OFL, src/fonts/OFL-OpenGOST.txt) (shell 1) |
| `fontShown` | 59 | э | Name of a font for a list (the Russian label of the drawing fonts, else the family name) (drafting 1, shell 1) |
| `FONT_GROUPS` | 61 | э | Headings of the groups in the font lists (drafting 1, shell 1) |
| `FONT_WEIGHTS` | 67 | э | Weights offered for a text: [value, name] (drafting 2) |
| `fontReg` | 75 | — | Register entry of a font by name (undefined for a name outside the register) |
| `fontStack` | 77 | э | CSS family list of a font: its name and the fallbacks (shell 1) |
| `fontWeight` | 82 | э | Weight of a text or a dimension style: wt, else bold → 700, else 400. (drafting 2, view2d 1) |
| `fontKeepsLook` | 87 | э | True for the fonts the owner chooses (built-in, Windows by name): the plan keeps them as they are instead of the narrow slanted CAD font (drafting 1, view2d 1) |
| `fontCss` | 92 | э | CSS font of a text object { font, wt \| bold, ital } at px pixels (shell 2, drafting 1, model 1, view2d 1) |
| `fontInstalled` | 100 | э | True when the browser has the font: a built-in one always; a system one by the width of a test line against the generic fonts (the usual me… (shell 2, drafting 1) |
| `fontHooks` | 119 | э | Callbacks of the loading of a font (the plan redraws itself when a font arrives) (shell 1) |
| `ensureFont` | 125 | э | Asks the browser to load a built-in font in the weight and slant (a canvas does not load a font by itself): once per combination; when it h… (drafting 1, furniture 1, shell 1, view2d 1) |
| `fontFaceCss` | 141 | э | The @font-face rules of the built-in fonts as the page carries them ('' without the page): for the markup that is printed or saved (furniture 1, shell 1, views 1) |
