# Контур — замеры скорости

Стенд: `npm run -s build && node tools/perf.js --scale 1,2,4 --md docs/PERF.md --label vX`. Цифры зависят от машины — сравнивать прогоны только на одной машине. Время в мс, если не указано иное. Проект — тестовый дом «villa» (391 элемент) и его копии рядом (×2, ×4).

- `frame_all` — кадр плана, все разделы; `frame_arch` — раздел «Архитектура»; `frame_zoom6` — все разделы при увеличении ×6 (большая часть дома за краем экрана).
- `cursor` — движение курсора (подсветка и привязка).
- `edit_sync` — сама правка (снимок для отмены + `changed`); `frame_after_edit` — первый кадр после неё; `longest_task` — самая длинная задача страницы за 2,5 с после правки (всё, что дольше 50 мс, пользователь замечает).
- `enter3d_s` — вход в 3D до готовой сцены, с; `longest_task_3d` — самая длинная пауза страницы при этом; `build3d_ms` — работа построения (сумма порций), `build3d_slice_max` — самая длинная порция.
- Стенд рисует 3D программно (SwiftShader, без видеокарты): кадр сцены там идёт секунды, поэтому `enter3d_s` и `longest_task_3d` на стенде определяются отрисовкой, а не построением. Для построения смотреть `build3d_ms` и `build3d_slice_max`.

## v59.20 · villa (до ТЗ, замеры для ТЗ)

| | ×1 |
|---|---|
| frame_all | 25 |
| frame_arch | 10 |
| frame_zoom6 | 23 |
| cursor | 2 |
| frame_after_edit | 190–240 |
| enter3d, самый длинный кусок | 5400 |
| triangles_k | 1230 |

## v59.21 · villa

| | ×1 | ×2 |
|---|---|---|
| elements | 391 | 782 |
| frame_all | 29.5 | 46.3 |
| frame_arch | 11.6 | 8.4 |
| frame_zoom6 | 31.2 | 38.2 |
| cursor | 2.1 | 3.8 |
| snapshot_KB | 193 | 384 |
| edit_sync | 4.6 | 11.7 |
| frame_after_edit | 49.2 | 154.8 |
| longest_task | 179 | 435 |
| long_tasks | 54 179 | 166 435 60 |
| enter3d_s | 24.7 | 28.2 |
| longest_task_3d | 5119 | 9565 |
| drawables | 4556 | 9052 |
| triangles_k | 1234 | 2446 |
| materials | 388 | 398 |

## v59.26 (3D) · villa

| | ×1 |
|---|---|
| elements | 391 |
| frame_all | 22.3 |
| frame_arch | 11 |
| frame_zoom6 | 14.1 |
| cursor | 2.1 |
| snapshot_KB | 193 |
| edit_sync | 3.2 |
| frame_after_edit | 49.9 |
| longest_task | 159 |
| long_tasks | 53 159 |
| enter3d_s | 49.7 |
| build3d_ms | 2114 |
| build3d_slice_max | 102 |
| longest_task_3d | 2657 |
| drawables | 4556 |
| triangles_k | 1234 |
| materials | 388 |

## v59.26 (план, ×2 ×4) · villa

| | ×2 | ×4 |
|---|---|---|
| elements | 782 | 1564 |
| frame_all | 31.9 | 18.8 |
| frame_arch | 7.8 | 16.9 |
| frame_zoom6 | 3.4 | 10.9 |
| cursor | 3.4 | 6.5 |
| snapshot_KB | 384 | 767 |
| edit_sync | 8.3 | 11.8 |
| frame_after_edit | 103.1 | 73.6 |
| longest_task | 240 | 883 |
| long_tasks | 111 240 | 85 883 |
