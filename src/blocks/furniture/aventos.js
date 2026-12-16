/**
 * blocks/furniture/aventos
 *
 * Blum AVENTOS lift of an upper (flap) front, chosen by hand: the kind (cfg.lift), the power mechanism (cfg.liftArt) and the lever (cfg.liftArm).
 * One set of functions for the casework (antresol flap), the kitchen (flap of a wall cabinet) and the furniture of sheets (R13): the data of the kinds
 * (КБ «Blum — подъёмные механизмы AVENTOS», catalogue 2024-2025 pp. 10–69), the hint to the choice, the checks, the rows of the specification and the
 * pick of the model of the library (type `lift`, `liftfix`; the 3D: hw-models.js hwPutLift).
 *
 * Numbers are only from the catalogue (the extract of the knowledge base): what it does not give is null / «уточнить». The power factor LF (PF in the files of
 * Blum) is NOT calculated: the catalogue gives it as a diagram of KH and the weight of the front FG, the diagram is not in the extract. The weight of a
 * front FG is taken from the data of the program (kg / m² of the front type), the handle is not counted (the catalogue counts it twice: a remark in the hint).
 * cfg.lift: '' — no choice (the old row of the specification by the height of the front, no model), 'none' — no lift, else a key of AV_KINDS.
 */
import { libModelsOf } from '../catalog/index.js';

/**
 * @typedef {Object} AvMech
 * @property {string} art article of the catalogue (the pair set)
 * @property {string} [lib] article of the model in the library when it differs (HK-S: .06 of the catalogue, .N6 of the file)
 * @property {[number,number]} [lf] power factor LF range of the set, catalogue
 * @property {[number,number]} [kh] height of the cabinet KH, mm, for which the set is given (HS, HL)
 * @property {[number,number]} [fg] weight of the front FG, kg, for which the set is given (HS)
 * @property {boolean} [tip] «T»: without a spring, for TIP-ON
 * @property {string} [fix] 'euro' (pre-mounted Euro screws) | 'screw' (screws through positioners)
 */
/**
 * @typedef {Object} AvKind
 * @property {string} n name
 * @property {string} how how the front moves (the catalogue)
 * @property {[number|null,number|null]} KH height of the cabinet KH, mm (null — not in the catalogue)
 * @property {number|null} KB width of the cabinet up to, mm
 * @property {number|null} LT minimum inner depth, mm
 * @property {number|null} fg2 maximum weight of the front with two mechanisms, kg (null — by the tables of the levers / mechanisms)
 * @property {AvMech[]} mechs power mechanisms
 * @property {{art:string,kh:[number,number],fg?:[number,number]}[]} [arms] levers (HF, HS, HL: a choice)
 * @property {number} ow opening angle OW of the turn, degrees (catalogue; HS — tilt of the front, HL — none, «уточнить»)
 * @property {(t:number, d:AvMoveDims) => AvPart[]} move motion of the front by the progress t ∈ [0..1] (one function per kind, see avMove)
 * @property {string} src pages of the extract
 * @property {string[]} notes
 */
/**
 * @typedef {Object} AvMoveDims sizes for the motion of the front
 * @property {number} H height of the front, mm
 * @property {number} up how far the lower edge must rise to stand above the top of the cabinet, mm (≥ 0)
 */
/**
 * @typedef {Object} AvPart one rigid part of the front (the whole front, or a half of HF) in the frame of the front: y outwards from the outer face,
 * z up from the top edge (the hinge axis of the turn is y = 0, z = 0); the pose = the turns `steps` one after another (about the points of the CLOSED
 * front, a > 0 — the lower edge goes out and up), then the shift (dy outwards, dz up).
 * @property {string} id 'front' | 'upper' | 'lower' (HF)
 * @property {{a:number,y:number,z:number}[]} steps turns, rad about (y, z)
 * @property {number} dy
 * @property {number} dz
 */
const AV_RAD = Math.PI / 180;
/** HK, HK-S, HK-XS, HKi: a turn about the top edge, the lower edge goes out and up (catalogue: OW 107° / 105°). */
function mvTurn(t, d, ow = 107) {
  return [{ id: 'front', steps: [{ a: ow * AV_RAD * t, y: 0, z: 0 }], dy: 0, dz: 0 }];
}
/**
 * HS top: the front goes up and over the cabinet, tilting its lower edge a little outwards (up & over); the angle 15° and the shift out 0.1·FH are
 * «уточнить» (the catalogue gives the pages of the levers, not the path).
 */
function mvUpOver(t, d) {
  const b = 15 * AV_RAD;
  const dz = Math.max(0, d.up - d.H * (1 - Math.cos(b)));
  return [{ id: 'front', steps: [{ a: b * t, y: 0, z: 0 }], dy: 0.1 * d.H * t, dz: dz * t }];
}
/** HL top: the front goes straight up parallel to itself over the cabinet. */
function mvLift(t, d) {
  return [{ id: 'front', steps: [], dy: 0, dz: d.up * t }];
}
/**
 * HF top: two halves; the upper turns about the top edge by OW2 (116°, catalogue 81°–116°), the lower folds on the hinge between the halves by 150°
 * («уточнить»: the catalogue gives no fold angle) and goes with the upper.
 */
function mvFold(t, d) {
  const ow = 116 * AV_RAD * t;
  return [
    { id: 'upper', steps: [{ a: ow, y: 0, z: 0 }], dy: 0, dz: 0 },
    {
      id: 'lower',
      steps: [
        { a: 150 * AV_RAD * t, y: 0, z: -d.H / 2 },
        { a: ow, y: 0, z: 0 }
      ],
      dy: 0,
      dz: 0
    }
  ];
}
/** @type {Object<string,AvKind>} */
export const AV_KINDS = {
  hki: {
    n: 'AVENTOS HKi (встроенный)',
    how: 'поворот вверх, механизм встроен в боковины (фрезеровка), петли не нужны',
    ow: 107,
    move: mvTurn,
    KH: [null, 600],
    KB: 1800,
    LT: 271,
    fg2: 18,
    mechs: [
      { art: '24K2300', lf: [420, 1610] },
      { art: '24K2300T', lf: [420, 1610], tip: true },
      { art: '24K2500', lf: [930, 2800] },
      { art: '24K2500T', lf: [930, 2800], tip: true },
      { art: '24K2700', lf: [1730, 5200] },
      { art: '24K2700T', lf: [1730, 5200], tip: true },
      { art: '24K2800', lf: [2600, 7800] },
      { art: '24K2800T', lf: [2600, 7800], tip: true }
    ],
    src: 'стр. 12–18',
    notes: ['Третий механизм: LF до +50 %.', 'Толщина боковины 16–25 мм (стр. 12 — «от 16»: уточнить).']
  },
  hf: {
    n: 'AVENTOS HF top (складной)',
    how: 'складной, два фасада на петлях, рычаги',
    ow: 116,
    move: mvFold,
    KH: [480, 1200],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22F2510', lf: [2700, 13500], fix: 'euro' },
      { art: '22F2500', lf: [2700, 13500], fix: 'screw' },
      { art: '22F2810', lf: [10000, 19300], fix: 'euro' },
      { art: '22F2800', lf: [10000, 19300], fix: 'screw' }
    ],
    arms: [
      { art: '22F3200', kh: [480, 610] },
      { art: '22F3500', kh: [600, 910] },
      { art: '22F3900', kh: [840, 1200] }
    ],
    src: 'стр. 20–31',
    notes: [
      'Петель 3 при KB от 1200 мм или FG от 12 кг; 4 при KB 1800 мм или FG от 20 кг.',
      'Данные стр. 22 и 25 в выписке искажены — сверить.'
    ]
  },
  hs: {
    n: 'AVENTOS HS top (откидной)',
    how: 'откидной вверх и назад (up & over), рычаги',
    ow: 15,
    move: mvUpOver,
    KH: [350, 800],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22S2210', kh: [350, 540], fg: [2, 12.5], fix: 'euro' },
      { art: '22S2200', kh: [350, 540], fg: [2, 12.5], fix: 'screw' },
      { art: '22S2510', kh: [480, 660], fg: [2.75, 15.25], fix: 'euro' },
      { art: '22S2500', kh: [480, 660], fg: [2.75, 15.25], fix: 'screw' },
      { art: '22S2810', kh: [650, 800], fg: [3.5, 18.5], fix: 'euro' },
      { art: '22S2800', kh: [650, 800], fg: [3.5, 18.5], fix: 'screw' }
    ],
    arms: [{ art: '22S3500', kh: [350, 800] }],
    src: 'стр. 32–37',
    notes: ['Поперечный стабилизатор не нужен.', 'Третий механизм: FG +50 %.', 'FG — с учётом двойного веса ручки.']
  },
  hl: {
    n: 'AVENTOS HL top (вертикальный)',
    how: 'вертикальный подъём фасада параллельно корпусу, рычаги, поперечный стабилизатор',
    ow: 0,
    move: mvLift,
    KH: [300, 580],
    KB: 1800,
    LT: 264,
    fg2: null,
    mechs: [
      { art: '22L2210', kh: [300, 389], fix: 'euro' },
      { art: '22L2200', kh: [300, 389], fix: 'screw' },
      { art: '22L2510', kh: [390, 580], fix: 'euro' },
      { art: '22L2500', kh: [390, 580], fix: 'screw' }
    ],
    arms: [
      { art: '22L3200', kh: [300, 339], fg: [1.5, 9] },
      { art: '22L3500', kh: [340, 389], fg: [1.75, 10] },
      { art: '22L3800', kh: [390, 540], fg: [2, 12.25] },
      { art: '22L3900', kh: [480, 580], fg: [2.5, 14] }
    ],
    src: 'стр. 38–43',
    notes: [
      'Штанга поперечной стабилизации 22Q1076U (под раскрой); комплект соединителя 22Q080Z — от внутренней ширины 1190 мм.',
      'FG — с учётом веса ручки.'
    ]
  },
  hk: {
    n: 'AVENTOS HK top (поворотный)',
    how: 'поворот вверх, рычаг закрыт (ничего не выступает)',
    ow: 107,
    move: mvTurn,
    KH: [205, 600],
    KB: 1800,
    LT: null,
    fg2: 18,
    mechs: [
      { art: '22K2300', lf: [420, 1610], fix: 'screw' },
      { art: '22K2300T', lf: [420, 1610], fix: 'screw', tip: true },
      { art: '22K2500', lf: [930, 2800], fix: 'screw' },
      { art: '22K2500T', lf: [930, 2800], fix: 'screw', tip: true },
      { art: '22K2700', lf: [1730, 5200], fix: 'screw' },
      { art: '22K2700T', lf: [1730, 5200], fix: 'screw', tip: true },
      { art: '22K2900', lf: [3200, 9000], fix: 'screw' },
      { art: '22K2900T', lf: [3200, 9000], fix: 'screw', tip: true }
    ],
    src: 'стр. 44–53',
    notes: [
      'FG при двух механизмах не более 18 кг, включая двойной вес ручки.',
      'Угол открывания OW1 75°–107°, регулируется.',
      'Минимальная внутренняя высота LH 261 мм при видимых навесах.'
    ]
  },
  hks: {
    n: 'AVENTOS HK-S (малый поворотный)',
    how: 'поворот вверх, малый механизм (TIP-ON или с пружиной)',
    ow: 107,
    move: mvTurn,
    KH: [null, 600],
    KB: null,
    LT: null,
    fg2: null,
    mechs: [
      { art: '20K2B00.06', lib: '20K2B00.N6', lf: [220, 500] },
      { art: '20K2B00T06', lib: '20K2B00TN6', lf: [220, 500], tip: true },
      { art: '20K2C00.06', lib: '20K2C00.N6', lf: [400, 1000] },
      { art: '20K2C00T06', lib: '20K2C00TN6', lf: [400, 1000], tip: true },
      { art: '20K2E00.06', lib: '20K2E00.N6', lf: [960, 2215] },
      { art: '20K2E00T06', lf: [960, 2215], tip: true }
    ],
    src: 'стр. 54–59',
    notes: [
      'В библиотеке артикулы .N6 / TN6 (файлы Blum 3D Warehouse), в каталоге .06 / T06 — соответствие по LF: уточнить.',
      'Минимальная внутренняя высота LH 240 мм при видимых навесах. Угол OW 107°.'
    ]
  },
  hkxs: {
    n: 'AVENTOS HK-XS (малый, на петлях)',
    how: 'поворот вверх на петлях CLIP top, механизм с одной или двух сторон',
    ow: 105,
    move: (t, d) => mvTurn(t, d, 105),
    KH: [240, 600],
    KB: null,
    LT: 125,
    fg2: null,
    mechs: [
      { art: '20K1101', lf: [200, 1000] },
      { art: '20K1101T', lf: [180, 800], tip: true },
      { art: '20K1301', lf: [500, 1500] },
      { art: '20K1301T', lf: [500, 1200], tip: true },
      { art: '20K1501', lf: [800, 1800] },
      { art: '20K1501T', lf: [800, 1600], tip: true }
    ],
    src: 'стр. 60–69',
    notes: [
      'С двух сторон LF удваивается.',
      'Петель 3 при KB от 900 мм или LF от 1800; 4 при KB от 1200 мм или LF от 2700 (для меньших — уточнить).'
    ]
  }
};
/** Keys of the kinds in the order of the list of the UI. */
export const AV_ORDER = ['hk', 'hks', 'hkxs', 'hki', 'hf', 'hs', 'hl'];

/** Kind of the choice (AV_KINDS) of a config, or null (no choice or «нет»). */
export function avLiftKind(c) {
  return c && c.lift && AV_KINDS[c.lift] ? AV_KINDS[c.lift] : null;
}
/** Whether the config gives a choice of a lift (a kind is chosen, or «нет»): the old row of the specification is replaced. */
export function avChosen(c) {
  return !!c && !!c.lift;
}
/** Mechanism of the kind by the article of a config (cfg.liftArt), or null. */
export function avMech(c) {
  const k = avLiftKind(c);
  return (k && k.mechs.find(m => m.art === c.liftArt)) || null;
}
/** Lever of the kind by the article of a config (cfg.liftArm), or null. */
function avArm(c) {
  const k = avLiftKind(c);
  return (k && k.arms && k.arms.find(m => m.art === c.liftArm)) || null;
}
/** Record of the library for an article of a mechanism / lever (any of the types lift, liftfix), or null. */
export function avRec(m) {
  const art = m && (m.lib || m.art);
  if (!art) return null;
  return (
    [...libModelsOf('furniture', 'lift', 'Blum'), ...libModelsOf('furniture', 'liftfix', 'Blum')].find(
      r => r.art === art
    ) || null
  );
}
/**
 * Weight of a front, kg: area × kg/m² of the front type of the program (the formula of the catalogue FG = FH · FB · FD · ρ, p. 716, the density is not in the extract:
 * the program's own mass of the type is used); the handle is not counted.
 * @param {{x0:number,x1:number,z0:number,z1:number,ft?:{kg?:number}}} f front
 * @returns {number|null} null when the type of the front has no mass
 */
export function avFrontKg(f) {
  const kg = f && f.ft && f.ft.kg;
  return kg ? Math.round(((f.x1 - f.x0) * (f.z1 - f.z0) * kg) / 1e4) / 100 : null;
}
/** Whether v is in the range r = [from, to] (a null end is open, no range is always true). */
const inR = (v, r) => !r || ((r[0] === null || v >= r[0]) && (r[1] === null || v <= r[1]));
/** Text of a range for the hint: «480–1200», «до 600», «уточнить» when the catalogue has none. */
const avRng = r => (r ? (r[0] === null ? 'до ' + r[1] : r[0] + '–' + r[1]) : 'уточнить');
/**
 * The hint to the choice of a lift by the catalogue: the range of the height of the cabinet, the mechanisms whose table fits the height (and the weight),
 * the levers; LF is not calculated (the diagram of the catalogue is not in the data) — only the ranges of the sets.
 * @param {string} kind key of AV_KINDS
 * @param {{KH:number,KB?:number,FG?:number|null}} d height of the cabinet, width of the cabinet, weight of the front (kg) when known
 * @returns {{ok:boolean,lines:string[],mechs:string[],arms:string[]}}
 */
export function avHint(kind, d) {
  const k = AV_KINDS[kind];
  if (!k) return { ok: true, lines: [], mechs: [], arms: [] };
  const lines = [
    `${k.n}: высота корпуса KH ${avRng(k.KH)} мм${k.KB ? ', ширина до ' + k.KB : ''}${k.LT ? ', глубина внутри от ' + k.LT : ''} (${k.src}).`
  ];
  let ok = inR(d.KH, k.KH);
  if (!ok) lines.push(`Ваша высота корпуса ${Math.round(d.KH)} мм вне диапазона вида.`);
  const fg = d.FG;
  if (fg)
    lines.push(
      `Вес фасада по данным программы ≈ ${String(fg).replace('.', ',')} кг (без ручки; в каталоге вес ручки считается дважды).`
    );
  const mechs = k.mechs.filter(m => inR(d.KH, m.kh) && inR(fg || null, m.fg)).map(m => m.art);
  const arms = (k.arms || []).filter(m => inR(d.KH, m.kh) && inR(fg || null, m.fg)).map(m => m.art);
  if (k.mechs.some(m => m.lf))
    lines.push(
      'Подбор по коэффициенту мощности LF (по высоте и весу фасада — диаграмма каталога): расчёт LF не выполняется (диаграммы нет в данных), выберите комплект по диапазонам LF.'
    );
  if (k.fg2 && fg && fg > k.fg2) {
    ok = false;
    lines.push(`Вес фасада больше ${k.fg2} кг (предел для двух механизмов; третий механизм — LF до +50 %).`);
  }
  if (arms.length) lines.push('Рычаги по таблице каталога: ' + arms.join(', ') + '.');
  if (k.mechs.some(m => m.kh))
    lines.push('Механизмы по таблице каталога: ' + (mechs.join(', ') || 'нет подходящих') + '.');
  return { ok, lines: lines.concat(k.notes), mechs, arms };
}
/**
 * The checks of a chosen lift against the catalogue: height and width out of the range of the kind, the mechanism or the lever from another kind or table, the weight,
 * the TIP-ON version without TIP-ON. A mismatch is a warning, not a ban.
 * @param {object} c config (lift, liftArt, liftArm, handle)
 * @param {{KH:number,KB:number,FG?:number|null,where?:string}} d height of the cabinet, width of the front, weight of the front
 * @returns {{lvl:string,text:string}[]}
 */
export function avChecks(c, d) {
  const out = [];
  const k = avLiftKind(c);
  if (!k) return out;
  const w = (d.where ? d.where + ': ' : '') + k.n + ': ';
  const W = (lvl, t) => out.push({ lvl, text: w + t });
  if (!inR(d.KH, k.KH)) W('warn', `высота корпуса ${Math.round(d.KH)} мм вне диапазона каталога (${avRng(k.KH)} мм).`);
  if (k.KB && d.KB > k.KB) W('warn', `ширина ${Math.round(d.KB)} мм больше ${k.KB} мм.`);
  const m = avMech(c);
  if (!c.liftArt) W('info', 'силовой механизм не выбран: в спецификации — вид без артикула, в 3D — без механизма.');
  else if (!m) W('warn', `механизм ${c.liftArt} не из вида «${k.n}».`);
  else {
    if (m.kh && !inR(d.KH, m.kh))
      W('warn', `механизм ${m.art} по таблице каталога для KH ${avRng(m.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
    if (m.fg && d.FG && !inR(d.FG, m.fg))
      W('warn', `механизм ${m.art} по таблице для FG ${avRng(m.fg)} кг, вес фасада ≈ ${d.FG} кг.`);
    if (m.tip && c.handle !== 'push')
      W('warn', `механизм ${m.art} (T) — без пружины, для TIP-ON: у фасада нет TIP-ON (ручки без «без ручек»).`);
  }
  if (k.fg2 && d.FG && d.FG > k.fg2) W('warn', `вес фасада ≈ ${d.FG} кг больше ${k.fg2} кг (два механизма).`);
  if (k.arms) {
    const a = avArm(c);
    if (!c.liftArm) W('info', 'рычаг не выбран.');
    else if (!a) W('warn', `рычаг ${c.liftArm} не из вида «${k.n}».`);
    else {
      if (!inR(d.KH, a.kh)) W('warn', `рычаг ${a.art} для KH ${avRng(a.kh)} мм, у шкафа ${Math.round(d.KH)}.`);
      if (a.fg && d.FG && !inR(d.FG, a.fg))
        W('warn', `рычаг ${a.art} для FG ${avRng(a.fg)} кг, вес фасада ≈ ${d.FG} кг.`);
    }
  }
  return out;
}
/**
 * Rows of the specification of a chosen lift (one flap): the sets of the catalogue with their quantities. «Нет» — no rows; no choice — null (the caller keeps the old row).
 * @param {object} c config (lift, liftArt, liftArm, handle)
 * @param {{KB:number,LW?:number}} d width of the front, inner width of the cabinet LW, mm
 * @returns {Array<[string,number,string]>|null}
 */
export function avBill(c, d) {
  if (!c || !c.lift) return null;
  const k = AV_KINDS[c.lift];
  if (!k) return [];
  const rows = [];
  const add = (n, q = 1) => rows.push([n, q, 'шт']);
  const m = avMech(c);
  const lf = m && m.lf ? `, LF ${m.lf[0]}–${m.lf[1]}` : '';
  add(
    m
      ? `Blum ${k.n.split(' (')[0]} ${m.art} — силовые механизмы (комплект 2 шт.${lf}${m.tip ? ', для TIP-ON' : ''})`
      : `Blum ${k.n.split(' (')[0]} — комплект силовых механизмов (артикул не выбран)`
  );
  const a = avArm(c);
  if (k.arms)
    add(
      a
        ? `Blum ${k.n.split(' (')[0]} ${a.art} — рычаги (комплект 2 шт.)`
        : `Blum ${k.n.split(' (')[0]} — рычаги (артикул не выбран)`
    );
  const nm = k.n.split(' (')[0];
  if (c.lift === 'hk')
    (add(`Blum ${nm} 22K8000 — заглушки (комплект)`), add(`Blum ${nm} 20S4200 — крепление фасада на саморезы (2 шт.)`));
  if (c.lift === 'hki') add(`Blum ${nm} 24K42E1 — крепление фасада EXPANDO (2 шт.)`);
  if (c.lift === 'hf') {
    add(`Blum ${nm} 22.8000 — заглушки (комплект)`);
    add(
      `Blum ${nm} 78Z5500T12 — петли CLIP top 120° и ответные планки на саморезы (комплект: 2 + 2 средние + 6 планок; число петель по каталогу — 3 при KB от 1200 мм, 4 при 1800 мм)`
    );
  }
  if (c.lift === 'hs' || c.lift === 'hl') {
    add(`Blum ${nm} 22.8000 — заглушки (комплект)`);
    add(`Blum ${nm} 20S4200 — крепление фасада на саморезы (2 шт.)`);
  }
  if (c.lift === 'hl') {
    add(`Blum ${nm} 22Q1076U — штанга поперечной стабилизации (под раскрой)`);
    if (d && d.LW >= 1190) add(`Blum ${nm} 22Q080Z — комплект соединителя штанги`);
  }
  if (c.lift === 'hks') add(`Blum ${nm} 175H3100 — ответные планки фасада на саморезы (2 шт.)`);
  if (c.lift === 'hkxs') {
    add(`Blum ${nm} 20K5101 — крепление к корпусу на саморезы (2 шт.)`);
    add(`Blum ${nm} 20K4101 — крепление к фасаду на саморезы (2 шт.)`);
  }
  if (c.handle === 'push' && ['hk', 'hks', 'hkxs', 'hki'].includes(c.lift))
    add('Blum TIP-ON 956.1004 короткий с магнитом (с фиксирующей пластиной)');
  return rows;
}

/**
 * Motion of the front of a lift by the progress t ∈ [0..1]: the poses of its rigid parts (the whole front; the halves of HF). One function per kind
 * (AV_KINDS[kind].move); no lift ('' / 'none' / an unknown key) — as HK (the old front, up and out). The levers and the mechanism follow these poses.
 * @param {string} kind key of AV_KINDS (cfg.lift)
 * @param {number} t progress 0 (closed) … 1 (open)
 * @param {AvMoveDims} d sizes
 * @returns {AvPart[]}
 */
function avMove(kind, t, d) {
  const k = AV_KINDS[kind] || AV_KINDS.hk;
  return k.move(Math.max(0, Math.min(1, t)), d);
}
/** Open angle of the turn of a kind, degrees (no lift — as HK). */
function avOpenAngle(kind) {
  return (AV_KINDS[kind] || AV_KINDS.hk).ow;
}
/**
 * The point map of a part of the front for a pose: (x, y, z) → [x, y', z'] in the frame of the front, `py`, `pz` — the world y of the outer face and z of the
 * top edge of the closed front.
 * @param {AvPart} part
 * @param {number} py
 * @param {number} pz
 */
function avPartXf(part, py, pz) {
  return (x, y, z) => {
    for (const s of part.steps) {
      const qy = py + s.y,
        qz = pz + s.z,
        c = Math.cos(s.a),
        sn = Math.sin(s.a),
        dy = y - qy,
        dz = z - qz;
      y = qy + dy * c - dz * sn;
      z = qz + dy * sn + dz * c;
    }
    return [x, y + part.dy, z + part.dz];
  };
}
/**
 * The motion of a whole front (one mesh: HF is not split yet — the whole front goes as the upper half) as a function of the progress for open-anim `local`.
 * @param {string} kind cfg.lift
 * @param {AvMoveDims} d
 * @param {number} py world y of the outer face of the front
 * @param {number} pz world z of the top edge of the front
 * @returns {(u:number) => (x:number,y:number,z:number) => number[]}
 */
export function avFrontLocal(kind, d, py, pz) {
  return u => avPartXf(avMove(kind, u, d)[0], py, pz);
}
