/**
 * blocks/furniture/open-anim-3d
 *
 * The opening animation of furniture in the main 3D view (three.js): the meshes of the moving groups (userData.grp) get a matrix per
 * frame (open-anim.js), the links of the hinges are rebuilt when their angle moves by a step. Show only: the state lives here (by the id of
 * the element), not in the document; a rebuilt model (build3) gets its pose back from it. The button «Открыть / Закрыть» in the properties
 * of the product, a tap on a front of the selected product, and the «Рентген» switch (view3d: setXray3) are the ways in.
 */
import { S, uiHooks } from '../../core/document.js';
import { V3, lodOk, meshGroup, req3, setXray3 } from '../view3d/index.js';
import { oaIsId, oaMatrix, oaReduced, oaState, oaSubs } from './open-anim.js';

/** Clock of the animation, ms (the tests replace it to freeze the frames). */
export const OA3 = { now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) };
/** id of the element → { st, mv: Map(gid → move), group, last: Map, raf } */
const ENTS = new Map();

/** The matrix (three.js, row-major set) of a 3×4 affine one. */
function setMat(o, M) {
  o.matrixAutoUpdate = false;
  o.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
  o.matrixWorldNeedsUpdate = true;
}
/** Moves the groups of element `id` to the poses of `now` (force — also the unchanged ones). */
function pose(id, now, force) {
  const E = ENTS.get(id);
  if (!E || !E.group) return;
  const todo = [...E.mv].map(([g, m]) => [g, m, g]);
  for (const q of E.subs || []) todo.push([q.grp, q.mv, q.owner]);
  for (const [gid, mv, own] of todo) {
    const u = E.st.eased(own, now);
    if (force || E.last.get(gid) !== u) {
      E.last.set(gid, u);
      const M = oaMatrix(mv, u);
      const idn = oaIsId(M);
      E.group.traverse(o => {
        if (o.userData.grp === gid && (o.isMesh || o.isLine) && o.matrix) {
          if (idn) {
            o.matrixAutoUpdate = true;
            o.matrix.identity();
            o.matrixWorldNeedsUpdate = true;
          } else setMat(o, M);
        }
      });
    }
    if (mv.links && own === gid) {
      const k = mv.links.step(u);
      if (force || E.last.get(gid + 'L') !== k) {
        E.last.set(gid + 'L', k);
        const old = E.dyn.get(gid);
        if (old) {
          E.group.remove(old);
          old.traverse(o => o.geometry && o.geometry.dispose());
        }
        E.dyn.delete(gid);
        // closed: the links of the static build; otherwise the links of the pose in a group of their own
        E.group.traverse(o => {
          if (o.userData.grp === mv.links.grp && !o.userData.dyn) {
            // the links of the closed state are hidden while the group of the pose is shown; the level of detail must not show them again
            o.userData.animHide = k !== 0;
            o.visible = k === 0 && lodOk(o);
          }
        });
        if (k !== 0) {
          const g = meshGroup(mv.links.build(u), {});
          g.traverse(o => (o.userData.dyn = true));
          E.group.add(g);
          E.dyn.set(gid, g);
        }
      }
    }
  }
}
/**
 * Registers the model of element e just built (build3) and gives it the state of its animation: a product shown open by the document
 * (cfg.showOpen) starts open. Returns the group.
 * @param {object} e element
 * @param {object} group the THREE.Group of build3
 * @param {object[]} moves the moves of the builder (open-anim.js)
 * @param {boolean} initOpen the document shows the fronts open
 */
export function oa3Attach(e, group, moves, initOpen) {
  // only a three.js group animates; plain objects (the generator called outside the 3D view, tests) are returned as they are
  if (!group || typeof group.traverse !== 'function') return group;
  let E = ENTS.get(e.id);
  if (!E) {
    E = { st: oaState(), mv: new Map(), group: null, last: new Map(), raf: 0, dyn: new Map() };
    ENTS.set(e.id, E);
    E.init = !!initOpen;
    if (initOpen) for (const m of moves) if (!m.inner) E.st.snap(m.gid, 1);
  } else if (E.init !== !!initOpen) {
    // the document's «doors open» (cfg.showOpen) was switched: the fronts follow it
    E.init = !!initOpen;
    for (const m of moves) E.st.snap(m.gid, initOpen && !m.inner ? 1 : 0);
  }
  E.mv = new Map(moves.map(m => [m.gid, m]));
  E.subs = oaSubs(moves);
  E.group = group;
  E.last = new Map();
  E.dyn = new Map();
  group.userData.oa = e.id;
  group.userData.hasHw = true; // a product with fronts takes part in the «Рентген» view even when it shows no hardware model yet
  pose(e.id, OA3.now(), true);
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
      if (!E.group) continue;
      pose(id, now);
      if (E.st.busy(now)) busy = true;
    }
    req3();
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
  const gid = grp && /[LM]$/.test(grp) && !(ENTS.get(e.id) && ENTS.get(e.id).mv.has(grp)) ? grp.slice(0, -1) : grp;
  return oa3One(e.id, gid);
};
/** «Рентген» of the furniture of the main 3D (the same switch as in «Показ ▾»). */
export function oa3Xray(on) {
  setXray3(on === undefined ? !V3.xray : on);
}

/** Buttons of the properties of a product: «Открыть / Закрыть» (all fronts) and «Рентген» (data-xa = oatoggle / oaxray, see oa3Action). */
export const oa3Btns = () =>
  '<button class="btn" data-xa="oatoggle" title="Открыть или закрыть все фасады в 3D (только показ, в документ не пишется). Щелчок по фасаду выделенной мебели открывает его одного">Открыть / Закрыть</button><button class="btn" data-xa="oaxray" title="Рентген: корпус и фасады полупрозрачные, фурнитура видна поверх (то же — в «Показ» 3D)">Рентген</button>';
/** Action of the buttons oa3Btns() for element e; true when it was one of them. */
export function oa3Action(e, a) {
  if (a === 'oatoggle') oa3Toggle(e.id);
  else if (a === 'oaxray') oa3Xray();
  else return false;
  return true;
}
