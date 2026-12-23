/**
 * blocks/plumbing/pipe-frame.js
 *
 * The pipes and the frames of the framed walls: the bodies the pipes and the risers show to the frame (XT.pipe.frameBodies, FIXK[kind].frameBodies —
 * building/walls/frame-bodies.js fits the studs to them) and the one rule «труба и стена»: the chases (pipe-inwall.js pwIssues) and the clashes with a
 * frame the program does not solve itself, with the buttons of the remark. The rule of the owner — «База знаний Контур/00 Правила владельца/Трубы и
 * каркас ГКЛ — правило владельца.md».
 */
import { S } from '../../core/document.js';
import { P, dist, segPt } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { byId, frameActs, frameClash, frameClashText, layoutShiftAct, planWay, wallInfo } from '../building/index.js';
import { log } from '../uikit/index.js';
import { PW_FADE, pwIssues, pwRuns } from './pipe-inwall.js';
import { insTh } from './pipe-network.js';
import { PSYS, pipeZ, pkind, portAt } from './pipes.js';

/** The largest pipe of water and heating that may go through the studs along the wall, mm (the table of the owner: Ø16–20 in a corrugated sleeve). */
const THRU_D = 20;
/** The corrugated sleeve round a pipe without insulation, mm on a side (as in the walls: pipe-inwall.js pwRuns). */
const SLEEVE = 4;

/**
 * The bodies of a pipe for the frame of the walls (XT.pipe.frameBodies): a capsule per run, with the insulation. The end that rises inside a wall to a
 * port stands where the 3D draws it (pipe-inwall.js pwPath), in its sleeve.
 * @param {object} e pipe
 * @returns {{a:number[],b:number[],r:number,rh:number,d:number,i:number,sewer:boolean,thru:boolean,own:number[],label:string}[]} i — the run of `e.pts`,
 *   rh — the radius with the sleeve, own — the walls the pipe is laid in on purpose
 */
export function pipeFrameBodies(e) {
  if (!e.pts || e.pts.length < 2 || !(+e.d > 0)) return [];
  const zs = pipeZ(e);
  const k = pkind(e),
    sewer = k === 'sewer',
    ins = insTh(e),
    r = e.d / 2 + ins,
    rh = e.d / 2 + (ins > 0 ? ins : SLEEVE);
  const runs = pwRuns(e).filter(q => q.inWall && q.host);
  const pts = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const inW = new Set();
  for (const q of runs) {
    const first = q.i === 0,
      st = first ? 1 : -1;
    for (let j = q.i; j >= 0 && j < pts.length; j += st) {
      const h = dist(e.pts[j], q.E);
      if (h >= PW_FADE && j !== q.i) break;
      const f = h < 1.5 ? 1 : Math.max(0, 1 - h / PW_FADE);
      pts[j][0] += q.host.n.x * (q.ax + q.host.off) * f;
      pts[j][1] += q.host.n.y * (q.ax + q.host.off) * f;
      if (h < 1.5) inW.add(j);
    }
  }
  const own = [...new Set(runs.map(q => q.host.w.id))];
  const o = {
    rh,
    d: e.d,
    sewer,
    thru: !sewer && e.d <= THRU_D,
    own,
    label: `Труба ${(PSYS[e.sys] || {}).n || ''} Ø${e.d}`.replace('  ', ' ')
  };
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) < 1) continue;
    out.push({ a: pts[i], b: pts[i + 1], r: inW.has(i) && inW.has(i + 1) ? rh : r, i, ...o });
  }
  return out;
}

/** The points of the pipe at one place of the plan with the point i (a vertical piece): [first, last]. */
function cluster(e, i) {
  let a = i,
    b = i;
  while (a > 0 && dist(e.pts[a - 1], e.pts[i]) < 2) a--;
  while (b + 1 < e.pts.length && dist(e.pts[b + 1], e.pts[i]) < 2) b++;
  return [a, b];
}
/** Does something hold the end i of the pipe e: a port, another pipe. */
function held(e, i) {
  const p = e.pts[i];
  if (portAt(p, 30, (PSYS[e.sys] || {}).g)) return true;
  return S.ents.some(
    o =>
      o !== e &&
      o.type === 'pipe' &&
      o.pts &&
      o.pts.some((q, j) => j && dist(segPt(o.pts[j - 1], q, p), p) < Math.max(30, o.d / 2 + 5))
  );
}
/**
 * The points of the pipe e with its run i moved by the vector v along a wall: the turns stay right — the neighbouring runs across the way go too, a run
 * along it gets longer or shorter. Nothing moves that a port or another pipe holds.
 * @param {object} e pipe
 * @param {number} i run (between the points i and i + 1)
 * @param {{x:number,y:number}} v the way, mm
 * @returns {{x:number,y:number,z?:number}[]|null} null — an end that has to move is held, or another pipe comes into the moved runs
 */
function pipeShifted(e, i, v) {
  const l = Math.hypot(v.x, v.y);
  if (l < 0.05) return null;
  let [a] = cluster(e, i),
    [, b] = cluster(e, i + 1);
  const along = (p, q) => {
    const x = q.x - p.x,
      y = q.y - p.y,
      m = Math.hypot(x, y);
    return m > 2 && Math.abs(x * v.y - y * v.x) / (m * l) < 0.09;
  };
  while (a > 0 && !along(e.pts[a - 1], e.pts[a])) [a] = cluster(e, a - 1);
  while (b + 1 < e.pts.length && !along(e.pts[b], e.pts[b + 1])) [, b] = cluster(e, b + 1);
  if ((a === 0 && held(e, 0)) || (b === e.pts.length - 1 && held(e, b))) return null;
  // the branches of other pipes at the moved runs
  for (const o of S.ents) {
    if (o === e || o.type !== 'pipe' || !o.pts || !o.pts.length) continue;
    for (const p of [o.pts[0], o.pts[o.pts.length - 1]])
      for (let j = a; j < b; j++) if (dist(segPt(e.pts[j], e.pts[j + 1], p), p) < e.d / 2 + 5) return null;
  }
  return e.pts.map((p, j) => {
    if (j < a || j > b) return p;
    const q = P(p.x + v.x, p.y + v.y);
    if (p.z != null) q.z = p.z;
    return q;
  });
}
/** The buttons «Сдвинуть трубу на N мм …» of a clash with a stud that stays, the shorter way first; [] — the pipe is held. */
function pipeActs(e, h) {
  if (e.type !== 'pipe' || h.k !== 'stud' || h.b.src.i == null) return [];
  const u = wallInfo(h.w).u;
  return [
    [-1, h.minus],
    [1, h.plus]
  ]
    .filter(q => q[1])
    .sort((a, b) => a[1] - b[1])
    .filter(([sg, mm]) => pipeShifted(e, h.b.src.i, P(u.x * sg * mm, u.y * sg * mm)))
    .map(([sg, mm]) => ({
      l: `Сдвинуть трубу на ${mm} мм ${planWay(h.w, sg)}`,
      t: 'Участок трубы смещается вдоль стены, повороты остаются прямыми.',
      run: () => {
        const n = byId(e.id),
          pts = n && pipeShifted(n, h.b.src.i, P(u.x * sg * mm, u.y * sg * mm));
        if (!pts) return;
        pushUndo();
        n.pts = pts;
        changed();
        log(`${h.b.src.label}: сдвинута на ${mm} мм ${planWay(h.w, sg)}`);
      }
    }));
}
/**
 * The one rule «труба и стена» for an element of a route: the chases of a pipe laid in a solid wall and the clashes with the frame of a framed one.
 * @param {object} e pipe, assembly or riser
 * @returns {{lvl:string,msg:string,p:object,acts?:object[]}[]}
 */
export function pipeWallIssues(e) {
  const out = e.type === 'pipe' ? pwIssues(e) : [];
  for (const h of frameClash().get(e.id) || []) {
    const mine = pipeActs(e, h);
    // a way for the pipe there is, but its end is held: the thing that holds it goes with it
    const tail =
      e.type === 'pipe' && h.k === 'stud' && (h.minus || h.plus) && !mine.length
        ? ' Трубу держит прибор или врезка: переносите их вместе.'
        : '';
    // a stud under a joint of the sheets: the pipe goes, or the whole layout of the wall does
    const lay = layoutShiftAct(h);
    out.push({
      lvl: 'bad',
      msg: frameClashText(h) + tail + (lay.why ? ` Раскладку стоек и листов не сдвинуть: ${lay.why}.` : ''),
      p: h.p,
      acts: [...mine, ...(lay.act ? [lay.act] : []), ...frameActs(h)]
    });
  }
  return out;
}
/**
 * The clashes of the pipe e with the frames of the linings that stand off their base: [{ mm (how deep into the frame), p, w, msg }].
 * @param {object} e pipe
 */
const pipeLiningHits = e =>
  (frameClash().get(e.id) || [])
    .filter(h => h.k === 'lining')
    .map(h => ({ mm: h.mm, p: h.p, w: h.w, msg: frameClashText(h) }));
