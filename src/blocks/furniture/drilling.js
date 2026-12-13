/**
 * blocks/furniture/drilling
 *
 * Drilling (присадка) of case furniture from the geometry of its parts. Every part carries its box in the unit
 * coordinates (x along the unit, y from the wall to the front, z up), so the joints are found by contact:
 * the end of one panel resting on the face of another is a butt joint, and it gets the connectors of the chosen
 * system — confirmat 7×50, or eccentric (minifix 15) + dowels 8×30. On top of the joints: shelf pins under the
 * adjustable shelves (system 32), hinge cups with INSERTA holes on the doors and mounting plates on the carcass,
 * drawer runner holes, handle holes through the fronts.
 *
 * Every hole is given in the part coordinates (x along the length L, y along the width W, from the part corner)
 * with its face: A — the face looking into the unit, B — the opposite face, E — an edge (x0 / x1 / y0 / y1).
 * The same holes give the drawings (part cells, drilling maps), the CSV for the machine and the hardware counts.
 */
import { libModelsOf } from '../catalog/index.js';
import { hingesFor } from './cabinets.js';
import { HW_HANDLE, HW_HINGE, HW_RUNNER } from './hw-blanks.js';
import { hwHingeBlocks, hwHingeZs, hwRunHoleZ } from './hw-models.js';
import { sfDrill, sfFix, sfYs } from './shelf-ecc.js';

/** Connection systems of the carcass. */
export var DR_JOIN = {
  conf: 'Конфирмат 7×50 (+ заглушки)',
  minifix: 'Эксцентрик Minifix 15 + шток + шкант 8×30'
};
/** Kinds of holes: label and colour on the drawings. */
export var DR_K = {
  conf: ['Конфирмат: пласть Ø7 насквозь / торец Ø5', '#111'],
  cam: ['Эксцентрик Ø15', '#7b3fb5'],
  bolt: ['Шток эксцентрика: пласть Ø5 / торец Ø8', '#7b3fb5'],
  dowel: ['Шкант 8×30: Ø8', '#2a6fdb'],
  pin: ['Полкодержатель Ø5', '#2a9d57'],
  cup: ['Чашка петли Ø35', '#d0451b'],
  ins: ['Петля, вкладыши INSERTA Ø8', '#d0451b'],
  plate: ['Монтажная планка петли Ø5', '#e08a1e'],
  run: ['Направляющая ящика Ø5', '#0f8a8a'],
  hdl: ['Ручка Ø5 насквозь', '#555']
};
const DR_TOL = 2.5;
const R1 = v => Math.round(v * 10) / 10;

/** Box of a part as lo / hi arrays, thickness axis, length and width axes. */
function pGeo(p) {
  const b = p.box;
  if (!b || b.length < 6) return null;
  const lo = [Math.min(b[0], b[3]), Math.min(b[1], b[4]), Math.min(b[2], b[5])];
  const hi = [Math.max(b[0], b[3]), Math.max(b[1], b[4]), Math.max(b[2], b[5])];
  const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  let at = 0;
  for (let i = 1; i < 3; i++) if (ext[i] < ext[at]) at = i;
  const o = [0, 1, 2].filter(i => i !== at);
  // the length axis: the one whose extent is closest to L
  const aL = Math.abs(ext[o[0]] - p.L) <= Math.abs(ext[o[1]] - p.L) ? o[0] : o[1];
  const aW = o[0] === aL ? o[1] : o[0];
  return { lo, hi, ext, at, aL, aW, t: ext[at] };
}
/** Place of a 3D point on a part: x along L, y along W (from the box corner). */
function toPart(G, q) {
  return { x: R1(q[G.aL] - G.lo[G.aL]), y: R1(q[G.aW] - G.lo[G.aW]) };
}
/** Spots of connectors along a joint of length L: 50 mm from the ends, ≤ 250 mm apart. */
function drSpots(L, edge = 50, pitch = 250) {
  if (L < 100) return [L / 2];
  const e = Math.min(edge, L * 0.2);
  const n = Math.max(0, Math.ceil((L - 2 * e) / pitch) - 1);
  const out = [];
  for (let k = 0; k <= n + 1; k++) out.push(e + (k * (L - 2 * e)) / (n + 1));
  return out;
}
const isFront = p =>
  /^Фасад|^Дверь-купе|Фальшпланка|^Добор|Панель глухая/.test(p.name) || p.grp === 'Фасады' || p.grp === 'Доборы';
const isInnerFront = p => /Фронт внутреннего ящика/.test(p.name);
const isLooseShelf = p => /^Полка/.test(p.name) && !/стационарн|над штангой/.test(p.name);
/** Parts that take connectors in the carcass: the false strips behind hinged doors (fd9) are joined to the shelves like a partition, the other spacers (coupe) are not drilled. */
const isCarcass = p =>
  p.box &&
  (p.mat === 'ldsp' || p.mat === 'front') &&
  !isFront(p) &&
  !isLooseShelf(p) &&
  p.grp !== 'Ящики' &&
  (!/^Проставка/.test(p.name) || /фальш-планка/.test(p.name)) &&
  !/Планка крепления|ХДФ|на клипсах/.test(p.name);

/**
 * Drilling of one unit. opts: { join: 'conf' | 'minifix', handle, hSize, wallUnit }.
 * Adds p.holes to the parts (a joint hole of the butting part carries mn — the name of the part it rests on) and returns the counts { conf, cam, dowel, pin, cups, plates, run, hdlScrews, halfOverlay }.
 */
export function drillUnit(U, opts = {}) {
  const join = opts.join === 'minifix' ? 'minifix' : 'conf';
  const parts = U.parts.filter(p => p.box);
  const G = new Map();
  for (const p of parts) {
    const g = pGeo(p);
    if (g) G.set(p, g);
    p.holes = [];
  }
  // centre of the carcass: decides which face of a panel looks inside
  const carc = parts.filter(p => isCarcass(p) && G.has(p));
  const cLo = [0, 1, 2].map(i => Math.min(...carc.map(p => G.get(p).lo[i])));
  const cHi = [0, 1, 2].map(i => Math.max(...carc.map(p => G.get(p).hi[i])));
  const ctr = [0, 1, 2].map(i => (cLo[i] + cHi[i]) / 2);
  const faceOf = (g, side) => {
    // side: 'lo' | 'hi' along the thickness axis → 'A' (inside) or 'B'
    const mid = (g.lo[g.at] + g.hi[g.at]) / 2;
    const inHi = ctr[g.at] >= mid;
    return (side === 'hi') === inHi ? 'A' : 'B';
  };
  const N = {
    ecc: 0,
    conf: 0,
    cam: 0,
    dowel: 0,
    pin: 0,
    pinShoe: 0,
    cups: 0,
    plates: 0,
    run: 0,
    hdlScrews: 0,
    halfOverlay: 0,
    joints: 0
  };
  const hole = (p, g, q, o) => p.holes.push({ ...toPart(g, q), ...o });

  /* ---------- butt joints ---------- */
  for (const B of carc) {
    const gb = G.get(B);
    for (const A of carc) {
      if (A === B) continue;
      const ga = G.get(A);
      const at = ga.at;
      if (gb.at === at) continue;
      let side = null;
      if (Math.abs(gb.lo[at] - ga.hi[at]) <= DR_TOL) side = 'hi';
      else if (Math.abs(gb.hi[at] - ga.lo[at]) <= DR_TOL) side = 'lo';
      if (!side) continue;
      const bt = gb.at,
        j = 3 - at - bt;
      // overlap on the face of A
      const o0 = Math.max(ga.lo[j], gb.lo[j]),
        o1 = Math.min(ga.hi[j], gb.hi[j]);
      const t0 = Math.max(ga.lo[bt], gb.lo[bt]),
        t1 = Math.min(ga.hi[bt], gb.hi[bt]);
      if (o1 - o0 < 30 || t1 - t0 < gb.t * 0.6) continue;
      N.joints++;
      const cB = (gb.lo[bt] + gb.hi[bt]) / 2; // the middle of B's thickness
      const zA = side === 'hi' ? ga.hi[at] : ga.lo[at]; // the contact plane
      const fA = faceOf(ga, side);
      // the edge of B that rests on A
      const endLo = Math.abs(gb.lo[at] - zA) <= DR_TOL;
      const edgeB = (gb.aL === at ? 'x' : 'y') + (endLo ? '0' : '1');
      const sp = drSpots(o1 - o0).map(s => o0 + s);
      const pt = (along, across, depthAxisVal) => {
        const q = [0, 0, 0];
        q[j] = along;
        q[bt] = across;
        q[at] = depthAxisVal;
        return q;
      };
      if (join === 'conf') {
        for (const s of sp) {
          hole(A, ga, pt(s, cB, zA), { f: fA, sd: side, d: 7, dep: R1(ga.t), thr: true, k: 'conf' });
          hole(B, gb, pt(s, cB, zA), { f: 'E', e: edgeB, d: 5, dep: R1(50 - ga.t + 2), k: 'conf', mn: A.name });
          N.conf++;
        }
      } else {
        // eccentrics at the spots, dowels 32 mm inside each of them
        const dw = [];
        sp.forEach((s, i) => {
          const dir = sp.length === 1 ? 1 : i < sp.length / 2 ? 1 : -1;
          for (const dd of sp.length === 1 ? [-32, 32] : [32 * dir]) {
            const v = s + dd;
            if (
              v > o0 + 20 &&
              v < o1 - 20 &&
              !dw.some(x => Math.abs(x - v) < 40) &&
              !sp.some(x => Math.abs(x - v) < 25)
            )
              dw.push(v);
          }
        });
        const camIn = endLo ? zA + 24 : zA - 24; // 24 mm from A's face, inside B
        const faceBin = (() => {
          // B's face that looks into the unit takes the eccentric
          const mid = (gb.lo[bt] + gb.hi[bt]) / 2;
          return ctr[bt] >= mid ? 'hi' : 'lo';
        })();
        for (const s of sp) {
          hole(A, ga, pt(s, cB, zA), { f: fA, sd: side, d: 5, dep: 11, k: 'bolt' });
          hole(B, gb, pt(s, cB, zA), { f: 'E', e: edgeB, d: 8, dep: 32, k: 'bolt', mn: A.name });
          hole(B, gb, pt(s, faceBin === 'hi' ? gb.hi[bt] : gb.lo[bt], camIn), {
            f: faceOf(gb, faceBin),
            sd: faceBin,
            d: 15,
            dep: R1(Math.min(13, gb.t - 3)),
            k: 'cam',
            mn: A.name
          });
          N.cam++;
        }
        for (const v of dw) {
          hole(A, ga, pt(v, cB, zA), { f: fA, sd: side, d: 8, dep: R1(Math.min(12, ga.t - 4)), k: 'dowel' });
          hole(B, gb, pt(v, cB, zA), { f: 'E', e: edgeB, d: 8, dep: 20, k: 'dowel', mn: A.name });
          N.dowel++;
        }
      }
    }
  }

  /* ---------- verticals: panels whose thickness is along x ---------- */
  // spacers beside inner drawers carry the runners and the hinge-side load too
  const verts = parts.filter(p => G.has(p) && G.get(p).at === 0 && (isCarcass(p) || /Проставка/.test(p.name)));
  /** The vertical that bounds the x position from the left ('L') or from the right ('R') and spans z, y. */
  const vertAt = (x, side, z, yF) => {
    let best = null,
      bd = Infinity;
    for (const v of verts) {
      const g = G.get(v);
      if (z < g.lo[2] - 1 || z > g.hi[2] + 1 || yF < g.lo[1] + 30) continue;
      const face = side === 'L' ? g.hi[0] : g.lo[0];
      const d_ = side === 'L' ? x - face : face - x;
      if (d_ > -g.t - 3 && d_ < 45 && Math.abs(d_) < bd) {
        bd = Math.abs(d_);
        best = v;
      }
    }
    return best;
  };

  /* ---------- shelf pins under the loose shelves ---------- */
  for (const sh of parts.filter(isLooseShelf)) {
    const g = G.get(sh);
    if (!g || g.at !== 2) continue;
    const fix = sfFix({ shelfFix: opts.shelfFix }),
      dr = fix ? sfDrill(fix) : null;
    if (dr) {
      // eccentric supports (cfg.shelfFix): the housing / eccentric hole in the underside of the shelf, the screw hole in the side panel at the height of the axis
      const zA = g.lo[2] + (dr.axis != null ? dr.axis : dr.axisOuter - 1);
      for (const side of ['L', 'R']) {
        const v = vertAt(side === 'L' ? g.lo[0] : g.hi[0], side, zA, g.hi[1]);
        if (!v) continue;
        const gv = G.get(v);
        for (const yy of sfYs(g.hi[1] - g.lo[1]).map(q => g.lo[1] + q)) {
          const xc = side === 'L' ? g.lo[0] + dr.edge : g.hi[0] - dr.edge;
          hole(sh, g, [xc, yy, g.lo[2]], {
            f: faceOf(g, 'lo'),
            sd: 'lo',
            d: dr.D,
            dep: dr.depth,
            k: 'cam',
            mn: 'полкодержатель эксцентриковый'
          });
          hole(v, gv, [side === 'L' ? gv.hi[0] : gv.lo[0], yy, zA], {
            f: faceOf(gv, side === 'L' ? 'hi' : 'lo'),
            sd: side === 'L' ? 'hi' : 'lo',
            d: dr.pinD,
            dep: R1(Math.min(Array.isArray(dr.pinDepth) ? dr.pinDepth[1] : dr.pinDepth, gv.t - 4)),
            k: 'pin'
          });
          N.pin++;
          N.ecc++;
          if (/обувная/.test(sh.name)) N.pinShoe++;
        }
      }
      continue;
    }
    const zH = g.lo[2] - 7; // pin hole centre: 7 mm under the shelf
    for (const side of ['L', 'R']) {
      const v = vertAt(side === 'L' ? g.lo[0] : g.hi[0], side, zH, g.hi[1]);
      if (!v) continue;
      const gv = G.get(v);
      const yF = Math.min(gv.hi[1], g.hi[1]) - 37;
      const span = Math.max(0, Math.floor((g.hi[1] - g.lo[1] - 74) / 32) * 32);
      const ys = span >= 64 ? [yF, yF - span] : [yF];
      for (const y of ys) {
        const q = [side === 'L' ? gv.hi[0] : gv.lo[0], y, zH];
        hole(v, gv, q, {
          f: faceOf(gv, side === 'L' ? 'hi' : 'lo'),
          sd: side === 'L' ? 'hi' : 'lo',
          d: 5,
          dep: R1(Math.min(12, gv.t - 4)),
          k: 'pin'
        });
        N.pin++;
        if (/обувная/.test(sh.name)) N.pinShoe++;
      }
    }
  }

  /* ---------- fronts: hinges, runners, handles ---------- */
  const hingeSides = new Map(); // vertical → set of sides with hinge plates
  for (const f of parts.filter(p => (isFront(p) || isInnerFront(p)) && G.has(p))) {
    const g = G.get(f);
    if (g.at !== 1) continue; // fronts stand across y
    // a door / a drawer front of an item of sheets (sheet-furniture, a kitchen module of own parts) is known by the kind of the part (pk), not by the name the owner typed
    const door = /Фасад распашной|антресоли распашной/.test(f.name) || f.pk === 'door';
    const hdlDrawer = /^Фасад ящика/.test(f.name) || f.pk === 'dfront';
    const drawer = hdlDrawer || /Фронт внутреннего ящика/.test(f.name);
    const mo = +opts.hSize || (f.W < 450 || door ? 128 : 160);
    // the inner face of the front: towards the carcass (−y)
    const yIn = g.lo[1];
    if (door && (f.hinge === 'L' || f.hinge === 'R') && f.L > 150) {
      const n = hingesFor(f.L, f.W, f.kgm2 || (f.mat === 'ldsp' ? 11.5 : 13));
      // the places of the hinges: the usual ones, moved off the shelves, bottoms, drawers and rods beside the plates (hwHingeZs: the same as in 3D)
      const vMid = vertAt(f.hinge === 'L' ? g.lo[0] + 20 : g.hi[0] - 20, f.hinge, g.lo[2] + f.L / 2, g.lo[1]);
      const gvM = vMid && G.get(vMid);
      const zs = hwHingeZs(
        f.L,
        n,
        gvM ? hwHingeBlocks(parts, U.blocks, f.hinge, f.hinge === 'L' ? gvM.hi[0] : gvM.lo[0], yIn, g.lo[2]) : null
      );
      const xE = f.hinge === 'L' ? g.lo[0] : g.hi[0],
        sg = f.hinge === 'L' ? 1 : -1;
      for (const zz of zs) {
        const z = g.lo[2] + zz;
        hole(f, g, [xE + sg * HW_HINGE.cup.u, yIn, z], {
          f: 'A',
          sd: 'lo',
          d: HW_HINGE.cup.d,
          dep: HW_HINGE.cup.dep,
          k: 'cup'
        });
        for (const dz of [-HW_HINGE.ins.dv, HW_HINGE.ins.dv])
          hole(f, g, [xE + sg * (HW_HINGE.cup.u + HW_HINGE.ins.du), yIn, z + dz], {
            f: 'A',
            sd: 'lo',
            d: HW_HINGE.ins.d,
            dep: HW_HINGE.ins.dep,
            k: 'ins'
          });
        N.cups++;
        // mounting plate on the carcass
        const v = vertAt(f.hinge === 'L' ? g.lo[0] + 20 : g.hi[0] - 20, f.hinge, z, g.lo[1]);
        if (v) {
          const gv = G.get(v);
          const sideV = f.hinge === 'L' ? 'hi' : 'lo';
          for (const dz of [-HW_HINGE.plate.dv, HW_HINGE.plate.dv])
            hole(v, gv, [sideV === 'hi' ? gv.hi[0] : gv.lo[0], gv.hi[1] - HW_HINGE.plate.u, z + dz], {
              f: faceOf(gv, sideV),
              sd: sideV,
              d: HW_HINGE.plate.d,
              dep: R1(Math.min(HW_HINGE.plate.depMax, gv.t - 4)),
              k: 'plate'
            });
          N.plates++;
          if (!hingeSides.has(v)) hingeSides.set(v, new Set());
          hingeSides.get(v).add(sideV);
        }
      }
    }
    if (drawer) {
      // the screws of the runner (fr1): the same height as the runner of the 3D — HW_RUN_UP over the bottom of the front plus the middle of the rail plate
      const zr = g.lo[2] + hwRunHoleZ();
      for (const side of ['L', 'R']) {
        const v = vertAt(side === 'L' ? g.lo[0] + 20 : g.hi[0] - 20, side, zr, g.lo[1]);
        if (!v) continue;
        const gv = G.get(v);
        const yF = Math.min(gv.hi[1], g.lo[1]);
        for (const off of HW_RUNNER.us) {
          const y = yF - off;
          if (y < gv.lo[1] + 20) break;
          hole(v, gv, [side === 'L' ? gv.hi[0] : gv.lo[0], y, zr], {
            f: faceOf(gv, side === 'L' ? 'hi' : 'lo'),
            sd: side === 'L' ? 'hi' : 'lo',
            d: HW_RUNNER.d,
            dep: R1(Math.min(HW_RUNNER.depMax, gv.t - 4)),
            k: 'run'
          });
          N.run++;
        }
      }
    }
    // handles: through holes from the inner face
    const H = opts.handle;
    if (
      (H === 'bar' || H === 'long' || H === 'knob' || H === 'leather') &&
      ((door && (f.pk !== 'door' || f.hinge === 'L' || f.hinge === 'R')) || hdlDrawer)
    ) {
      const pts = [];
      if (door) {
        const yE = f.hinge === 'R' ? g.lo[0] + 40 : g.hi[0] - 40;
        let zc;
        if (f.L > 1200) zc = Math.max(g.lo[2] + mo / 2 + 60, Math.min(g.hi[2] - mo / 2 - 60, 1050));
        else zc = opts.wallUnit ? g.lo[2] + 60 + mo / 2 : g.hi[2] - 60 - mo / 2;
        if (H === 'knob') pts.push([yE, zc]);
        else pts.push([yE, zc - mo / 2], [yE, zc + mo / 2]);
      } else {
        const xc = (g.lo[0] + g.hi[0]) / 2,
          zc = f.L < 250 ? (g.lo[2] + g.hi[2]) / 2 : g.hi[2] - 60;
        if (H === 'knob') pts.push([xc, zc]);
        else pts.push([xc - mo / 2, zc], [xc + mo / 2, zc]);
      }
      for (const [x, z] of pts) {
        hole(f, g, [x, yIn, z], { f: 'A', sd: 'lo', d: HW_HANDLE.d, dep: R1(g.t), thr: true, k: 'hdl' });
        N.hdlScrews++;
      }
    }
  }
  for (const s of hingeSides.values()) if (s.size === 2) N.halfOverlay++;
  return N;
}
/** Signature of the drilling of a part (identical parts share a position only with identical holes). */
export function drSig(p) {
  return (p.holes || [])
    .map(h => [h.k, h.f, h.e || '', Math.round(h.x), Math.round(h.y), h.d].join(':'))
    .sort()
    .join(';');
}
/** Hardware rows from the drilling counts: [name, qty, unit]. */
export function drHardware(N, join) {
  const out = [];
  const add_ = (n, q, u = 'шт') => {
    if (q > 0) out.push([n, q, u]);
  };
  if (join === 'minifix') {
    add_('Эксцентрик Minifix 15 (корпус)', N.cam);
    add_('Шток эксцентрика (под Ø5, ввинчиваемый)', N.cam);
    add_('Заглушка эксцентрика Ø15', N.cam);
    add_('Шкант 8×30', N.dowel);
  } else {
    add_('Конфирмат 7×50', N.conf);
    add_('Заглушка конфирмата (в цвет ЛДСП)', N.conf);
  }
  add_('Евровинт 6,3×16 (монтажные планки, направляющие)', N.plates * 2 + N.run);
  add_('Винт М4×25 для ручек', N.hdlScrews);
  return out;
}
/** Names of the hardware rows that the drilling counts (drHardware): a row of the item's own list with such a name is replaced by the drilled count. */
const DR_ROW =
  /^(Конфирмат 7×50|Заглушка конфирмата|Эксцентрик Minifix|Шток эксцентрика|Заглушка эксцентрика|Шкант 8×30|Евровинт|Винт М4×25)/;
/**
 * The hardware rows of an item with the fasteners from the drilling: the rows of `rows` ([name, qty, unit]) that drHardware counts (confirmats and caps, eccentrics, dowels,
 * Eurovint screws, handle screws) are dropped and the rows of drHardware(N, join) stand in their place, so the bill, the drawing set and the 3D show one number (the holes).
 * @param {Array<[string, number, string]>} rows rows of the item
 * @param {object} N counts of drillUnit (summed over the item)
 * @param {string} join 'conf' | 'minifix'
 * @returns {Array<[string, number, string]>}
 */
export function drRows(rows, N, join) {
  return rows.filter(r => !DR_ROW.test(r[0])).concat(drHardware(N, join));
}
/** The drilling of all parts as CSV (one line per hole) for the machine operator. */
export function drCSV(M) {
  const L = ['Поз.;Деталь;L;W;t;Пласть;Торец;X;Y;Ø;Глубина;Насквозь;Назначение'];
  for (const p of M.P) {
    const hs = (p.ex && p.ex.holes) || [];
    for (const h of hs)
      L.push(
        [
          p.no,
          p.name,
          p.L,
          p.W,
          p.t,
          h.f,
          h.e || '',
          String(h.x).replace('.', ','),
          String(h.y).replace('.', ','),
          h.d,
          String(h.dep).replace('.', ','),
          h.thr ? 'да' : '',
          (DR_K[h.k] || [h.k])[0]
        ].join(';')
      );
  }
  return L.join('\r\n');
}

/** Numbers of the confirmat bore in the face the head sits in: the data of the model `meta.drill.face` (tools/gen-confirmat.js), the table when it is not loaded. */
function drConfFace() {
  const r = libModelsOf('furniture', 'screw').find(m => m.meta && m.meta.kind === 'confirmat');
  const f = r && r.meta.drill && r.meta.drill.face;
  return f ? { ...f } : { d: 7, head: 10, rim: 2.5, headH: 4 };
}
/** Kinds of holes that are cut into the 3D boxes: the panels and the fronts (the handle holes and the INSERTA holes; the hinge cups of the fronts are cut by the pockets of their own, `opts.cups` cuts them too). */
const DR_3D = new Set(['conf', 'bolt', 'dowel', 'cam', 'pin', 'plate', 'run', 'hdl', 'ins']);
/**
 * The 3D bores of the parts of a drilled unit (after drillUnit): the same holes as the drawing and the CSV, as `mb.bores` items in the coordinates of the box of the part
 * (add the offset of the unit with `dx, dy, dz`). A confirmat hole of the panel the head sits in is entered from the face opposite to the joint, with the countersink of the head
 * (drConfFace) and goes through; the others are blind holes of the diameter and the depth of the record. Returns Map part → [{ p, a, s, prof, thru, k }]; `heads` of an item marks a confirmat head.
 * @param {object[]} parts parts with `box` and `holes`
 * @param {number[]} [off] offset [dx, dy, dz] of the boxes
 * @param {{ cups?: boolean }} [opts] `cups`: the hinge cups are bored too (a front that has no pockets of its own: an item of sheets, a module of own parts)
 * @returns {Map<object, object[]>}
 */
export function drBores(parts, off = [0, 0, 0], opts = {}) {
  const out = new Map(),
    cf = drConfFace();
  for (const p of parts) {
    const g = p.box && pGeo(p);
    if (!g || !p.holes) continue;
    const list = [];
    for (const h of p.holes) {
      if (!DR_3D.has(h.k) && !(opts.cups && h.k === 'cup')) continue;
      const q = [0, 0, 0];
      let ia, sg;
      if (h.f === 'E') {
        ia = h.e[0] === 'x' ? g.aL : g.aW;
        sg = h.e[1] === '0' ? -1 : 1;
        q[ia] = sg < 0 ? g.lo[ia] : g.hi[ia];
        q[g.at] = (g.lo[g.at] + g.hi[g.at]) / 2;
        const o = ia === g.aL ? g.aW : g.aL;
        q[o] = g.lo[o] + (o === g.aL ? h.x : h.y);
      } else {
        if (!h.sd) continue;
        ia = g.at;
        sg = h.sd === 'lo' ? -1 : 1;
        const head = h.k === 'conf' && h.thr;
        if (head) sg = -sg;
        q[ia] = sg < 0 ? g.lo[ia] : g.hi[ia];
        q[g.aL] = g.lo[g.aL] + h.x;
        q[g.aW] = g.lo[g.aW] + h.y;
      }
      const b = { p: [q[0] + off[0], q[1] + off[1], q[2] + off[2]], a: ia, s: sg, k: h.k };
      if (h.k === 'conf' && h.thr) {
        b.prof = [
          [cf.head / 2, 0],
          [cf.head / 2, cf.rim],
          [cf.d / 2, cf.headH],
          [cf.d / 2, g.t]
        ];
        b.thru = true;
        b.head = true;
      } else {
        b.prof = [
          [h.d / 2, 0],
          [h.d / 2, h.dep]
        ];
        b.thru = h.dep >= g.t - 0.05;
      }
      list.push(b);
    }
    if (list.length) out.set(p, list);
  }
  return out;
}
