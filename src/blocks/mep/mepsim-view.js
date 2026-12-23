/**
 * blocks/mep/mepsim-view
 *
 * The simulation of the MEP mode in the 3D scene: the state of the run (MEPSIM — not a part of the document), the start and the stop, the picture of the
 * result — the water in the pipes (the level by the calculated filling, the bands that run with the velocity of the piece, the colour by the state) and the
 * marks of the errors at their places. The picture is the layer of a simulation of the flow effect of the 3D view (view3d/flow-fx.js: flowFxSim): the water
 * is drawn over the pipes (no depth test) as a body of the inner section filled to the level, so it is seen «through the wall» of a pipe.
 */
import { documentState } from '../../core/document.js';
import { V3, flowFxSim, flowFxSimRate, req3 } from '../view3d/index.js';
import { MEPM, mepmSys } from './mepm-core.js';
import { MEPV } from './mepm-view.js';
import { mepsimNet, mepsimScn, simNum, simSolve } from './mepsim-core.js';

/**
 * The state of the simulation: on — a run is shown; res — its result (simSolve), never written to the project; from — the place it is started from
 * ({ part } | { fx } | null — the whole system); rate — the factor of the time (0,5 | 1 | 4); paused; ver — the version of the document of the result.
 */
export const MEPSIM = { on: false, open: false, res: null, from: null, rate: 1, paused: false, ver: -1 };
/** The short names of the errors for the marks and the list. */
export const MEPSIM_ERR = {
  over: 'Переполнение',
  fill: 'Наполнение выше предела',
  noclean: 'Нет самоочищения',
  back: 'Контруклон: вода стоит',
  flat: 'Нет уклона',
  riser: 'Перегруз стояка',
  sock: 'Раструб против потока',
  backup: 'Подпор прибора'
};
/** The number line of the mark of an error (the value that breaks the rule). */
function mepsimErrVal(er, s) {
  if (!s) return '';
  if (er.code === 'over') return `${simNum(s.q)} > ${simNum(s.qmax)} л/с`;
  if (er.code === 'fill') return `h/d ${simNum(s.hd)}`;
  if (er.code === 'noclean') return `V ${simNum(s.v)} м/с · h/d ${simNum(s.hd)}`;
  if (er.code === 'back' || er.code === 'flat') return `уклон ${simNum(s.i * 1000, 1)} мм/м`;
  if (er.code === 'riser' && s.riser) return `${simNum(s.q)} > ${simNum(s.riser.cap)} л/с`;
  return '';
}
/** What the layer of the flow effect draws for a result: { segs, marks }. */
function mepsimPicture(res) {
  const by = new Map(res.segs.map(s => [s.key, s]));
  const segs = [];
  for (const s of res.segs) {
    if (!(s.still || (s.q > 0 && s.st !== 'idle'))) continue;
    const one = {
      pts: s.pts,
      r: (s.di || s.dn * 0.92) / 2,
      // a piece whose filling the norms do not give (no K_э, a vertical one) is shown as a thin stream
      fill: s.still ? s.hd : s.vert ? 0.3 : s.hd != null ? s.hd : 0.15,
      v: s.v != null && s.v > 0 ? s.v : s.vert ? 1 : 0.5,
      st: s.st,
      still: s.still
    };
    segs.push(one);
    for (const pts of s.alt || []) segs.push({ ...one, pts });
  }
  const marks = res.errs.map(er => ({
    at: er.at,
    l1: MEPSIM_ERR[er.code] || 'Ошибка',
    l2: mepsimErrVal(er, by.get(er.key)),
    sev: er.sev
  }));
  return { segs, marks };
}
/**
 * Runs the simulation of the system of the mode and shows it: the network is read from the assemblies, solved for the current scenario and drawn.
 * @param {{from?:{part?:string,fx?:string}|null}} [o]  from — «запустить отсюда»; without o the place of the last run is kept
 * @returns {object|null} the result (simSolve), or null when the mode is off
 */
export function mepsimRun(o) {
  const Y = mepmSys();
  if (!MEPM.on || !Y) return null;
  if (o && 'from' in o) MEPSIM.from = o.from || null;
  const net = mepsimNet(Y);
  const res = simSolve(net, mepsimScn(Y.med, MEPM.ro), { from: MEPSIM.from });
  MEPSIM.res = res;
  MEPSIM.ver = documentState.docVer;
  MEPSIM.on = true;
  MEPV.flow = true;
  flowFxSim(mepsimPicture(res));
  flowFxSimRate(MEPSIM.paused ? 0 : MEPSIM.rate);
  req3();
  return res;
}
/** Stops the simulation: the water and the marks are removed, the assemblies look as before. */
export function mepsimStop() {
  if (!MEPSIM.on && !MEPSIM.res) return;
  MEPSIM.on = false;
  MEPV.flow = false;
  MEPSIM.res = null;
  MEPSIM.from = null;
  flowFxSim(null);
  req3();
}
/** Sets the speed of the animation: 0,5 | 1 | 4; pause — true / false (omitted — kept). */
export function mepsimRate(k, pause) {
  if (k) MEPSIM.rate = k;
  if (pause != null) MEPSIM.paused = !!pause;
  flowFxSimRate(MEPSIM.paused ? 0 : MEPSIM.rate);
}
/** Turns the camera to the level point at (mm), keeping the direction of the view, about `dist` mm away. */
export function mepsimLookAt(at, dist = 2600) {
  if (!V3.inited || !at) return;
  const c = new THREE.Vector3(at[0], at[1], at[2]);
  const dir = V3.cam.position.clone().sub(V3.ctl.target).normalize();
  V3.cam.position.copy(c).add(dir.multiplyScalar(dist));
  V3.ctl.target.copy(c);
  V3.ctl.update();
  req3();
}
