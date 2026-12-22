/**
 * blocks/view3d/open-anim-3d
 *
 * The opening animation in the main 3D view (three.js) of the furniture and of the doors: the meshes of the moving groups (userData.grp) get
 * a matrix per frame (open-anim.js), the links of the furniture hinges are rebuilt when their angle moves by a step. Show only: the state
 * lives here (by the id of the element), not in the document; a rebuilt model (build3) gets its pose back from it. The button «Открыть /
 * Закрыть» in the properties of the product, a tap on a front (a leaf) of the selected product, and the «Рентген» switch (setXray3) are the
 * ways in.
 *
 * A product built with `mb.grpRuns` (a door) keeps one mesh for its moving and static triangles of one colour, so that while it stands as built
 * it is the usual object for the draw calls, the merge (batch.js) and the level of detail. When it leaves that pose its meshes are taken
 * apart by `userData.runs` into meshes of single groups (nothing is computed anew but the edge lines), the whole ones are hidden; back in the pose the pieces are freed.
 */
import { S, uiHooks } from '../../core/document.js';
import { batchTouch } from './batch.js';
import { applySel3D, setXray3 } from './build.js';
import { oaIsId, oaMatrix, oaReduced, oaState, oaSubs } from './open-anim.js';
import { V3, edgeMat, featureEdges, lodOk, meshGroup, req3 } from './scene.js';

/** Clock of the animation, ms (the tests replace it to freeze the frames). */
export const OA3 = { now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) };
/** id of the element → { st, mv: Map(gid → move), subs, init, group: the model built last } */
const ENTS = new Map();
/** A built model → what is posed in it: { id, last: Map(group → progress shown), dyn: Map(gid → links of the pose), runs: has whole meshes, pieces } */
const RECS = new WeakMap();

/** The model of the element id in the main 3D: the one of the scene (a dialog or a picture builds others of the same element), else the last built. */
function mainGroup(id, E) {
  const o = V3.objs && V3.objs.get(id);
  return o && RECS.has(o.obj) ? o.obj : E.group;
}
/** The matrix (three.js, row-major set) of a 3×4 affine one; the identity — the object as built. */
function setMat(o, M) {
  if (oaIsId(M)) {
    o.matrixAutoUpdate = true;
    o.matrix.identity();
  } else {
    o.matrixAutoUpdate = false;
    o.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
  }
  o.matrixWorldNeedsUpdate = true;
}
/** The moving group under a hit of a ray (hit3): of the mesh, or of the triangle of a whole mesh (userData.runs). */
export function oaHitGrp(h) {
  const u = h.object.userData;
  if (!u.runs || h.faceIndex == null) return u.grp;
  const q = u.runs.find(q => h.faceIndex >= q[1] && h.faceIndex < q[1] + q[2]);
  return (q && q[0]) || undefined;
}
/** The pieces of a whole mesh by its runs: a mesh for every moving group and one for the static triangles ('' ), with their edge lines. */
function piecesOf(m, edge) {
  const A = m.geometry.attributes,
    by = new Map(),
    out = [];
  for (const q of m.userData.runs) by.set(q[0], [...(by.get(q[0]) || []), q]);
  for (const [grp, runs] of by) {
    const n = runs.reduce((s, q) => s + q[2], 0);
    const geo = new THREE.BufferGeometry();
    for (const k of Object.keys(A)) {
      const w = A[k].itemSize * 3,
        a = new Float32Array(n * w);
      let o = 0;
      for (const [, t, c] of runs) {
        a.set(A[k].array.subarray(t * w, (t + c) * w), o);
        o += c * w;
      }
      geo.setAttribute(k, new THREE.BufferAttribute(a, A[k].itemSize));
    }
    const { runs: _r, animHide: _h, ...ud } = m.userData;
    const p = new THREE.Mesh(geo, m.material);
    p.userData = { ...ud, grp };
    p.castShadow = m.castShadow;
    p.receiveShadow = m.receiveShadow;
    out.push(p);
    if (!edge) continue;
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(featureEdges(geo.attributes.position.array, 28), 3));
    const l = new THREE.LineSegments(eg, edgeMat());
    const { animHide: _e, ...ue } = edge.userData;
    l.userData = { ...ue, grp };
    out.push(l);
  }
  return out;
}
/** Takes the whole meshes of a model apart (on) or puts them back; the visibility and the materials follow the usual rules of the scene. */
function takeApart(group, R, on) {
  if (!R.runs || on === !!R.pieces) return false;
  if (on) {
    R.pieces = [];
    group.children.slice().forEach((m, i, all) => {
      if (!m.userData.runs) return;
      const e = all[i + 1] && all[i + 1].userData.edge ? all[i + 1] : null;
      R.pieces.push(...piecesOf(m, e));
      for (const o of [m, e]) if (o) ((o.userData.animHide = true), (o.visible = false));
    });
    for (const p of R.pieces) {
      group.add(p);
      p.visible = lodOk(p) && (!p.userData.edge || V3.edges);
    }
  } else {
    for (const p of R.pieces) {
      group.remove(p);
      p.geometry.dispose();
    }
    R.pieces = null;
    for (const o of group.children)
      if (o.userData.animHide) {
        o.userData.animHide = false;
        o.visible = lodOk(o) && (!o.userData.edge || V3.edges);
      }
    batchTouch(group);
  }
  R.last.clear();
  return true;
}
/** Moves the groups of a built model of element `id` to the poses of `now` (force — also the unchanged ones). */
function poseGroup(id, E, group, now, force) {
  const R = RECS.get(group);
  if (!R) return;
  const todo = [...E.mv].map(([g, m]) => [g, m, g]);
  for (const q of E.subs || []) todo.push([q.grp, q.mv, q.owner]);
  if (
    R.runs &&
    takeApart(
      group,
      R,
      todo.some(([, mv, own]) => E.st.eased(own, now) !== (mv.ref || 0))
    )
  ) {
    // the usual materials, edges and hardware of the scene for the changed meshes (a model just built gets them from its build pass)
    if (group.parent) applySel3D();
  }
  for (const [gid, mv, own] of todo) {
    const u = E.st.eased(own, now);
    if (force || R.last.get(gid) !== u) {
      R.last.set(gid, u);
      const M = oaMatrix(mv, u);
      group.traverse(o => {
        if (o.userData.grp === gid && (o.isMesh || o.isLine) && o.matrix) setMat(o, M);
      });
    }
    if (mv.links && own === gid) {
      const k = mv.links.step(u);
      if (force || R.last.get(gid + 'L') !== k) {
        R.last.set(gid + 'L', k);
        const old = R.dyn.get(gid);
        if (old) {
          group.remove(old);
          old.traverse(o => o.geometry && o.geometry.dispose());
        }
        R.dyn.delete(gid);
        // closed: the links of the static build; otherwise the links of the pose in a group of their own
        group.traverse(o => {
          if (o.userData.grp === mv.links.grp && !o.userData.dyn) {
            // the links of the closed state are hidden while the group of the pose is shown; the level of detail must not show them again
            o.userData.animHide = k !== 0;
            o.visible = k === 0 && lodOk(o);
          }
        });
        if (k !== 0) {
          const g = meshGroup(mv.links.build(u), {});
          g.traverse(o => (o.userData.dyn = true));
          group.add(g);
          R.dyn.set(gid, g);
        }
      }
    }
  }
}
/** Moves the groups of element `id` in the main 3D to the poses of `now` (force — also the unchanged ones). */
function pose(id, now, force) {
  const E = ENTS.get(id),
    g = E && mainGroup(id, E);
  if (g) poseGroup(id, E, g, now, force);
}
/**
 * Registers the model of element e just built (build3) and gives it the state of its animation: a product shown open by the document
 * (cfg.showOpen of furniture, the angle cfg.open of a door) starts open. Returns the group.
 * @param {object} e element
 * @param {object} group the THREE.Group of build3
 * @param {object[]} moves the moves of the builder (open-anim.js)
 * @param {boolean|number} initOpen the document shows the fronts open (a number — how far: a changed one is followed too)
 * @param {{shell?:boolean}} [opts] shell: false — without hardware models the product keeps out of the «Рентген» view
 */
export function oa3Attach(e, group, moves, initOpen, opts) {
  // only a three.js group animates; plain objects (the generator called outside the 3D view, tests) are returned as they are
  if (!group || typeof group.traverse !== 'function') return group;
  const init = +initOpen || 0,
    snap = m => E.st.snap(m.gid, init && !m.inner ? 1 : 0);
  let E = ENTS.get(e.id);
  if (!E) {
    E = { st: oaState(), mv: new Map(), init };
    ENTS.set(e.id, E);
    if (init) moves.forEach(snap);
  } else if (E.init !== init) {
    // the document's «doors open» (cfg.showOpen, cfg.open) was switched: the fronts follow it
    E.init = init;
    moves.forEach(snap);
  } else if (init) for (const m of moves) if (!E.mv.has(m.gid)) snap(m); // a front that was not there (a door made double)
  E.mv = new Map(moves.map(m => [m.gid, m]));
  for (const m of moves) E.st.setMs(m.gid, m.ms);
  E.subs = oaSubs(moves);
  E.group = group;
  RECS.set(group, { last: new Map(), dyn: new Map(), runs: group.children.some(o => o.userData.runs), pieces: null });
  group.userData.oa = e.id;
  if (!opts || opts.shell !== false) group.userData.hasHw = true; // a product with fronts takes part in the «Рентген» view even when it shows no hardware model yet
  poseGroup(e.id, E, group, OA3.now(), true);
  return group;
}
let running = false;
/** Starts the frame loop (requestAnimationFrame) while some front moves. */
const kick = () => {
  if (running || typeof requestAnimationFrame !== 'function') return;
  running = true;
  const loop = () => {
    const now = OA3.now();
    let busy = false;
    for (const [id, E] of ENTS) {
      pose(id, now);
      if (E.st.busy(now)) busy = true;
    }
    req3();
    V3.oaBusy = busy; // batch.js does not build its merged copies while something moves
    if (busy) requestAnimationFrame(loop);
    else running = false;
  };
  requestAnimationFrame(loop);
};
/** The ids (groups) of the fronts of element id that open. */
export function oa3Groups(id) {
  const E = ENTS.get(id);
  return E ? [...E.mv.keys()] : [];
}
/** Whether some front of element id is open (or opening). */
export function oa3IsOpen(id) {
  const E = ENTS.get(id);
  return !!E && E.st.anyOpen([...E.mv.keys()]);
}
/** Sends the groups gids of element id to `to` (0 / 1): animated, at once with prefers-reduced-motion. */
function setTo(id, gids, to) {
  const E = ENTS.get(id);
  if (!E || !gids.length) return false;
  const now = OA3.now();
  if (oaReduced()) {
    for (const g of gids) E.st.snap(g, to);
    pose(id, now, true);
    req3();
  } else {
    E.st.setAll(gids, to, now);
    kick();
  }
  return true;
}
/** «Открыть / Закрыть»: all the fronts of element id open, or (all open) close. Returns false when the model has no moving fronts. */
export function oa3Toggle(id) {
  const g = oa3Groups(id);
  const E = ENTS.get(id);
  return setTo(id, g, E && E.st.allOpen(g) ? 0 : 1);
}
/** Opens / closes one front (group gid) of element id. */
export function oa3One(id, gid) {
  const E = ENTS.get(id);
  if (!E || !E.mv.has(gid)) return false;
  return setTo(id, [gid], E.st.target(gid) >= 0.5 ? 0 : 1);
}
/** Forgets the state of the animation of elements that are gone. */
function oa3Sweep() {
  const ids = new Set(S.ents.map(e => e.id));
  for (const id of [...ENTS.keys()]) if (!ids.has(id)) ENTS.delete(id);
}
/** Poses the model of id at the time `now` at once (tests). */
export function oa3Pose(id, now) {
  pose(id, now, true);
  req3();
}
// a tap on a front of the selected product (view3d: pick3) opens or closes it alone
uiHooks.frontTap = (e, grp) => {
  const E = ENTS.get(e.id);
  if (!E || E.mv.has(grp)) return oa3One(e.id, grp);
  // a part with a motion of its own (a middle rail, a link of a hinge, the arm of a closer) belongs to its front
  const sub = E.subs.find(q => q.grp === grp);
  return oa3One(e.id, sub ? sub.owner : grp.replace(/[LM]$/, ''));
};
/** «Рентген» of the main 3D (the same switch as in «Показ ▾»). */
export function oa3Xray(on) {
  setXray3(on === undefined ? !V3.xray : on);
}

/**
 * Buttons of the properties of a product: «Открыть / Закрыть» (all fronts) and «Рентген» (data-xa = oatoggle / oaxray, see oa3Action).
 * @param {string} [what] 'door' — the words of a door, else of furniture
 */
export const oa3Btns = what =>
  what === 'door'
    ? '<button class="btn" data-xa="oatoggle" title="Плавно открыть или закрыть дверь в 3D (только показ, в документ не пишется). Щелчок по полотну выделенной двери открывает его одного">Открыть / Закрыть</button><button class="btn" data-xa="oaxray" title="Рентген: полотно и коробка полупрозрачные, фурнитура видна поверх (то же — в «Показ» 3D)">Рентген</button>'
    : '<button class="btn" data-xa="oatoggle" title="Открыть или закрыть все фасады в 3D (только показ, в документ не пишется). Щелчок по фасаду выделенной мебели открывает его одного">Открыть / Закрыть</button><button class="btn" data-xa="oaxray" title="Рентген: корпус и фасады полупрозрачные, фурнитура видна поверх (то же — в «Показ» 3D)">Рентген</button>';
/** Action of the buttons oa3Btns() for element e; true when it was one of them. */
export function oa3Action(e, a) {
  if (a === 'oatoggle') oa3Toggle(e.id);
  else if (a === 'oaxray') oa3Xray();
  else return false;
  return true;
}
