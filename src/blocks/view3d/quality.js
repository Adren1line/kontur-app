/**
 * view3d/quality.js
 *
 * 3D surface quality: automatic by camera distance or fixed.
 */
import { uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { meshState } from '../../core/mesh.js';
import { saveUI, themeState } from '../../ui/theme.js';
import { log } from '../uikit/index.js';
import { sync3D } from './build.js';
import { V3 } from './scene.js';

/* 3D surface quality: auto by camera distance, or fixed */
const TQ_LV = { fast: 1, high: 1.6, max: 2.4 };
const TQ_N = { auto: 'авто', high: 'высокая', max: 'макс.', fast: 'быстро' };
/**
 * The surface quality factor wanted now: fixed by the setting, or by the camera distance in «авто». A phone in «авто»
 * stays at the lowest level (fewer vertices of every curved part, less memory).
 * @returns {number} TQK
 */
export function tqWant() {
  const m = themeState.UI.tq || 'auto';
  if (TQ_LV[m]) return TQ_LV[m];
  if (meshState.lite) return 1;
  if (!V3.inited || !V3.cam || !V3.ctl) return 1.6;
  const d = V3.cam.position.distanceTo(V3.ctl.target) / (V3.cam.zoom || 1);
  return d < 2200 ? 2.4 : d < 7500 ? 1.6 : 1;
}
let tqT = null;
/**
 * After the camera moved: in «авто» the quality follows the distance (a change rebuilds the curved parts of the whole level). A mode that keeps
 * the quality while the user works close and far (uiHooks.tqHold() — the MEP mode: zooming to a fitting must not rebuild the house) defers it:
 * the mode calls tqWatch again when it ends.
 */
export function tqWatch() {
  clearTimeout(tqT);
  if (uiHooks.tqHold && uiHooks.tqHold()) return;
  tqT = setTimeout(() => {
    const q = tqWant();
    if (q !== meshState.TQK) {
      meshState.TQK = q;
      sync3D();
    }
  }, 450);
}
function tqLabel() {
  const b = $('#v3tq');
  if (b) {
    b.textContent = 'Гладкость: ' + TQ_N[themeState.UI.tq || 'auto'];
    b.title =
      'Плотность построения криволинейных поверхностей (трубы, отводы, приборы). «Авто» — чем ближе камера, тем глаже, как в Fusion 360. Щелчок — переключить';
  }
}
export function tqCycle() {
  const o = ['auto', 'high', 'max', 'fast'];
  themeState.UI.tq = o[(o.indexOf(themeState.UI.tq || 'auto') + 1) % o.length];
  saveUI();
  tqLabel();
  meshState.TQK = tqWant();
  sync3D();
  log('Гладкость 3D: ' + TQ_N[themeState.UI.tq]);
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initQuality() {
  setTimeout(tqLabel, 0);
}
