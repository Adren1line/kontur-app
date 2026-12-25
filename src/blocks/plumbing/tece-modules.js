/**
 * blocks/plumbing/tece-modules
 *
 * TECEprofil installation modules for wall-hung washbasins / vanity units and for wall mixers. A module is a
 * self-supporting frame of TECEprofil profiles (the 33×33 section of the model 9000000, extruded by the generator, joined by the angles 9010002) standing on the floor and fixed to the wall: the washbasin,
 * the vanity unit or the mixer is hung on its plate and studs — the wall itself needs no reinforcement.
 * Loads («НАГР») over such a module are carried by its frame (see loadCheck in blocks/building/structure/reinforcement.js).
 */
import { migrate } from '../../app/migrate.js';
import { S } from '../../core/document.js';
import { add, dot, mul, sub } from '../../core/geom.js';
import {
  angleId,
  profileAngle,
  profileExtrude,
  profileId,
  profileInfo,
  profileReady,
  profileSpecRows
} from '../../core/profile.js';
import { byId, wallInfo } from '../building/index.js';
import { devF } from '../routing/index.js';
import { esc } from '../uikit/index.js';
import { CHR, FIXK } from './fixtures.js';
import { fitModuleKey, fitModuleOutlets, fitModuleRows } from './pipe-fit.js';

const TECE_COL = '#b9c0c7',
  TECE_PLATE = '#8b939c';
const TECEM = {
  sink: {
    n: 'для раковины / подвесной тумбы',
    H: 1120,
    W: 500,
    kg: 150,
    note: 'шпильки М10 под раковину или тумбу, отвод Ø40/50, два водорозеточных угольника ½″'
  },
  vanity: {
    n: 'для тяжёлой подвесной тумбы / консольной столешницы',
    H: 1120,
    W: 1000,
    kg: 250,
    note: 'траверса с монтажной пластиной на всю ширину, отвод Ø50, два угольника ½″'
  },
  mixer: {
    n: 'для настенного смесителя (ванна / душ)',
    H: 1120,
    W: 500,
    kg: 0,
    note: 'монтажная пластина с двумя водорозетками ½″ на 150 мм, высота выводов регулируется'
  }
};
/** Side of the TECEprofil section, mm (from the model record; 33 until it is known). */
export function teceSide() {
  return ((profileInfo(profileId()) || {}).profile || {}).w || 33;
}
/** Pieces of the profile of a module (mm) and the number of connecting angles: 2 posts, 2 rails (+ a cross-bar), 4 (+ 2) angles. */
function teceParts(e) {
  const g = teceGeo(e),
    s = teceSide(),
    rail = g.W - 2 * s,
    cross = e.cfg.type !== 'mixer';
  return { lens: [g.H, g.H, rail, rail, ...(cross ? [rail] : [])], angles: cross ? 6 : 4 };
}
/** Parameters of a module (with the defaults of its type). */
function teceGeo(e) {
  const c = e.cfg || {};
  const T = TECEM[c.type] || TECEM.sink;
  const W = +c.W || T.W,
    H = +c.H || T.H;
  // outlets: sink — drain at +500, water at +560; mixer — at the chosen height, 150 apart
  const wz = c.type === 'mixer' ? +c.mz || 1000 : 560;
  return { T, W, H, D: 80, wz, dz: 500 };
}
FIXK.tecemod = {
  n: 'Модуль TECEprofil (раковина / тумба / смеситель)',
  cat: 1,
  cfg: () => ({ type: 'sink', W: 0, H: 0, mz: 1000 }),
  ports: e => {
    const g = teceGeo(e);
    const out = [
      { s: 'hvs', d: 16, x: -75, y: 20, z: g.wz, n: 'ХВС ½″ (водорозетка модуля)' },
      { s: 'gvs', d: 16, x: 75, y: 20, z: g.wz, n: 'ГВС ½″ (водорозетка модуля)' }
    ];
    if (e.cfg.type !== 'mixer') out.push({ s: 'k', d: 50, x: 0, y: 30, z: g.dz, n: 'отвод Ø50 модуля' });
    return out;
  },
  plan: e => {
    const g = teceGeo(e);
    return [
      {
        poly: [
          [-g.W / 2, 0],
          [g.W / 2, 0],
          [g.W / 2, g.D],
          [-g.W / 2, g.D]
        ]
      },
      {
        poly: [
          [-g.W / 2, g.D],
          [g.W / 2, 0]
        ],
        open: true,
        dash: true
      }
    ];
  },
  fitOwn: true,
  k3: () => [profileReady(profileId()), profileReady(angleId()), fitModuleKey()],
  build(mb, e) {
    const g = teceGeo(e),
      W = g.W,
      H = g.H,
      s = teceSide(),
      pid = profileId(),
      yc = 10 + s / 2,
      cross = e.cfg.type !== 'mixer';
    // the model of the profile: posts, rails and the cross-bar are the extruded section, the corners get the angles 9010002
    const rail = (z, zc) => profileExtrude(mb, pid, (t, x, y) => [-(W / 2 - s) + t, yc + x, zc + y], 0, W - 2 * s);
    const model =
      [-1, 1].every(k => profileExtrude(mb, pid, (t, x, y) => [k * (W / 2 - s / 2) + x, yc + y, t], 0, H)) &&
      [s / 2, H - s / 2].every(z => rail(0, z)) &&
      (!cross || rail(0, 725));
    if (model) {
      for (const k of [-1, 1]) {
        const P = (z, q) => profileAngle(mb, angleId(), [k * (W / 2 - s), yc, z], [k, 0, 0], [0, 0, q]);
        P(s, 1);
        P(H - s, -1);
        if (cross) (P(725 + s / 2, 1), P(725 - s / 2, -1));
      }
    } else {
      mb.tag(`Модуль TECEprofil: стойки ${s}×${s}`);
      for (const k of [-1, 1])
        mb.box(k * (W / 2 - s / 2) - s / 2, 10, 0, k * (W / 2 - s / 2) + s / 2, 10 + s, H, TECE_COL);
      mb.tag('Модуль TECEprofil: ригели');
      for (const z of [0, H - s]) mb.box(-W / 2 + s, 10, z, W / 2 - s, 10 + s, z + s, TECE_COL);
    }
    mb.tag('Опоры к полу и крепления к стене');
    for (const k of [-1, 1]) {
      mb.box(k * (W / 2 - s / 2) - 40, 0, 0, k * (W / 2 - s / 2) + 40, 80, 5, TECE_PLATE);
      mb.box(k * (W / 2 - s / 2) - 25, 0, H - 120, k * (W / 2 - s / 2) + 25, 10, H - 40, TECE_PLATE);
    }
    // TECE library models: the mounting plate for two wall elbows and the elbows (factory graphics while the files load)
    const fo = fitModuleOutlets(mb, [-75, 75], 20, g.wz);
    if (e.cfg.type === 'mixer') {
      if (!fo) {
        mb.tag('Монтажная пластина смесителя');
        mb.box(-W / 2 + s, 20, g.wz - 60, W / 2 - s, 26, g.wz + 60, TECE_PLATE);
      }
    } else {
      if (!model) {
        mb.tag(e.cfg.type === 'vanity' ? 'Траверса под тумбу' : 'Траверса под раковину / тумбу');
        mb.box(-W / 2 + s, 10, 700, W / 2 - s, 10 + s, 750, TECE_COL);
      }
      mb.tag('Шпильки М10');
      for (const x of [-180, 180]) mb.tube([x, 60, 725], [x, 110, 725], 5, CHR, 8);
      mb.tag('Отвод Ø50');
      mb.tube([0, 30, 380], [0, 30, g.dz], 25, '#8a8f96', 14);
      mb.tube([0, 30, g.dz], [0, 90, g.dz], 25, '#8a8f96', 14);
    }
    if (!fo) {
      mb.tag('Водорозетки ½″');
      for (const x of [-75, 75]) mb.tube([x, 20, g.wz], [x, 70, g.wz], 12, CHR, 10);
    }
  },
  panel: e => {
    const g = teceGeo(e);
    return [
      ['Модуль', 'cfg.type', 's', Object.entries(TECEM).map(([k, v]) => [k, v.n])],
      ['Ширина рамы (0 — по модели)', 'cfg.W', 'n'],
      ['Высота рамы (0 — по модели)', 'cfg.H', 'n'],
      ...(e.cfg.type === 'mixer' ? [['Высота выводов смесителя', 'cfg.mz', 'n']] : []),
      ['Состав', esc(g.T.note), 'r'],
      [
        'Опора',
        esc(
          g.T.kg
            ? `рама стоит на полу и крепится к стене — несёт до ≈${g.T.kg} кг (ориентир., сверяйте с паспортом); закладная / усиление стены не нужны`
            : 'рама на полу и стене, смеситель на пластине — закладная не нужна'
        ),
        'r'
      ]
    ];
  },
  spec: e => {
    const g = teceGeo(e),
      P = teceParts(e);
    return [
      ['tecem' + e.cfg.type + g.W, `Модуль TECEprofil ${g.T.n}, ${g.W}×${g.H} мм (профиль и уголки — ниже)`],
      ...profileSpecRows(P.lens, P.angles),
      ['tecemf', 'Комплект крепления модуля TECEprofil к стене и полу'],
      ...(e.cfg.type === 'mixer' ? [] : [['tecems', 'Шпильки М10 с гайками для раковины / тумбы (комплект)']]),
      ...fitModuleRows()
    ];
  }
};
/**
 * The TECE module behind a point load on a wall (or null): same wall, same face, inside the frame.
 */
export function teceModuleAt(L) {
  const w = byId(L.host);
  if (!w) return null;
  const wi = wallInfo(w);
  for (const f of S.ents) {
    if (f.type !== 'fix' || f.kind !== 'tecemod') continue;
    // on this wall: its base point lies on a face of the wall
    const t = dot(sub(f.p, w.a), wi.u),
      off = dot(sub(f.p, w.a), wi.n);
    if (Math.abs(Math.abs(off) - w.th / 2) > 60) continue;
    const side = Math.sign(dot(devF(f), wi.n)) || 1;
    if (L.side && side !== Math.sign(L.side)) continue;
    const g = teceGeo(f);
    if (Math.abs(L.t - t) > g.W / 2 + 40) continue;
    if (L.z < -20 || L.z > g.H + 60) continue;
    return { f, g, p: add(w.a, mul(wi.u, t)) };
  }
  return null;
}
/**
 * The parametric TECEprofil module (kind «tecemod») is not in the catalog any more (the program drew it itself, there is no file of the maker): an element of an older project becomes a «Вывод воды со стены»
 * of the loaded models — a washbasin / vanity module → the module TECE 9310000 (mode «mod», the frame 10 mm from the wall), a mixer module → the outlets on the bar at the height of its outlets; the position, the
 * host and the turn are kept, cfg.migFrom keeps the old kind (the remark of the check «fix-migrated»).
 */
migrate.step(() => {
  for (const e of S.ents) {
    if (e.type !== 'fix' || e.kind !== 'tecemod') continue;
    const c = e.cfg || {},
      base = FIXK.wout.cfg();
    e.kind = 'wout';
    e.cfg =
      c.type === 'mixer'
        ? { ...base, use: 'basin', mode: 'bar', h: +c.mz || 1000, migFrom: 'tecemod' }
        : { ...base, use: 'basin', mode: 'mod', mod: '9310000', kit: '9020033', off: 10, migFrom: 'tecemod' };
  }
}, 56);
