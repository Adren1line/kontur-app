/**
 * blocks/building/structure/reinforcement.js
 *
 * Reinforcement inside walls (steel tubes, OSB/plywood) and point loads with a simple verdict.
 */
import { S, ensureLayer, view } from '../../../core/document.js';
import { C, D2R, TAU, TFONT, ctx } from '../../../core/env.js';
import { P, add, clamp, dist, dot, fmt, fmtNum, inPoly, mul, segPt, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { MB } from '../../../core/mesh.js';
import { entsPush, newId, selSet } from '../../../core/model-api.js';
import {
  angleId,
  profileAngle,
  profileExtrude,
  profileId,
  profileProps,
  profileReady,
  profileRowPut,
  profileSpecRows
} from '../../../core/profile.js';
import { XT } from '../../../core/xt.js';
import { teceModuleAt } from '../../plumbing/index.js';
import { esc, log, xGroups } from '../../uikit/index.js';
import { hexA, pathPoly, seg, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { SH_T } from '../walls/gkl-sheets.js';
import { wallFrameMid, wallLining } from '../walls/wall-lining.js';
import { cavityOf, coreOf, isKnauf, sheetLayers } from '../walls/wall-types.js';
import { byId, wallFrame, wallInfo } from '../walls/walls.js';

/* ---------- reinforcements inside walls: steel tubes, OSB / plywood ---------- */
const TUBES = [
  '40x20x2',
  '40x40x2',
  '50x25x2',
  '50x50x2',
  '60x30x2',
  '60x40x2',
  '60x40x3',
  '80x40x3',
  '100x50x3',
  'TECE'
];
/* TECEprofil: the TECE mounting system — galvanised 33×33 profile (the section of the official model 9000000, mm),
   joined by connecting angles 9010002 and fixed to the wall / floor by its brackets, no welding. The section, its area and
   inertia come from the model record (core/profile.js); the extrusion along the bar is built by the generator. */
const TECE_SEC = { h: 33, b: 33, t: 1 };
const isTece = s => String(s).startsWith('TECE');
/** Display name of a tube size. */
function tubeName(s) {
  if (!isTece(s)) return String(s).replace(/x/g, '×');
  const t = tubeSec(s);
  return `TECEprofil ${t.b}×${t.h}`;
}
export const PANEL_M = {
  osb: { n: 'ОСП-3', caps: { 12: [350, 700], 15: [450, 850], 18: [600, 1000], 22: [700, 1150] } },
  ply: { n: 'Фанера ФСФ', caps: { 12: [450, 850], 15: [600, 1000], 18: [800, 1200], 21: [900, 1350] } },
  bar: { n: 'Брус сухой 50×40', caps: { 40: [700, 1000] } }
};
/** Section of a tube size: { h, b, t } in mm (TECEprofil — from the model 9000000). */
export function tubeSec(s) {
  if (isTece(s)) {
    const p = profileProps(profileId());
    return p ? { h: p.h, b: p.b, t: p.t } : TECE_SEC;
  }
  const m = String(s).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/);
  if (!m) return { h: 40, b: 20, t: 2 };
  return { h: +m[1], b: +m[2], t: +m[3] };
}
function tubeProps(s) {
  if (isTece(s)) {
    const p = profileProps(profileId());
    if (p) return p;
  }
  const { h, b, t } = tubeSec(s);
  const I = (b * h ** 3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12;
  const Ib = (h * b ** 3 - (h - 2 * t) * (b - 2 * t) ** 3) / 12;
  return { h, b, t, I, W: (2 * I) / h, Ib, Wb: (2 * Ib) / b, kg: (2 * (h + b) - 4 * t) * t * 7.85e-3 };
}
/**
 * The depth of the frame a reinforcement tube of the wall w stands in, mm: the frame band of its lining (wallLining — the tube stands in its
 * plane, wallFrameMid), else the profile of the framed type (cavityOf); 0 — not a framed wall.
 * @param {object} w the wall
 * @returns {number}
 */
export function reinfCavity(w) {
  const Ln = wallLining(w);
  if (Ln) {
    const m = wallFrameMid(w);
    const l = Ln.linings.find(x => Math.abs((x.frame.y0 + x.frame.y1) / 2 - m) < 0.01) || Ln.linings[0];
    return Math.round((l.frame.y1 - l.frame.y0) * 10) / 10;
  }
  return cavityOf(w);
}
export function hostPt(e) {
  const w = byId(e.host);
  if (!w || w.type !== 'wall') return null;
  const wi = wallInfo(w);
  return { w, wi, p: (t, d = 0) => add(add(w.a, mul(wi.u, t)), mul(wi.n, d)) };
}
const TOP_M = {
  wood: ['Щит/массив дерева', 700],
  ldsp: ['ЛДСП/МДФ', 750],
  stone: ['Камень/кварцевый агломерат', 2500],
  ply: ['Фанера', 650]
};
export const isCons = e => e.kind === 'tube' && e.orient === 'c';
/**
 * Joints of a TECEprofil tube with the other TECEprofil tubes of the same wall: { a: connecting angles [{ P, ey, ez }] in the
 * wall frame (t, y, z) — see profileAngle, t0 / t1: the ends of a rail cut back to the faces of the posts it rests on }.
 * A rail end within 60 mm of a post gets an angle above and / or below the rail (where the post continues); a console on a
 * post gets two (above and below). Tubes of other sizes and plates have none.
 */
function teceJoints(e) {
  const o = { a: [], t0: e.t0, t1: e.t1 };
  if (e.kind !== 'tube' || !isTece(e.size)) return o;
  const ts = tubeSec(e.size),
    hb = ts.b / 2;
  if (e.orient === 'c' && e.fix === 'post') {
    const y = e.side * hb;
    o.a.push({ P: [e.t, y, e.z], ey: [0, -e.side, 0], ez: [0, 0, 1] });
    o.a.push({ P: [e.t, y, e.z - ts.h], ey: [0, -e.side, 0], ez: [0, 0, -1] });
    return o;
  }
  if (e.orient !== 'h') return o;
  const posts = S.ents.filter(
    x => x.type === 'reinf' && x !== e && x.host === e.host && x.kind === 'tube' && x.orient === 'v' && isTece(x.size)
  );
  for (const end of [0, 1]) {
    const te = end ? e.t1 : e.t0,
      tin = end ? e.t0 : e.t1;
    const post = posts.find(
      x => Math.abs(x.t - te) <= 60 && e.z >= Math.min(x.z0, x.z1) - hb && e.z <= Math.max(x.z0, x.z1) + hb
    );
    if (!post) continue;
    const dir = Math.sign(te - tin) || 1,
      face = post.t - dir * hb;
    o[end ? 't1' : 't0'] = face;
    const up = Math.max(post.z0, post.z1) - e.z > hb + 40,
      down = e.z - Math.min(post.z0, post.z1) > hb + 40;
    if (up || !down) o.a.push({ P: [face, 0, e.z + hb], ey: [dir, 0, 0], ez: [0, 0, 1] });
    if (down) o.a.push({ P: [face, 0, e.z - hb], ey: [dir, 0, 0], ez: [0, 0, -1] });
  }
  return o;
}
function topMass(e) {
  const t = e.top;
  if (!t || !t.on) return 0;
  return ((t.w * t.d * t.th) / 1e9) * (TOP_M[t.mat] || TOP_M.wood)[1];
}
XT.reinf = {
  layer: 'Усиления',
  hosted: true,
  net: 'str',
  /** The line segments of the reinforcement on its host, [] when the host is gone (hook segs of the contract). */
  segs(e) {
    const H = hostPt(e);
    if (!H) return [];
    if (e.kind === 'tube') {
      const m = wallFrameMid(H.w);
      if (e.orient === 'v') return [[H.p(e.t, m), H.p(e.t, m)]];
      if (e.orient === 'c') {
        const f = (e.side * H.w.th) / 2;
        return [[H.p(e.t, e.fix === 'post' ? m : f), H.p(e.t, f + e.side * e.out)]];
      }
      return [[H.p(e.t0, m), H.p(e.t1, m)]];
    }
    const d = e.side * (H.w.th / 2 - SH_T * Math.max(1, sheetLayers(H.w, e.side)) - (e.th || 18) / 2);
    return [[H.p(e.t0, d), H.p(e.t1, d)]];
  },
  prims(e) {
    return XT.reinf.segs(e).map(([a, b]) => ({ t: 's', a, b: dist(a, b) < 1 ? add(b, P(0.01, 0)) : b }));
  },
  dist(e, p) {
    const s = XT.reinf.segs(e);
    if (!s.length) return null;
    let m = Math.min(...s.map(([a, b]) => dist(segPt(a, b, p), p))) - 30;
    if (isCons(e) && e.top && e.top.on) {
      const q = consTop(e);
      if (q && inPoly(p, q)) m = Math.min(m, 20);
    }
    return Math.max(0, m);
  },
  keys: e =>
    XT.reinf.segs(e).flatMap(([a, b]) => [
      { p: a, k: 'end' },
      { p: b, k: 'end' }
    ]),
  sample: e => {
    const s = XT.reinf.segs(e).flat();
    const q = isCons(e) ? consTop(e) : null;
    return q ? s.concat(q) : s;
  },
  map(n, e, f) {
    const H = hostPt(e);
    if (!H) return;
    const d = t => dot(sub(f(H.p(t)), H.w.a), H.wi.u);
    if (e.kind === 'tube' && (e.orient === 'v' || e.orient === 'c')) n.t = d(e.t);
    else {
      n.t0 = d(e.t0);
      n.t1 = d(e.t1);
    }
  },
  grips(e, set) {
    const H = hostPt(e);
    if (!H) return [];
    const tp = p => dot(sub(p, H.w.a), H.wi.u);
    if (e.kind === 'tube' && e.orient === 'v') return [{ p: H.p(e.t), apply: set((n, p) => (n.t = tp(p))) }];
    if (isCons(e)) {
      const [a, b] = XT.reinf.segs(e)[0];
      return [
        { p: a, apply: set((n, p) => (n.t = tp(p))) },
        {
          p: b,
          apply: set((n, p) => {
            n.t = tp(p);
            n.out = Math.max(50, Math.round(dot(sub(p, H.w.a), H.wi.n) * e.side - H.w.th / 2));
          })
        }
      ];
    }
    return [
      { p: H.p(e.t0), apply: set((n, p) => (n.t0 = tp(p))) },
      { p: H.p(e.t1), apply: set((n, p) => (n.t1 = tp(p))) }
    ];
  },
  draw(e, color, o, ghost, col) {
    const H = hostPt(e);
    if (!H) return;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (e.kind === 'tube') {
      const ts = tubeSec(e.size);
      const sq = c => {
        const u = H.wi.u,
          n = H.wi.n;
        pathPoly([
          add(add(c, mul(u, -ts.b / 2)), mul(n, -ts.h / 2)),
          add(add(c, mul(u, ts.b / 2)), mul(n, -ts.h / 2)),
          add(add(c, mul(u, ts.b / 2)), mul(n, ts.h / 2)),
          add(add(c, mul(u, -ts.b / 2)), mul(n, ts.h / 2))
        ]);
        ctx.fill();
        if (view.k * ts.b < 6) {
          const s = w2s(c);
          ctx.beginPath();
          ctx.arc(s.x, s.y, 3.5, 0, TAU);
          ctx.fill();
        }
      };
      if (e.orient === 'v') sq(H.p(e.t, wallFrameMid(H.w)));
      else if (e.orient === 'c') {
        const [a, b] = XT.reinf.segs(e)[0];
        if (e.fix === 'post') sq(H.p(e.t, wallFrameMid(H.w)));
        ctx.lineWidth = Math.max(2.5, ts.b * view.k);
        ctx.lineCap = 'butt';
        seg(a, b);
        const q = consTop(e);
        if (q) {
          ctx.lineWidth = 1.2;
          ctx.setLineDash([7, 4]);
          pathPoly(q);
          ctx.stroke();
          ctx.setLineDash([]);
          if (!ghost) {
            ctx.save();
            pathPoly(q);
            ctx.fillStyle = hexA(col, 0.08);
            ctx.fill();
            ctx.restore();
          }
        }
      } else {
        ctx.lineWidth = Math.max(2, ts.h * view.k * 0.4);
        ctx.setLineDash([6, 3]);
        seg(H.p(e.t0, wallFrameMid(H.w)), H.p(e.t1, wallFrameMid(H.w)));
        ctx.setLineDash([]);
      }
    } else {
      const [a, b] = XT.reinf.segs(e)[0];
      ctx.lineWidth = Math.max(2.5, (e.th || 18) * view.k);
      ctx.globalAlpha *= 0.85;
      seg(a, b);
    }
    if (o.hover || o.sel) {
      const [, b] = XT.reinf.segs(e)[0];
      const s = w2s(b);
      ctx.font = `10.5px ${TFONT}`;
      ctx.fillText(
        e.kind === 'tube'
          ? `${isCons(e) ? 'Консоль' : 'Труба'} ${tubeName(e.size)}${isCons(e) ? `, вылет ${fmt(e.out)}` : ''}`
          : `${PANEL_M[e.kind].n} ${e.th} мм`,
        s.x + 8,
        s.y - 8
      );
    }
  },
  k3: e => {
    const w = byId(e.host);
    return w
      ? [w.a, w.b, w.th, w.z, wallFrameMid(w), profileReady(profileId()), profileReady(angleId()), teceJoints(e)]
      : 0;
  },
  build3(e) {
    const H = hostPt(e);
    if (!H) return null;
    const F = wallFrame(H.w);
    const mb = MB(F.xf);
    if (e.kind === 'tube') {
      const ts = tubeSec(e.size);
      const nm = tubeName(e.size);
      const tcol = isTece(e.size) ? '#b9c0c7' : '#5e6670';
      const tece = isTece(e.size),
        pid = profileId(),
        J = teceJoints(e),
        fm = wallFrameMid(H.w); // the plane of the frame (a lining with a gap: off the axis)
      if (e.orient === 'v') {
        if (
          !(
            tece &&
            profileExtrude(mb, pid, (s, x, y) => [e.t + x, fm + y, Math.min(e.z0, e.z1) + s], 0, Math.abs(e.z1 - e.z0))
          )
        ) {
          mb.tag((tece ? 'Профиль ' : 'Труба профильная ') + nm);
          mb.box(e.t - ts.b / 2, fm - ts.h / 2, e.z0, e.t + ts.b / 2, fm + ts.h / 2, e.z1, tcol);
        }
      } else if (e.orient === 'c') {
        const f = (e.side * H.w.th) / 2,
          y0 = e.fix === 'post' ? fm : f,
          y1 = f + e.side * e.out;
        const yA = e.fix === 'post' && tece ? fm + e.side * (ts.h / 2) : y0; // a console on a post starts at the face of the post
        if (
          !(
            tece &&
            profileExtrude(mb, pid, (s, x, y) => [e.t + x, yA + e.side * s, e.z - ts.h / 2 + y], 0, Math.abs(y1 - yA))
          )
        ) {
          mb.tag('Консоль ' + nm);
          mb.box(e.t - ts.b / 2, Math.min(y0, y1), e.z - ts.h, e.t + ts.b / 2, Math.max(y0, y1), e.z, tcol);
        }
        if (e.fix === 'post') {
          if (
            !(
              tece &&
              profileExtrude(
                mb,
                pid,
                (s, x, y) => [e.t + x, fm + y, Math.min(e.z0, e.z1) + s],
                0,
                Math.abs(e.z1 - e.z0)
              )
            )
          ) {
            mb.tag('Стойка в стене ' + nm);
            mb.box(
              e.t - ts.b / 2,
              fm - ts.h / 2,
              Math.min(e.z0, e.z1),
              e.t + ts.b / 2,
              fm + ts.h / 2,
              Math.max(e.z0, e.z1),
              tcol
            );
          }
        } else {
          mb.tag('Пластина с анкерами');
          mb.box(
            e.t - 60,
            Math.min(f, f + e.side * 6),
            e.z - 260,
            e.t + 60,
            Math.max(f, f + e.side * 6),
            e.z + 40,
            '#4b5058'
          );
        }
        if (e.top && e.top.on) {
          const t = e.top;
          mb.tag('Столешница');
          const yA = f,
            yB = f + e.side * t.d;
          mb.box(
            e.t + (t.dx || 0) - t.w / 2,
            Math.min(yA, yB),
            e.z,
            e.t + (t.dx || 0) + t.w / 2,
            Math.max(yA, yB),
            e.z + t.th,
            t.mat === 'stone' ? '#d8d4cc' : t.mat === 'ldsp' ? '#e6e1d8' : '#b48a5c'
          );
        }
      } else {
        const ta = Math.min(J.t0, J.t1);
        if (!(tece && profileExtrude(mb, pid, (s, x, y) => [ta + s, fm + x, e.z + y], 0, Math.abs(J.t1 - J.t0)))) {
          mb.tag((tece ? 'Профиль ' : 'Труба профильная ') + nm);
          mb.box(
            Math.min(e.t0, e.t1),
            fm - ts.h / 2,
            e.z - ts.b / 2,
            Math.max(e.t0, e.t1),
            fm + ts.h / 2,
            e.z + ts.b / 2,
            '#5e6670'
          );
        }
      }
      if (tece) for (const a of J.a) profileAngle(mb, angleId(), [a.P[0], a.P[1] + fm, a.P[2]], a.ey, a.ez);
    } else {
      const lyr = Math.max(1, sheetLayers(H.w, e.side));
      const y1 = e.side * (H.w.th / 2 - SH_T * lyr),
        y0 = y1 - e.side * (e.th || 18);
      mb.tag(PANEL_M[e.kind].n);
      mb.box(
        Math.min(e.t0, e.t1),
        Math.min(y0, y1),
        e.z0,
        Math.max(e.t0, e.t1),
        Math.max(y0, y1),
        e.z1,
        e.kind === 'ply' ? '#d9b67c' : '#c9a46a'
      );
    }
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e =>
    e.kind === 'tube'
      ? isCons(e)
        ? `Консоль ${tubeName(e.size)}, вылет ${fmt(e.out)}`
        : `Усиление: труба ${tubeName(e.size)}`
      : `Усиление: ${PANEL_M[e.kind].n} ${e.th} мм`,
  panel(e) {
    const H = hostPt(e);
    const cav = H ? reinfCavity(H.w) : 0;
    const ts = tubeSec(e.size);
    const C_ = isCons(e);
    const G = [
      [
        'Усиление',
        e.kind === 'tube' ? (C_ ? 'консоль' : 'труба') : PANEL_M[e.kind].n,
        [
          [
            'Вид',
            'kind',
            's',
            [
              ['tube', 'Труба профильная (черновая)'],
              ['osb', 'ОСП'],
              ['ply', 'Фанера'],
              ['bar', 'Брус']
            ]
          ],
          ...(e.kind === 'tube'
            ? [
                [
                  'Сечение (высота×ширина×стенка)',
                  'size',
                  's',
                  TUBES.map(t => [t, isTece(t) ? 'TECEprofil 33×33 (система TECE, без сварки)' : t.replace(/x/g, '×')])
                ],
                [
                  'Ориентация',
                  'orient',
                  's',
                  [
                    ['v', 'Вертикальная стойка'],
                    ['h', 'Горизонтальный ригель'],
                    ['c', 'Консоль из стены (вылет наружу)']
                  ]
                ],
                ...(e.orient === 'v'
                  ? [
                      ['Положение по стене', 't', 'n'],
                      ['Низ', 'z0', 'n'],
                      ['Верх', 'z1', 'n'],
                      [
                        'Крепление концов',
                        'fix',
                        's',
                        [
                          ['slab', 'анкеры в пол и перекрытие'],
                          ['studs', 'к профилям каркаса']
                        ]
                      ]
                    ]
                  : e.orient === 'c'
                    ? [
                        ['Положение по стене', 't', 'n'],
                        ['Верх консоли, отметка', 'z', 'n'],
                        ['Вылет от стены, мм', 'out', 'n'],
                        [
                          'Сторона',
                          'side',
                          's',
                          [
                            [1, 'А'],
                            [-1, 'Б']
                          ]
                        ],
                        [
                          'Заделка',
                          'fix',
                          's',
                          [
                            ['post', 'стойка в стене (пол — перекрытие)'],
                            ['anchor', 'пластина на анкерах в несущую стену']
                          ]
                        ],
                        ...(e.fix === 'post'
                          ? [
                              ['Стойка: низ', 'z0', 'n'],
                              ['Стойка: верх', 'z1', 'n']
                            ]
                          : [])
                      ]
                    : [
                        ['От', 't0', 'n'],
                        ['До', 't1', 'n'],
                        ['Высота оси', 'z', 'n'],
                        [
                          'Крепление концов',
                          'fix',
                          's',
                          [
                            ['studs', 'к стойкам каркаса'],
                            ['slab', 'анкеры в несущую стену/колонну']
                          ]
                        ]
                      ])
              ]
            : [
                ['Толщина, мм', 'th', 's', Object.keys(PANEL_M[e.kind].caps).map(k => [+k, k])],
                [
                  'Сторона',
                  'side',
                  's',
                  [
                    [1, 'А'],
                    [-1, 'Б']
                  ]
                ],
                ['От', 't0', 'n'],
                ['До', 't1', 'n'],
                ['Низ', 'z0', 'n'],
                ['Верх', 'z1', 'n']
              ])
        ]
      ]
    ];
    if (C_) {
      e.top = e.top || { on: false, w: 1200, d: Math.max(300, e.out), th: 40, mat: 'wood', dx: 0 };
      G.push([
        'Столешница',
        e.top.on ? `${fmt(e.top.w)}×${fmt(e.top.d)}, ≈${Math.round(topMass(e))} кг` : 'нет',
        [
          ['Показать столешницу', 'top.on', 'b'],
          ...(e.top.on
            ? [
                ['Длина вдоль стены', 'top.w', 'n'],
                ['Глубина', 'top.d', 'n'],
                ['Толщина', 'top.th', 'n'],
                ['Смещение по стене', 'top.dx', 'n'],
                ['Материал', 'top.mat', 's', Object.entries(TOP_M).map(([k, v]) => [k, v[0]])]
              ]
            : [])
        ]
      ]);
    }
    let warn = '';
    if (H && e.kind === 'tube' && cav && ts.h > cav && !(C_ && e.fix === 'anchor'))
      warn = `<p class="bad">Труба высотой сечения ${ts.h} мм не помещается в каркас ${cav} мм — возьмите сечение меньше или разверните.</p>`;
    if (H && !isKnauf(H.w) && !(C_ && e.fix === 'anchor'))
      warn += `<p class="warn">Стена не каркасная — усиление внутри неё условно.</p>`;
    if (H && C_ && e.fix === 'anchor' && isKnauf(H.w))
      warn += `<p class="bad">Анкеры в каркасную стену не работают — нужна стойка в стене или несущая стена.</p>`;
    if (C_)
      warn += `<div class="btnrow"><button class="btn pri" data-xa="consload">Нагрузка на консоль (стол)</button></div><p class="hint">Консоли одной столешницы (одна стена, одна отметка, в пределах длины столешницы) делят нагрузку поровну.</p>`;
    return xGroups(e, G) + warn;
  },
  action(e, a) {
    if (a === 'consload') {
      const H = hostPt(e);
      if (!H) return;
      let L = S.ents.find(x => x.type === 'load' && x.src === e.id);
      const kg = Math.round(topMass(e) + 50);
      pushUndo();
      if (!L) {
        L = {
          type: 'load',
          host: e.host,
          t: e.t,
          z: e.z,
          side: e.side,
          kg,
          k: 'dyn',
          dir: 'down',
          angle: 0,
          ecc: Math.round(e.out * 0.6),
          n: 4,
          s: 200,
          src: e.id,
          id: newId(),
          layer: ensureLayer('Усиления')
        };
        entsPush(L);
      } else Object.assign(L, { t: e.t, z: e.z, side: e.side, ecc: Math.round(e.out * 0.6) });
      selSet([L.id]);
      changed();
      const c = loadCheck(L);
      log(
        `Нагрузка на консоль: ${L.kg} кг (столешница + 50 кг облокачивания, динамика ×2) → ${c.verdict} (${Math.round(c.u * 100)} %)`,
        c.u > 1
      );
    }
  },
  onSet(e, p, v) {
    if (p === 'kind') {
      if (v === 'tube') {
        e.size = e.size || '60x40x2';
        e.orient = e.orient || 'v';
      } else {
        e.th = +Object.keys(PANEL_M[v].caps)[1] || 18;
      }
    }
    if (p === 'side') e.side = +v;
    if (p === 'orient' && v === 'c') {
      const H = hostPt(e);
      e.t = e.t ?? ((e.t0 + e.t1) / 2 || 0);
      e.z = e.z ?? 750;
      e.out = e.out || 600;
      e.fix = isKnauf(H.w) ? 'post' : 'anchor';
      e.z0 = 0;
      e.z1 = H.w.h;
      e.size = cavityOf(H.w) && cavityOf(H.w) < 60 ? '50x50x2' : '60x40x3';
    }
    if (p === 'orient' && v === 'h' && e.t0 == null) {
      e.t0 = (e.t || 0) - 300;
      e.t1 = (e.t || 0) + 300;
      e.z = e.z ?? 1200;
    }
    if (p === 'orient' && v === 'v' && e.z1 == null) {
      const H = hostPt(e);
      e.z0 = 0;
      e.z1 = H.w.h;
    }
  },
  spec(e, put) {
    const S_ = 'Усиления';
    if (e.kind === 'tube') {
      const L =
        e.orient === 'v'
          ? Math.abs(e.z1 - e.z0)
          : e.orient === 'c'
            ? e.out + (e.fix === 'post' ? Math.abs(e.z1 - e.z0) : (byId(e.host) || { th: 0 }).th / 2)
            : Math.abs(e.t1 - e.t0);
      const tp = tubeProps(e.size);
      if (isTece(e.size)) {
        const th = (byId(e.host) || { th: 0 }).th,
          hb = tubeSec(e.size).b / 2,
          J = teceJoints(e);
        const lens =
          e.orient === 'v'
            ? [Math.abs(e.z1 - e.z0)]
            : isCons(e)
              ? e.fix === 'post'
                ? [e.out + th / 2 - hb, Math.abs(e.z1 - e.z0)]
                : [e.out + th / 2]
              : [Math.abs(J.t1 - J.t0)];
        for (const row of profileSpecRows(lens, J.a.length)) profileRowPut(put, S_, row, e.id);
        put(S_, 'tece-f', { name: 'Опорная пластина TECEprofil с анкером к стене / полу', u: 'шт' }, r => {
          r.q += 2;
          r.ids.push(e.id);
        });
      } else {
        put(
          S_,
          'tb' + e.size,
          { name: `Труба профильная ${tubeName(e.size)} (≈${fmtNum(tp.kg, 2)} кг/м)`, u: 'м' },
          r => {
            r.q += L / 1000;
            r.ids.push(e.id);
          }
        );
        put(S_, 'ta', { name: 'Анкер для крепления труб/консолей', u: 'шт' }, r => {
          r.q += isCons(e) && e.fix === 'anchor' ? 4 : isCons(e) ? 2 : 4;
          r.ids.push(e.id);
        });
      }
      if (isCons(e) && e.fix === 'anchor')
        put(S_, 'tp', { name: 'Пластина опорная 120×300×6 (сварка с консолью)', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      if (isCons(e) && e.top && e.top.on)
        put(
          S_,
          'top' + e.top.mat + e.top.th,
          { name: `Столешница ${TOP_M[e.top.mat][0].toLowerCase()}, ${e.top.th} мм`, u: 'м²' },
          r => {
            r.q += (e.top.w * e.top.d) / 1e6;
            r.ids.push(e.id);
          }
        );
    } else {
      const A = (Math.abs(e.t1 - e.t0) * Math.abs(e.z1 - e.z0)) / 1e6;
      put(S_, 'p' + e.kind + e.th, { name: `${PANEL_M[e.kind].n} ${e.th} мм`, u: 'м²' }, r => {
        r.q += A;
        r.ids.push(e.id);
      });
      put(
        S_,
        'ps' + e.kind + e.th,
        { name: `${PANEL_M[e.kind].n} ${e.th} мм, листов 2500×1250 (запас 15 %)`, u: 'шт' },
        r => {
          r.A = (r.A || 0) + A;
          r.q = Math.ceil((r.A * 1.15) / 3.125);
          r.ids.push(e.id);
        }
      );
    }
  }
};
function consTop(e) {
  const t = e.top;
  if (!t || !t.on) return null;
  const H = hostPt(e);
  if (!H) return null;
  const f = (e.side * H.w.th) / 2,
    c = e.t + (t.dx || 0);
  return [
    H.p(c - t.w / 2, f),
    H.p(c + t.w / 2, f),
    H.p(c + t.w / 2, f + e.side * t.d),
    H.p(c - t.w / 2, f + e.side * t.d)
  ];
}

/* ---------- point loads with a simple verdict ---------- */
export const DYNK = {
  static: { n: 'Статическая', k: 1 },
  dyn: { n: 'Динамическая (раскачивание, вибрация, открывание)', k: 2 },
  impact: { n: 'Ударная / опора человека', k: 3 }
};
const LDIR = {
  down: ['Вертикально вниз', 0],
  out: ['Вырыв от стены', 90],
  d45: ['Под 45° вниз-наружу', 45],
  custom: ['Свой угол', null]
};
const ANCH = {
  gkl1: { n: 'Дюбель для полых стен в 1 слой ГКЛ', v: 150, t: 70 },
  gkl2: { n: 'Дюбель для полых стен в 2 слоя ГКЛ', v: 250, t: 120 },
  rc: { n: 'Анкер в бетон', v: 3000, t: 2500 },
  brick: { n: 'Дюбель в кирпич', v: 1500, t: 1000 },
  aer: { n: 'Дюбель для газобетона', v: 600, t: 400 },
  steel: { n: 'Саморез/болт в стальную трубу', v: 2000, t: 1500 }
};
const R_STEEL = 200,
  E_STEEL = 206000;
export function loadCheck(L) {
  const H = hostPt(L);
  const out = { u: 0, lines: [], verdict: '—', support: '—', ok: false };
  if (!H) {
    out.lines.push(['bad', 'Нагрузка не привязана к стене']);
    return out;
  }
  const g = 9.81,
    k = (DYNK[L.k] || DYNK.static).k;
  const F = L.kg * g * k;
  const a = (L.dir === 'custom' ? +L.angle || 0 : LDIR[L.dir][1]) * D2R;
  const Fv = F * Math.cos(a),
    Fh = F * Math.sin(a);
  const n = Math.max(1, L.n | 0),
    s = Math.max(30, +L.s || 100),
    ec = Math.max(0, +L.ecc || 0);
  const M = Fv * ec;
  const nt = Math.max(1, Math.ceil(n / 2));
  const V1 = Fv / n,
    T1 = M / s / nt + Fh / n;
  out.lines.push([
    '',
    `Расчётная сила: ${L.kg} кг × g × ${k} = ${fmtNum(F / 1000, 2)} кН (верт. ${fmtNum(Fv / 1000, 2)}, от стены ${fmtNum(Fh / 1000, 2)})`
  ]);
  if (ec) out.lines.push(['', `Момент от выноса ${ec} мм: ${fmtNum(M / 1e6, 3)} кН·м → вырыв верхнего ряда`]);
  out.lines.push(['', `На один крепёж: срез ${V1.toFixed(0)} Н, вырыв ${T1.toFixed(0)} Н (${n} шт, плечо ${s} мм)`]);
  const us = [];
  const W = H.w;
  // what is behind the point?
  const R = S.ents.filter(r => r.type === 'reinf' && r.host === L.host);
  let sup = null;
  const cons = R.filter(
    r =>
      isCons(r) &&
      r.side === L.side &&
      Math.abs(r.z - L.z) <= 200 &&
      Math.abs(r.t - L.t) <= Math.max(150, r.top && r.top.on ? r.top.w / 2 + Math.abs(r.top.dx || 0) : 0)
  );
  if (cons.length) {
    const c0 = cons.reduce((a, b) => (Math.abs(b.t - L.t) < Math.abs(a.t - L.t) ? b : a));
    const span = c0.top && c0.top.on ? c0.top.w / 2 : 150;
    const grp = R.filter(
      r =>
        isCons(r) &&
        r.side === c0.side &&
        Math.abs(r.z - c0.z) < 100 &&
        Math.abs(r.t - (c0.t + ((c0.top && c0.top.dx) || 0))) <= span + 1
    );
    sup = { r: c0, kind: 'cons', n: Math.max(1, grp.length) };
  }
  if (!sup)
    for (const r of R) {
      if (isCons(r)) continue;
      if (r.kind === 'tube') {
        const ts = tubeSec(r.size);
        if (
          r.orient === 'v' &&
          Math.abs(r.t - L.t) <= Math.max(80, ts.b / 2 + 40) &&
          L.z >= Math.min(r.z0, r.z1) - 50 &&
          L.z <= Math.max(r.z0, r.z1) + 50
        ) {
          sup = { r, kind: 'tube' };
          break;
        }
        if (
          r.orient === 'h' &&
          Math.abs(r.z - L.z) <= Math.max(80, ts.b / 2 + 40) &&
          L.t >= Math.min(r.t0, r.t1) &&
          L.t <= Math.max(r.t0, r.t1)
        ) {
          sup = { r, kind: 'tube' };
          break;
        }
      } else if (
        L.t >= Math.min(r.t0, r.t1) &&
        L.t <= Math.max(r.t0, r.t1) &&
        L.z >= Math.min(r.z0, r.z1) &&
        L.z <= Math.max(r.z0, r.z1) &&
        (!isKnauf(W) || r.side === L.side)
      )
        sup = sup || { r, kind: 'panel' };
    }
  const chk = (lab, v, cap) => {
    const u = v / cap;
    us.push(u);
    out.lines.push([
      u > 1 ? 'bad' : u > 0.8 ? 'warn' : 'ok',
      `${lab}: ${v.toFixed(0)} / ${cap.toFixed(0)} — ${Math.round(u * 100)}%`
    ]);
  };
  // a TECEprofil installation module behind the point carries the load on its own frame (floor + wall)
  if (!sup) {
    const tm = teceModuleAt(L);
    if (tm) sup = { kind: 'tece', tm };
  }
  if (sup && sup.kind === 'tece') {
    const g = sup.tm.g;
    out.lines = out.lines.filter(l => !/^Момент от выноса/.test(l[1]));
    out.support = `Модуль TECEprofil ${g.T.n} — рама на полу и стене, усиление стены не нужно`;
    chk('Нагрузка на раму модуля, Н (по паспорту, ориентир.)', F, Math.max(300, g.T.kg * 9.81));
    chk('Вырыв крепежа из траверсы модуля, Н', T1, ANCH.steel.t);
  } else if (sup && sup.kind === 'cons') {
    out.lines = out.lines.filter(l => !/^Момент от выноса|^На один крепёж/.test(l[1]));
    const r = sup.r,
      tp = tubeProps(r.size),
      nc = sup.n;
    out.support = `Консоль ${tubeName(r.size)}${nc > 1 ? ` ×${nc} (нагрузка делится)` : ''}, ${r.fix === 'post' ? 'стойка в стене' : 'анкеры'}`;
    const Fv1 = Fv / nc,
      Fh1 = Fh / nc;
    const a = clamp(ec || r.out / 2, 0, r.out);
    const Mr = Fv1 * a;
    out.lines.push([
      '',
      `На одну консоль: ${fmtNum(Fv1 / 1000, 2)} кН на плече ${Math.round(a)} мм → момент в заделке ${fmtNum(Mr / 1e6, 3)} кН·м`
    ]);
    chk('Изгиб консоли σ, МПа', Mr / tp.W, R_STEEL);
    const f = (Fv1 * a * a * (3 * r.out - a)) / (6 * E_STEEL * tp.I);
    chk('Прогиб конца консоли, мм (предел вылет/150)', f, r.out / 150);
    if (r.fix === 'post') {
      const Lp = Math.max(300, Math.abs(r.z1 - r.z0));
      const zz = clamp(r.z - Math.min(r.z0, r.z1), 1, Lp - 1);
      const Mp = (Mr * Math.max(zz, Lp - zz)) / Lp;
      chk('Изгиб стойки в стене σ, МПа', Mp / tp.W, R_STEEL);
      chk('Анкер стойки в пол/перекрытие (срез), Н', Mr / Lp + Fh1, 3000);
      out.lines.push(['', 'Узел консоль–стойка: сварка по контуру или болты через косынку']);
    } else {
      if (isKnauf(W)) {
        us.push(9);
        out.lines.push(['bad', 'Анкеры в каркасную стену не держат консоль — нужна стойка в стене']);
      } else {
        const c = coreOf(W).cls;
        const an = c === 'conc' ? ANCH.rc : c === 'brick' ? ANCH.brick : c === 'aer' ? ANCH.aer : ANCH.brick;
        const sp = 260;
        chk(`Вырыв верхнего анкера (${an.n.toLowerCase()}), Н`, Mr / sp / 2 + Fh1 / 4, an.t);
        chk('Срез на анкер, Н', Fv1 / 4, an.v);
        if (c === 'aer')
          out.lines.push(['warn', 'Газобетон: для консоли лучше химические анкеры или сквозное крепление']);
      }
    }
  } else if (!isKnauf(W)) {
    const c = coreOf(W).cls;
    const an = c === 'conc' ? ANCH.rc : c === 'brick' ? ANCH.brick : c === 'aer' ? ANCH.aer : ANCH.brick;
    out.support = `${coreOf(W).m} — ${an.n.toLowerCase()}`;
    chk('Срез на анкер, Н', V1, an.v);
    chk('Вырыв анкера, Н', T1, an.t);
    if (c === 'conc')
      out.lines.push(['warn', 'ЖБ: при сверлении возможно попадание в арматуру — используйте детектор']);
  } else if (sup && sup.kind === 'tube') {
    const r = sup.r,
      tp = tubeProps(r.size);
    out.support = `Труба ${tubeName(r.size)}`;
    chk('Срез на крепёж в трубу, Н', V1, ANCH.steel.v);
    chk('Вырыв крепежа из трубы, Н', T1, ANCH.steel.t);
    const Lt = r.orient === 'v' ? Math.abs(r.z1 - r.z0) : Math.abs(r.t1 - r.t0);
    const pos = r.orient === 'v' ? clamp(L.z - Math.min(r.z0, r.z1), 0, Lt) : clamp(L.t - Math.min(r.t0, r.t1), 0, Lt);
    const aa = Math.max(1, pos),
      bb = Math.max(1, Lt - pos);
    const Mp = (Fh * aa * bb) / Lt + (M * Math.max(aa, bb)) / Lt;
    const sig = Mp / tp.W;
    chk('Изгиб трубы от стены σ, МПа', sig, R_STEEL);
    if (r.orient === 'h') {
      const sv = (Fv * aa * bb) / Lt / tp.Wb;
      chk('Изгиб трубы вниз σ, МПа', sv, R_STEEL);
    }
    const f = (Fh * aa * aa * bb * bb) / (3 * E_STEEL * tp.I * Lt);
    const lim = Lt / 200;
    chk('Прогиб, мм (предел L/200)', f, lim);
    const Rend = ((Fh + Math.abs(M) / Lt + (r.orient === 'h' ? Fv : 0)) * Math.max(aa, bb)) / Lt;
    chk('Опора конца трубы, Н', Rend, r.fix === 'slab' ? 3000 : 600);
  } else if (sup && sup.kind === 'panel') {
    const r = sup.r,
      m = PANEL_M[r.kind];
    const cap = m.caps[r.th] || Object.values(m.caps)[0];
    out.support = `${m.n} ${r.th} мм`;
    chk('Срез на шуруп в закладную, Н', V1, cap[1]);
    chk('Вырыв шурупа из закладной, Н', T1, cap[0]);
    const As = Math.abs(r.t1 - r.t0),
      Bs = Math.abs(r.z1 - r.z0);
    const studs = Math.max(2, Math.floor(As / (cavityOf(W) ? 600 : 600)) + 1);
    const scr = studs * Math.max(2, Math.floor(Bs / 250));
    chk('Крепление закладной к каркасу (срез), Н', Fv, scr * 350);
    chk('Крепление закладной к каркасу (вырыв), Н', Fh + M / Math.max(100, Bs * 0.7), scr * 200);
  } else {
    const ly = Math.max(1, sheetLayers(W, L.side));
    const an = ly >= 2 ? ANCH.gkl2 : ANCH.gkl1;
    out.support = `Только ГКЛ (${ly} сл.) — ${an.n.toLowerCase()}`;
    chk('Срез на дюбель, Н', V1, an.v);
    chk('Вырыв дюбеля, Н', T1, an.t);
    if (F > 300) out.lines.push(['warn', 'Больше ~30 кг на обшивку — заложите закладную или трубу']);
  }
  out.u = us.length ? Math.max(...us) : 0;
  out.ok = out.u <= 1;
  out.verdict = out.u <= 0.8 ? 'Достаточно' : out.u <= 1 ? 'На пределе' : 'Недостаточно';
  out.lines.push([
    'hint',
    'Оценка упрощённая: допускаемые значения крепежа и материалов ориентировочные (Кнауф и производители крепежа дают свои таблицы — сверяйте). Не заменяет расчёт.'
  ]);
  return out;
}
XT.load = {
  layer: 'Усиления',
  hosted: true,
  net: 'str',
  /** The point of the load on its host wall, null when the host is gone (hook pt of the contract). */
  pt(e) {
    const H = hostPt(e);
    if (!H) return null;
    return H.p(e.t, e.side * (H.w.th / 2 + Math.max(0, +e.ecc || 0)));
  },
  prims(e) {
    const p = XT.load.pt(e);
    return p ? [{ t: 'c', c: p, r: 60 }] : [];
  },
  dist(e, p) {
    const q = XT.load.pt(e);
    return q ? Math.max(0, dist(q, p) - 120) : null;
  },
  keys: e => {
    const p = XT.load.pt(e);
    return p ? [{ p, k: 'ins' }] : [];
  },
  sample: e => {
    const p = XT.load.pt(e);
    return p ? [p] : [];
  },
  map(n, e, f) {
    const H = hostPt(e);
    if (!H) return;
    n.t = dot(sub(f(H.p(e.t)), H.w.a), H.wi.u);
  },
  grips(e, set) {
    const H = hostPt(e);
    if (!H) return [];
    return [
      {
        p: XT.load.pt(e),
        apply: set((n, p) => {
          n.t = dot(sub(p, H.w.a), H.wi.u);
          n.side = dot(sub(p, H.w.a), H.wi.n) >= 0 ? 1 : -1;
        })
      }
    ];
  },
  draw(e, color, o, ghost, col) {
    const H = hostPt(e);
    if (!H) return;
    const c = loadCheck(e);
    const cc = ghost ? C.ghost : o.sel ? C.sel : c.u > 1 ? '#ef5f5f' : c.u > 0.8 ? '#f0b45e' : '#7fd6a5';
    const p = XT.load.pt(e),
      nn = mul(H.wi.n, e.side);
    const L = Math.max(260, 22 / view.k);
    const tip_ = add(p, mul(nn, L * 0.15)),
      tail = add(p, mul(nn, L));
    ctx.strokeStyle = cc;
    ctx.fillStyle = cc;
    ctx.lineWidth = o.hover ? 2.6 : 1.8;
    seg(tail, tip_);
    const s = w2s(tip_),
      t = w2s(tail);
    const an = Math.atan2(s.y - t.y, s.x - t.x);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - 9 * Math.cos(an - 0.4), s.y - 9 * Math.sin(an - 0.4));
    ctx.lineTo(s.x - 9 * Math.cos(an + 0.4), s.y - 9 * Math.sin(an + 0.4));
    ctx.closePath();
    ctx.fill();
    const ps = w2s(p);
    ctx.beginPath();
    ctx.arc(ps.x, ps.y, 3.5, 0, TAU);
    ctx.fill();
    ctx.font = `600 11px ${TFONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${e.kg} кг${e.k !== 'static' ? ' ×' + DYNK[e.k].k : ''}`, t.x + 6, t.y);
  },
  k3: e => {
    const w = byId(e.host);
    return w ? [w.a, w.b, w.th, w.z, loadCheck(e).u > 1] : 0;
  },
  build3(e) {
    const H = hostPt(e);
    if (!H) return null;
    const F = wallFrame(H.w);
    const c = loadCheck(e);
    const col = c.u > 1 ? '#ef5f5f' : c.u > 0.8 ? '#f0b45e' : '#7fd6a5';
    const mb = MB(F.xf);
    const y = (e.side * H.w.th) / 2,
      z = e.z;
    const a = (e.dir === 'custom' ? +e.angle || 0 : LDIR[e.dir][1]) * D2R;
    const dx = 0,
      dy = e.side * Math.sin(a),
      dz = -Math.cos(a);
    const L = 420;
    const A = [e.t, y + e.side * (e.ecc || 0), z],
      B = [e.t + dx * L, A[1] + dy * L, z + dz * L];
    mb.tag('Нагрузка');
    mb.tube(A, B, 10, col, 10);
    mb.box(B[0] - 22, B[1] - 22, B[2] - 22, B[0] + 22, B[1] + 22, B[2] + 22, col);
    if (e.ecc) mb.tube([e.t, y, z], A, 6, '#8b939d', 8);
    return meshGroup(mb.meshes(), {});
  },
  group: e => `Нагрузка ${e.kg} кг`,
  panel(e) {
    const c = loadCheck(e);
    return (
      xGroups(e, [
        [
          'Нагрузка',
          `${e.kg} кг · ${c.verdict}`,
          [
            ['Масса, кг', 'kg', 'n'],
            ['Характер', 'k', 's', Object.entries(DYNK).map(([k, v]) => [k, v.n + ' ×' + v.k])],
            ['Направление', 'dir', 's', Object.entries(LDIR).map(([k, v]) => [k, v[0]])],
            ...(e.dir === 'custom' ? [['Угол от вертикали, °', 'angle', 'n']] : []),
            ['Вынос от стены (эксцентриситет), мм', 'ecc', 'n'],
            ['Крепёжных точек', 'n', 'n', 1],
            ['Расстояние между рядами, мм', 's', 'n'],
            ['Положение по стене', 't', 'n'],
            ['Высота точки', 'z', 'n'],
            [
              'Сторона',
              'side',
              's',
              [
                [1, 'А'],
                [-1, 'Б']
              ]
            ]
          ]
        ]
      ]) +
      `<div class="verd ${c.u > 1 ? 'bad' : c.u > 0.8 ? 'warn' : 'ok'}"><b>${esc(c.verdict)}</b><span>${Math.round(c.u * 100)} % · опора: ${esc(c.support)}</span></div><ul class="calc">${c.lines.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join('')}</ul>`
    );
  },
  onSet(e, p, v) {
    if (p === 'side') e.side = +v;
  },
  spec() {}
};
