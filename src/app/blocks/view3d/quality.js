import { log } from '../uikit/messages.js';
import { sync3D } from './build.js';
import { V3 } from './scene.js';
import { $ } from '../../core/env.js';
import { meshState } from '../../core/mesh.js';
import { saveUI, themeState } from '../../ui/theme.js';

/**
 * view3d/quality.js
 *
 * 3D surface quality: automatic by camera distance or fixed.
 */







/* 3D surface quality: auto by camera distance, or fixed */
const TQ_LV = { fast: 1, high: 1.6, max: 2.4 };
const TQ_N = { auto: 'авто', high: 'высокая', max: 'макс.', fast: 'быстро' };
function tqWant() {
  const m = themeState.UI.tq || 'auto';
  if (TQ_LV[m]) return TQ_LV[m];
  if (!V3.inited || !V3.cam || !V3.ctl) return 1.6;
  const d = V3.cam.position.distanceTo(V3.ctl.target) / (V3.cam.zoom || 1);
  return d < 2200 ? 2.4 : d < 7500 ? 1.6 : 1;
}
let tqT = null;
export function tqWatch() {
  clearTimeout(tqT);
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

