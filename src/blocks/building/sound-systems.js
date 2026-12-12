/**
 * blocks/building/sound-systems.js
 *
 * Soundproofing systems of the manufacturer (task 14 of the roadmap) as DATA over the existing machinery: wall systems are
 * templates of the wall-type constructor (CTPL, `t.ac` = system id), floor systems are rows of the «ТН-ПОЛ» table for the floor
 * build-up (FLK `tflor` + screed), ceiling systems are the options `ac` / `achg` of a Knauf frame ceiling. Rw / ΔLnw / ΔLw and
 * thicknesses are only the ones of the source document (`src`), nothing is calculated here. What a document does not give is
 * `null` (see MISSING-sn1.md, «База знаний Контур/10 Производители/ТехноНИКОЛЬ/Звукоизоляция — системы.md»).
 *
 * Source of every number below: ТехноНИКОЛЬ, «Инструкция по монтажу систем звукоизоляции внутренних конструкций с применением
 * материалов ТЕХНОНИКОЛЬ» (TN.RU, версия 2025), page numbers in `pg`.
 */
import { fmt } from '../../core/geom.js';

/** The source document of the systems (for the properties and the knowledge base). */
export const SND_SRC =
  'ТехноНИКОЛЬ, «Инструкция по монтажу систем звукоизоляции внутренних конструкций…», TN.RU, версия 2025';

/** Plate of stone wool ТЕХНОАКУСТИК / ТЕХНОФЛОР: 1200 × 600 mm, 0,72 m² (nav.tn.ru, pages of the products). */
export const SND_PLATE = { w: 1200, l: 600 };

/** Tested base of the wall systems: aerated concrete D500, 100 mm (Rw 34 dB), p. 17. */
const BASE = [{ k: 'mat', m: 'Газобетон D500', th: 100 }];
/** Frame layer of the Стандарт systems: ПС profile, step 600, the plate of ТЕХНОАКУСТИК inside, free-standing. */
const frameStd = (prof, th) => ({ k: 'frame', p: prof, step: 600, fix: 'free', brk: 'none', ins: 'tnak', insTh: th });
const gap = { k: 'air', th: 5, n: 'Зазор профиля до стены (3–5 мм)' };
/** One layer of sheathing of the board `b`. */
const sh = b => ({ k: 'board', b });

/**
 * Wall systems. `layers` — the constructor layers from side A (room) to side B (base wall). total = thickness of the system
 * by the document (sheets + plate, without the base and the gap); Rw — dB by the document for the tested base.
 */
export const SND_WALLS = {
  'tn-wall-std-50-1': {
    n: 'ТН-СТЕНА Акустик Стандарт · плиты 50 · ГКЛ 1 слой',
    Rw: 58,
    total: 62.5,
    pg: '14–16',
    layers: [sh('gkl125'), frameStd('ps50', 50), gap, ...BASE]
  },
  'tn-wall-std-50-2': {
    n: 'ТН-СТЕНА Акустик Стандарт · плиты 50 · ГКЛ 2 слоя',
    Rw: 59,
    total: 75,
    pg: '14–16',
    layers: [sh('gkl125'), sh('gkl125'), frameStd('ps50', 50), gap, ...BASE]
  },
  'tn-wall-std-100-1': {
    n: 'ТН-СТЕНА Акустик Стандарт · плиты 100 · ГКЛ 1 слой',
    Rw: 58,
    total: 112.5,
    pg: '14–16',
    layers: [sh('gkl125'), frameStd('ps100', 100), gap, ...BASE]
  },
  'tn-wall-std-100-2': {
    n: 'ТН-СТЕНА Акустик Стандарт · плиты 100 · ГКЛ 2 слоя',
    Rw: 59,
    total: 125,
    pg: '14–16',
    layers: [sh('gkl125'), sh('gkl125'), frameStd('ps100', 100), gap, ...BASE]
  },
  'tn-wall-exp-30-1': {
    n: 'ТН-СТЕНА Акустик Экспресс (бескаркасная) · ТЕХНОАКУСТИК ПРОФ 30 · ГКЛ',
    Rw: 50,
    total: 42.5,
    pg: '16–17',
    glue: true,
    layers: [sh('gkl125'), { k: 'ins', i: 'tnakp', th: 30 }, ...BASE]
  },
  'tn-wall-exp-30-2': {
    n: 'ТН-СТЕНА Акустик Экспресс (бескаркасная) · ТЕХНОАКУСТИК ПРОФ 30 · ГВЛ + ГКЛ',
    Rw: 54,
    total: 55,
    pg: '16–17',
    glue: true,
    layers: [sh('gkl125'), sh('gvl125'), { k: 'ins', i: 'tnakp', th: 30 }, ...BASE]
  },
  'tn-wall-exp-50-1': {
    n: 'ТН-СТЕНА Акустик Экспресс (бескаркасная) · ТЕХНОАКУСТИК ПРОФ 50 · ГКЛ',
    Rw: 53,
    total: 62.5,
    pg: '16–17',
    glue: true,
    layers: [sh('gkl125'), { k: 'ins', i: 'tnakp', th: 50 }, ...BASE]
  },
  'tn-wall-exp-50-2': {
    n: 'ТН-СТЕНА Акустик Экспресс (бескаркасная) · ТЕХНОАКУСТИК ПРОФ 50 · ГВЛ + ГКЛ',
    Rw: 55,
    total: 75,
    pg: '16–17',
    glue: true,
    layers: [sh('gkl125'), sh('gvl125'), { k: 'ins', i: 'tnakp', th: 50 }, ...BASE]
  }
};

/**
 * Floor systems «ТН-ПОЛ Акустик Проф» (p. 19, table p. 21): the plate (ТЕХНОФЛОР СТАНДАРТ / ПРОФ) of `plate` mm under a
 * screed of `scr` mm (ЦПС or an assembled one); total = plate + screed by the document; dLnw — dB.
 */
const SND_FLOORS = [
  { id: 'tn-pol-s30-cps40', pl: 'tflor', plate: 30, scr: 40, kind: 'cps', total: 70, dLnw: 32 },
  { id: 'tn-pol-s40-cps40', pl: 'tflor', plate: 40, scr: 40, kind: 'cps', total: 80, dLnw: 34 },
  { id: 'tn-pol-s30-cps60', pl: 'tflor', plate: 30, scr: 60, kind: 'cps', total: 90, dLnw: 34 },
  { id: 'tn-pol-s30-gvl20', pl: 'tflor', plate: 30, scr: 20, kind: 'asm', total: 50, dLnw: 28 },
  { id: 'tn-pol-s40-gvl20', pl: 'tflor', plate: 40, scr: 20, kind: 'asm', total: 60, dLnw: 29 },
  { id: 'tn-pol-p30-cps60', pl: 'tflorp', plate: 30, scr: 60, kind: 'cps', total: 90, dLnw: 32 },
  { id: 'tn-pol-p30-cps80', pl: 'tflorp', plate: 30, scr: 80, kind: 'cps', total: 110, dLnw: 32 }
];
/** Minimum thickness of the reinforced cement-sand screed on the plate by the document (p. 19–20), mm. */
export const SND_SCREED_MIN = 40;

/**
 * Ceiling systems «ТН-ПОТОЛОК Акустик Каркас» (p. 21, 88–90) on a Knauf frame ceiling with ONE layer of ГКЛ: plate of
 * `plate` mm; Rw and ΔLw by the tests. The hanger step 400–1200 mm by the weight of the sheathing (p. 88).
 */
export const SND_CEIL = {
  'tn-ceil-50': { n: 'ТН-ПОТОЛОК Акустик Каркас · плиты ТЕХНОАКУСТИК 50', plate: 50, Rw: 67, dLw: 28 },
  'tn-ceil-100': { n: 'ТН-ПОТОЛОК Акустик Каркас · плиты ТЕХНОАКУСТИК 100', plate: 100, Rw: 69, dLw: 32 }
};
/** Allowed hanger step of the acoustic ceiling, mm (p. 88). */
export const SND_HANG = [400, 1200];
/** Depth of the ПП 60/27 profile of the frame ceiling, mm (the catalogue of the constructor). */
export const SND_PP = 27;

/**
 * The system of a custom wall type: its data when the type carries `ac` and its layers are still the ones of the system
 * (an edited stack no longer has the rating of the document), else null.
 * @param {object|null} t wall type (S.wtypes item)
 * @returns {{id:string, n:string, Rw:number, total:number, pg:string, glue?:boolean}|null}
 */
export function sndWallSys(t) {
  const s = t && t.ac ? SND_WALLS[t.ac] : null;
  if (!s || t.kind !== 'custom') return null;
  return JSON.stringify(t.layers) === JSON.stringify(s.layers) ? { id: t.ac, ...s } : null;
}

/**
 * The row of the floor table for a floor zone: exact plate and screed thickness (the screed is the computed mean).
 * @param {{pl:string, plate:number, scr:number}} q plate id (`tflor` / `tflorp`), plate and screed thickness, mm
 * @returns {object|null}
 */
export function sndFloorRow(q) {
  return SND_FLOORS.find(r => r.pl === q.pl && r.plate === q.plate && r.scr === Math.round(q.scr)) || null;
}

/**
 * Rating line of a ceiling with `ac` for the properties and the spec: Rw / ΔLw hold for ONE layer of ГКЛ only.
 * @param {{ac?:string, layers?:number, sheet?:string}} e ceiling
 * @returns {{sys:object, ok:boolean, text:string}|null}
 */
export function sndCeilInfo(e) {
  const s = e && e.ac ? SND_CEIL[e.ac] : null;
  if (!s) return null;
  const ok = (e.layers || 1) === 1 && e.sheet === 'ГКЛ';
  return {
    sys: s,
    ok,
    text: ok ? `Rw ${s.Rw} дБ, ΔLw ${s.dLw} дБ` : 'Rw / ΔLw в документе — только для 1 слоя ГКЛ'
  };
}

/** One-line description of a wall system for the properties: «Rw 58 дБ · 62,5 мм (по документу)». */
const sndWallLine = s => `Rw ${s.Rw} дБ · система ${fmt(s.total)} мм без основания (стр. ${s.pg})`;
