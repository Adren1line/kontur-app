---
title: SolidCraft — моделирование для Контура
source: README SolidCraft (github.com/bherbruck/solidcraft), пакет PyPI solidcraft 0.60.1, проверка в среде 2026-12-10; слова владельца
retrieved: 2026-12-10
program: SolidCraft 0.60.1
used_by: [.claude/skills/solidcraft/SKILL.md, tools/sc-obj.js, docs/MODELS.md]
version: уточнить
---

# SolidCraft — моделирование для Контура

Владелец (2026-12-10): «Подключай и добавь инструкцию к моделированию в нем».

- SolidCraft — открытый параметрический CAD на Rust: эскизы с зависимостями, тела по дереву операций, STEP/OBJ/STL/GLB, управление командами из Python и по MCP (`solidcraft-cli mcp`, `--connect` — к запущенной программе). Поверхности, чертежи, CAM, расчёты пока отложены (версия 0.60.1).
- Работа: в облачной среде — пакет Python `solidcraft` (установлен с разрешения владельца, CLI 134 МБ кэшируется); на компьютере владельца — программа + MCP-сервер в приложении Claude.
- Правила моделирования для Контура и путь в библиотеку моделей — скилл `.claude/skills/solidcraft/SKILL.md`; переходник OBJ → OBJ + MTL — `tools/sc-obj.js`.
- Проверено: плита 60×40×8 с отверстием Ø6 — `.sc`, STEP, OBJ, GLB; OBJ после переходника читается `tools/model-inspect.js`.
