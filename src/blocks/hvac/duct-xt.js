/**
 * blocks/hvac/duct-xt
 *
 * XT.duct — the element type «duct» (air duct, rigid, flexible or flat PVC) in the registry of element types: plan
 * primitives with the sides of the duct, picking distance, snap points, grips, mapping, plan drawing, 3D (cache key and
 * model), the network view, project browser group, the properties panel and its button, simple fields, the
 * specification rows and the IFC class. The bodies are the existing functions (air-units.js, duct-fittings.js,
 * pvc-ducts.js, view2d/render.js, view3d/build.js, ui/properties.js); the generic code reaches them only through XT.duct.
 * Entity: { type:'duct', pts, z, sys, shape ('rect'|round), w, hh, d, ins, flex, tap, mat, flow, from, to } — see commands/commands.js (mkDuct).
 */
import { S } from '../../core/document.js';
import { primDist, prims } from '../../core/entity-geometry.js';
import { P, fmtNum, mid } from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { byId, slabUnder } from '../building/index.js';
import {
  DUCT_INS,
  DUCT_MATS,
  ductArea,
  ductBends,
  ductLen,
  ductPerim,
  ductVel,
  ductW,
  groupOf,
  secTxt,
  sysOf
} from '../routing/index.js';
import { esc, sysOpts } from '../uikit/index.js';
import { drawDuct } from '../view2d/index.js';
import { buildDuct3 } from '../view3d/index.js';
import { avDuctCalc } from './air-calc.js';
import { AF_RECT, AF_RND } from './air-flow.js';
import { ductFollow, ductLen3, ductPath3, ductPorts, ductTransitions, trName } from './air-units.js';
import { NV_TIGHT, nvBarRect, nvOffCatalog, nvTightName, nvTightOf } from './duct-catalog.js';
import { ductElbows, ductLib, ductSysRows, ductTurns, rectJoinName } from './duct-fittings.js';
import { ductJointsKey } from './duct-joints.js';
import { ductWallCrossings, ductWallPasses } from './duct-penetrations.js';
import { ductFrameBodies } from './hvac-frame.js';
import { PVC_MAT, PVC_SIZES, isPvc, pvcSpec } from './pvc-ducts.js';
import { ventLinkInfo } from './vent-links.js';

/**
 * The outline of a duct in plan: the left and the right side (offset by half the width plus insulation) and the two
 * end faces. Shared by the snaps and the cutting edges.
 */
function ductSides(e) {
  if (!e.pts || e.pts.length < 2) return [];
  const hw = (+(e.shape === 'rect' ? e.w : e.d) || 0) / 2 + (+e.ins || 0);
  if (!(hw > 0)) return [];
  const l = offsetPts(e.pts, hw),
    rr = offsetPts(e.pts, -hw);
  return [l, rr, [l[0], rr[0]], [l[l.length - 1], rr[rr.length - 1]]];
}
/** A polyline offset by d to the left (mitred joins). */
function offsetPts(pts, d) {
  const n = pts.length,
    out = [];
  const nr = (a, b) => {
    const x = b.x - a.x,
      y = b.y - a.y,
      L = Math.hypot(x, y) || 1;
    return P(-y / L, x / L);
  };
  for (let i = 0; i < n; i++) {
    const n0 = i > 0 ? nr(pts[i - 1], pts[i]) : null,
      n1 = i < n - 1 ? nr(pts[i], pts[i + 1]) : null;
    let m = n0 && n1 ? P(n0.x + n1.x, n0.y + n1.y) : n0 || n1;
    const ml = Math.hypot(m.x, m.y) || 1;
    m = P(m.x / ml, m.y / ml);
    const c = n0 && n1 ? Math.max(0.25, m.x * n1.x + m.y * n1.y) : 1;
    out.push(P(pts[i].x + (m.x * d) / c, pts[i].y + (m.y * d) / c));
  }
  return out;
}

/**
 * The bodies of a duct a sketched route goes round (XT.duct.routeBodies): a box per run — the section with the insulation, from the lower to the upper end;
 * a vertical run is a square of its width.
 */
function ductRouteBodies(e) {
  const q = ductPath3(e),
    ins = +e.ins || 0,
    hw = (+(e.shape === 'rect' ? e.w : e.d) || 0) / 2 + ins,
    hh = (+(e.shape === 'rect' ? e.hh : e.d) || 0) / 2 + ins;
  if (!(hw > 0)) return [];
  return q.slice(1).map((b, i) => {
    const a = q[i],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      up = L < 1,
      u = up ? [1, 0] : [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      t = up ? hw : 0;
    const at = (o, k, s) => [o[0] + u[0] * k - u[1] * s, o[1] + u[1] * k + u[0] * s];
    return {
      poly: [at(a, -t, -hw), at(b, t, -hw), at(b, t, hw), at(a, -t, hw)],
      z0: Math.min(a[2], b[2]) - (up ? 0 : hh),
      z1: Math.max(a[2], b[2]) + (up ? 0 : hh)
    };
  });
}

XT.duct = {
  layer: 'Вентиляция',
  net: 'vt',
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    // the sides of the duct (its width, with insulation) and the end faces: near / perpendicular / intersections
    for (const L of ductSides(e)) for (let i = 0; i < L.length - 1; i++) r.push({ t: 's', a: L[i], b: L[i + 1] });
    return r;
  },
  /** The distance to the edge of the duct body: inside it is 0. */
  dist: (e, p) => {
    let m = Infinity;
    for (const q of prims(e)) m = Math.min(m, primDist(q, p));
    return Math.max(0, m - ductW(e) / 2);
  },
  keys: e => {
    const r = [];
    e.pts.forEach(p => r.push({ p, k: 'end' }));
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ p: mid(e.pts[i], e.pts[i + 1]), k: 'mid' });
    // corners of the outline and the middles of its sides
    for (const L of ductSides(e).slice(0, 2)) {
      L.forEach(p => r.push({ p, k: 'end' }));
      for (let i = 0; i < L.length - 1; i++) r.push({ p: mid(L[i], L[i + 1]), k: 'mid' });
    }
    return r;
  },
  sample: e => e.pts,
  // the points move, their heights stay (a flexible duct and a stepped rigid one keep their per-point z)
  map: (n, e, f) => {
    n.pts = e.pts.map(p => {
      const q = f(p);
      if (p.z != null) q.z = p.z;
      return q;
    });
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  // a rigid duct joins the taps (flexible or rigid) that stand on its axis: when it moves they go with it
  portsOf: ductPorts,
  followPorts: ductFollow,
  routeBodies: ductRouteBodies,
  draw: (e, color, o) => drawDuct(e, color, color === 'ghost' ? o : { ...o, trans: ductTransitions(e) }),
  /** The highest axis a duct may lie at: under the slab over its run, less its half-height and the insulation. */
  zMax: e => slabUnder(e.pts) - (e.shape === 'rect' ? +e.hh || 0 : +e.d || 0) / 2 - (+e.ins || 0),
  k3own: true,
  k3: e => {
    const zs = [e.from, e.to].map(id => {
      const d = id != null ? byId(id) : null;
      return d ? d.z : null;
    });
    return [
      e.type,
      e.pts,
      e.z,
      e.d,
      e.w,
      e.hh,
      e.shape,
      e.ins,
      e.flex || 0,
      e.tap || 0,
      e.mat || 0,
      JSON.stringify(ductWallCrossings(e).map(c => [c.p, c.kind, c.depth, c.zc, c.d3])),
      e.group != null ? groupOf(e.group).col : 0,
      e.sys ? sysOf(e.sys).col : 0,
      zs,
      JSON.stringify(ductTransitions(e).map(t => [t.i, t.d2, t.w2, t.s2.shape])),
      ductJointsKey(e)
    ];
  },
  build3: e => buildDuct3(e, ductTransitions(e)),
  /** The holes the duct makes in the walls it passes: the wall cuts a channel along the axis of every pass (building/walls/wall-passes.js). */
  wallPass: ductWallPasses,
  /** The duct with its insulation for the studs of the framed walls. */
  frameBodies: ductFrameBodies,
  /**
   * IFC export: the duct as solids — a disk swept along the axis (round or flexible) or a bar per segment (rectangular).
   * @param {object} e the duct
   * @returns {null|object[]} solids (see XT.ifcSolids) or null — use the mesh
   */
  ifcSolids: e => {
    const pts = ductPath3(e);
    if (!pts || pts.length < 2) return null;
    const ins = e.ins || 0,
      col = sysOf(e.sys).col,
      W = ductW(e) + 2 * ins;
    if (e.flex || e.shape !== 'rect') return [{ k: 'disk', pts, r: W / 2, col }];
    const h = e.hh + 2 * ins;
    return pts.slice(1).map((p, i) => ({ k: 'bar', a: pts[i], b: p, w: W, h, col }));
  },
  group: e => `Воздуховод ${e.sys} · ${secTxt(e)}`,
  panel: e => ductPanel(e),
  panelAfter: e => ductPanelAfter(e),
  fields: e => ductFields(e),
  /**
   * Rows of the ventilation table («base»: they join the table of the specification, ducts first — they carry the
   * surface area A — then the fittings). Keys: d: — ducts, b: — fittings.
   */
  spec: (e, put) => {
    const S_ = 'Вентиляция';
    if (e.flex) {
      const st = secTxt(e);
      put(
        S_,
        'd:flex' + st + (e.ins ? 'i' : ''),
        { name: `Воздуховод гибкий ${st}${e.ins ? ' в изоляции' : ''}, м`, u: 'м', base: true },
        r => {
          r.q += ductLen3(e) / 1000;
          r.A = (r.A || 0) + (ductPerim(e) * ductLen3(e)) / 1000;
          r.ids.push(e.id);
        }
      );
      put(S_, 'b:tap' + st, { name: `Врезка в магистраль ${st}`, u: 'шт', base: true }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      put(S_, 'b:clamp' + st, { name: `Хомут для гибкого воздуховода ${st}`, u: 'шт', base: true }, r => {
        r.q += 2;
        r.ids.push(e.id);
      });
      // a hose on a rectangular spigot: the adapter «rectangle → round» on it
      for (const t of ductTransitions(e))
        put(S_, 'b:trn' + trName(t), { name: `Переход ${trName(t)} · ${e.sys}`, u: 'шт', base: true }, r => {
          r.q++;
          r.ids.push(e.id);
        });
    } else if (isPvc(e)) {
      // the flat PVC system: channels of 2 m, connectors, elbows, adapters, valves, holders
      for (const r of pvcSpec(e))
        put(
          S_,
          (r.k.startsWith('bar') ? 'd:' : 'b:') + 'pvc' + r.k,
          { name: r.name + ` · ${e.sys}`, u: r.u, base: true },
          x => {
            x.q += r.q;
            if (r.k.startsWith('bar')) x.A = 0;
            x.ids.push(e.id);
          }
        );
    } else {
      const st = secTxt(e);
      put(
        S_,
        'd:' + e.sys + st + e.mat,
        { name: `Воздуховод ${st}, ${e.mat.toLowerCase()} · ${e.sys}`, u: 'м', base: true },
        r => {
          r.q += Math.max(ductLen(e), ductLen3(e)) / 1000;
          r.A = (r.A || 0) + (ductPerim(e) * Math.max(ductLen(e), ductLen3(e))) / 1000;
          r.ids.push(e.id);
        }
      );
      // a transition where the end stands at a spigot of another Ø
      for (const t of ductTransitions(e)) {
        const nm = trName(t);
        put(S_, 'b:trn' + nm, { name: `Переход ${nm} · ${e.sys}`, u: 'шт', base: true }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      }
      if (e.tap)
        put(S_, 'b:tap' + st, { name: `Врезка в магистраль ${st}`, u: 'шт', base: true }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      // the straight bars and their joints (nipples, flanges, sleeves)
      const tight = NV_TIGHT[sysOf(e.sys).tight] ? `, класс герметичности ${sysOf(e.sys).tight}` : '';
      for (const r of ductSysRows(e))
        put(
          S_,
          'b:ds' + e.mat + r.k + (/^b/.test(r.k) ? tight : ''),
          { name: `${r.name}${/^b/.test(r.k) ? tight : ''} · ${e.sys}`, u: r.u || 'шт', base: true },
          x => {
            x.q = Math.round((x.q + r.q) * 10) / 10;
            x.ids.push(e.id);
          }
        );
      // every turn made of the real elbows of the material
      const lib = ductLib(e);
      for (const t of ductTurns(e))
        for (const a of (ductElbows(lib, t.deg, t.vertical) || {}).c || [])
          put(S_, 'b:' + st + a, { name: `Отвод ${a}° ${st}`, u: 'шт', base: true }, r => {
            r.q++;
            r.ids.push(e.id);
          });
    }
  },
  ifc: () => ['IFCDUCTSEGMENT', 'NOTDEFINED', null]
};

/** Properties panel of a duct (XT.duct.panel): the air velocity and the calculated sizes. */
function ductPanel(e) {
  const c = avDuctCalc(e),
    v = ductVel(e),
    lim = c ? c.vmax : S.vent.vmax || 4,
    bad = v > lim * 1.1,
    L = ductLen(e);
  const ro = (k, x) => `<dt>${k}</dt><dd>${x}</dd>`;
  return (
    `<div class="hd">Расчёт</div>` +
    ro(
      'Скорость воздуха',
      `<span class="${bad ? 'bad' : 'ok'}">${fmtNum(v, 2)} м/с${bad ? ' — выше ' + lim : ' (рекомендуется до ' + lim + ')'}</span>`
    ) +
    ro('Пропускная способность', c ? Math.round(3600 * lim * ductArea(e)) + ' м³/ч при ' + lim + ' м/с' : '—') +
    ro('Площадь сечения', fmtNum(ductArea(e) * 1e4, 1) + ' см²') +
    ro('Длина', fmtNum(L / 1000, 2) + ' м') +
    ro('Площадь поверхности', fmtNum((ductPerim(e) * L) / 1000, 2) + ' м²') +
    ro('Отводов', ductBends(e).length) +
    ventLinkInfo(e)
  );
}
/** Button row of a duct under the properties table (XT.duct.panelAfter). */
function ductPanelAfter() {
  return `<div class="btnrow"><button class="btn" id="bMEPopen">Системы вентиляции…</button><button class="btn" data-avopen="net" title="Расчёт сети: расходы, скорости, подбор сечений">Подобрать сечения…</button></div>`;
}
/** Options of the standard section row for a duct, with its own section in front when it is not in the row: [[value, label]]. */
function secOptions(e) {
  const cur = e.shape === 'rect' ? `${e.w}x${e.hh}` : String(e.d);
  const std = [
    ...AF_RND.map(d => [String(d), `Ø${d}`]),
    ...AF_RECT.map(([w, h]) => [`${w}x${h}`, `${w}×${h}${nvOffCatalog(w, h) ? ' (вне каталога НЕВАТОМ)' : ''}`])
  ];
  return std.some(([v]) => v === cur) ? std : [[cur, `своё: ${secTxt(e)}`], ...std];
}
/** The calculated flow of a duct as text for the properties: «120 · рассчитан». */
function ductFlowTxt(e) {
  const c = avDuctCalc(e);
  return c
    ? `${Math.round(c.flow)} <span class="mut">· рассчитан</span>`
    : '— <span class="mut">· вне расчётной сети</span>';
}
/** Tightness class of a duct as text: the class of its system, else what its joint gives (TDC — C, rail — A, round with EPDM — D). */
function tightTxt(e) {
  const t = sysOf(e.sys).tight;
  if (NV_TIGHT[t]) return nvTightName(t);
  const k = e.shape === 'rect' ? nvTightOf(e.join) : null;
  return k ? `не задан <span class="mut">· соединение даёт ${esc(k)}</span>` : 'не задан';
}
/** Simple fields of a duct for the properties table (XT.duct.fields). */
function ductFields(e) {
  return [
    { l: 'Система', k: 'sys', sel: sysOpts() },
    { l: 'Сечение из ряда', k: 'secStd', sel: secOptions(e) },
    { l: 'Сечение своё (Ø или Ш×В)', k: 'sec', txt: true },
    { l: 'Отметка оси', k: 'z', num: true },
    { l: 'Отметка начала', k: 'dza', num: true },
    { l: 'Отметка конца', k: 'dzb', num: true },
    {
      l: 'Расход, м³/ч',
      ro: ductFlowTxt(e),
      tip: 'Рассчитан по сети: сумма расходов решёток ниже по потоку (не вводится)'
    },
    { l: 'Материал', k: 'mat', sel: DUCT_MATS.map(m => [m, m]) },
    ...(e.mat === PVC_MAT
      ? [
          { l: 'Канал ПВХ', k: 'pvcsz', sel: PVC_SIZES.map(([a, b]) => [a + '×' + b, a + '×' + b + ' мм']) },
          { l: 'Обратных клапанов', k: 'cv', num: true }
        ]
      : []),
    { l: 'Изоляция', k: 'ins', sel: DUCT_INS.map(v => [v, v ? v + ' мм' : 'нет']) },
    ...(e.shape === 'rect' && e.mat !== PVC_MAT && !e.flex
      ? [
          {
            l: 'Соединение фланцев',
            k: 'join',
            sel: [
              ['', 'шинорейка'],
              ['tdc', 'TDC III'],
              ['weld', 'сварной фланец']
            ]
          },
          { l: 'Фланец, секция', ro: `${rectJoinName(e)}, секция ${nvBarRect(e.join, +e.w, +e.hh)} мм` }
        ]
      : []),
    {
      l: 'Класс герметичности',
      ro: tightTxt(e),
      tip: 'Класс системы задаётся в окне «Системы вентиляции»; без него — то, что даёт соединение (НЕВАТОМ, стр. 15)'
    }
  ];
}
