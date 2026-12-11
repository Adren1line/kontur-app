/**
 * ui/theme.js
 *
 * UI settings and themes.
 */
import { hex2rgb } from '../blocks/catalog/index.js';
import { hexOk } from '../blocks/uikit/index.js';
import { dirty } from '../blocks/view2d/index.js';
import { C } from '../core/env.js';

/* menu bar (Файл / Правка / Вид / Вставка / Сервис / Настройки / Справка)
         interface settings (theme, drawing background, grid, accent, icons, font, crosshair) */
export const UI_DEF = {
  theme: 'mac',
  canvas: '',
  grid: '',
  accent: '',
  icon: 'm',
  tlab: 'labels',
  font: 13,
  cross: 60,
  sel: '',
  fileRemind: 1
};
/** Mutable state of this module that other modules read or change. */
export const themeState = {
  UI: { ...UI_DEF }
};
try {
  Object.assign(themeState.UI, JSON.parse(localStorage.getItem('kontur.ui') || '{}'));
} catch (_) {}
// v30: the «Калька» skin becomes the default once for existing setups too
if (!themeState.UI.skin31) {
  themeState.UI.theme = 'mac';
  themeState.UI.skin30 = 1;
  themeState.UI.skin31 = 1;
  themeState.UI.accent = '';
  themeState.UI.canvas = '';
}
export const THEMES = {
  mac: {
    n: 'Студия',
    skin: 'mac',
    light: true,
    v: { panel: 'rgba(246,246,248,0.86)', panel2: '#ececf0', line: 'rgba(0,0,0,0.1)', fg: '#1d1d1f', muted: '#58585d' },
    canvas: '#fbfbfd',
    sel: '#007aff'
  },
  kalka: {
    n: 'Калька',
    skin: 'kalka',
    light: true,
    v: { panel: '#d9dfdb', panel2: '#e5eae6', line: '#a3ada8', fg: '#1c2a4a', muted: '#4b545c' },
    canvas: '#eef1ec',
    sel: '#2d5bd0'
  },
  dark: {
    n: 'Тёмная',
    v: { panel: '#1e2227', panel2: '#252a30', line: '#343a42', fg: '#d9dde3', muted: '#a5adb7' },
    canvas: '#16191d'
  },
  graphite: {
    n: 'Графит',
    v: { panel: '#2a2d31', panel2: '#33373c', line: '#464b52', fg: '#e4e6e9', muted: '#b8bfc7', danger: '#f58a8a' },
    canvas: '#202226'
  },
  light: {
    n: 'Светлая',
    accent: '#8a5a00',
    v: {
      panel: '#f1f2f4',
      panel2: '#e4e7eb',
      line: '#c9ced5',
      fg: '#1f2328',
      muted: '#555d69',
      danger: '#b8352a',
      ok: '#17633a'
    },
    canvas: '#fbfbf9'
  }
};
/**
 * Colours of the window frame (docs/UI-LAYOUT.md): bar1 — the first header row (lighter), bar2 — the second row
 * (darker), chip / chip2 — plaques on them, dock — floating panels over the field, col — the tool column,
 * sidebg — the right panel; win-bg / win-head / win-shadow — the frame of inner windows (uikit/window.js), ok / warn — status
 * colours, scene — the dark background of 3D scenes inside windows. One set per theme; they become CSS variables --bar1 … --scene.
 */
const FRAME = {
  mac: {
    bar1: '#f6f6f8',
    bar2: '#d7d7dc',
    chip: '#e8e8ed',
    chip2: '#ffffff',
    dock: '#e2e2e7',
    col: '#ececf0',
    sidebg: '#f1f1f4',
    'win-bg': '#f5f5f7',
    'win-head': '#fafafc',
    'win-shadow': '0 0 0 0.5px rgba(0, 0, 0, 0.2), 0 22px 70px rgba(0, 0, 0, 0.28)',
    ok: '#1a7f4b',
    warn: '#9a5b00',
    scene: '#22262d'
  },
  kalka: {
    bar1: '#e6ebe7',
    bar2: '#c9d1cb',
    chip: '#d9dfdb',
    chip2: '#f3f6f3',
    dock: '#d3dad5',
    col: '#dde3df',
    sidebg: '#e5eae6',
    'win-bg': '#d9dfdb',
    'win-head': '#e6ebe7',
    'win-shadow': 'none',
    ok: '#2e6b4a',
    warn: '#744a00',
    scene: '#1c2433'
  },
  dark: {
    bar1: '#2b3037',
    bar2: '#181b1f',
    chip: '#363c44',
    chip2: '#222730',
    dock: '#262b32',
    col: '#1e2227',
    sidebg: '#1e2227',
    'win-bg': '#1e2227',
    'win-head': '#2b3037',
    'win-shadow': '0 24px 60px rgba(0, 0, 0, 0.55)',
    ok: '#7fd6a5',
    warn: '#e0a84a',
    scene: '#14171c'
  },
  graphite: {
    bar1: '#383c42',
    bar2: '#232629',
    chip: '#454a51',
    chip2: '#2b2e32',
    dock: '#33373c',
    col: '#2a2d31',
    sidebg: '#2a2d31',
    'win-bg': '#2a2d31',
    'win-head': '#383c42',
    'win-shadow': '0 24px 60px rgba(0, 0, 0, 0.55)',
    ok: '#7fd6a5',
    warn: '#e0a84a',
    scene: '#1a1c20'
  },
  light: {
    bar1: '#f8f9fa',
    bar2: '#d8dce1',
    chip: '#e4e7eb',
    chip2: '#ffffff',
    dock: '#e4e7eb',
    col: '#eceef1',
    sidebg: '#f1f2f4',
    'win-bg': '#f1f2f4',
    'win-head': '#f8f9fa',
    'win-shadow': '0 24px 60px rgba(31, 35, 40, 0.28)',
    ok: '#17633a',
    warn: '#7d5200',
    scene: '#2a2f36'
  }
};
export const ICONS = {
  s: { n: 'Мелкие', t: 28, i: 16 },
  m: { n: 'Средние', t: 34, i: 20 },
  l: { n: 'Крупные', t: 42, i: 24 },
  xl: { n: 'Очень крупные', t: 50, i: 28 }
};
const lumOf = h => {
  const c = hex2rgb(h);
  const f = v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
/** Contrast ratio of two #rrggbb colours (WCAG). */
function contrastOf(a, b) {
  const x = lumOf(a),
    y = lumOf(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/**
 * Accent for text on the surfaces of the frame: the accent mixed with black (light themes) or white (dark ones) until it has
 * 4.8:1 on every surface; the accent itself (fills, rings) is left alone. Goes to the variable --accent-t.
 */
function accentText(acc, frame, light) {
  const surf = ['bar1', 'bar2', 'chip', 'chip2', 'dock', 'sidebg'].map(k => frame[k]).filter(hexOk);
  if (!hexOk(acc) || !surf.length) return acc;
  const base = hex2rgb(acc).map(v => Math.round(v * 255));
  const to = light ? 0 : 255;
  let out = acc;
  for (let t = 0; t <= 1.0001; t += 0.04) {
    out =
      '#' +
      base
        .map(v =>
          Math.round(v + (to - v) * t)
            .toString(16)
            .padStart(2, '0')
        )
        .join('');
    if (Math.min(...surf.map(b => contrastOf(out, b))) >= 4.8) return out;
  }
  return out;
}
export let CANV_LIGHT = false;
/** Paper colours for sheets: dark ink on white; returns a restore function. */
export function paperColors() {
  const keep = { ...C },
    kl = CANV_LIGHT;
  C.canvas = '#ffffff';
  C.grid = '70,80,95';
  C.cross = '#2b2f35';
  C.ghost = 'rgba(40,46,54,0.75)';
  C.tipBg = 'rgba(255,255,255,0.96)';
  C.tipFg = '#1f2328';
  C.tipBd = '#c9ced5';
  CANV_LIGHT = true;
  return () => {
    Object.assign(C, keep);
    CANV_LIGHT = kl;
  };
}
export function applyUI() {
  const th = THEMES[themeState.UI.theme] || THEMES.mac;
  const DE = document.documentElement || { style: { setProperty() {}, removeProperty() {} } };
  const rs = DE.style;
  // colours that only some themes set must not leak from the previous theme
  for (const k of ['danger', 'ok']) if (!(k in th.v)) rs.removeProperty('--' + k);
  for (const [k, v] of Object.entries(th.v)) rs.setProperty('--' + k, v);
  for (const [k, v] of Object.entries(FRAME[themeState.UI.theme] || FRAME.mac)) rs.setProperty('--' + k, v);
  if (DE.dataset) DE.dataset.skin = th.skin || 'classic';
  const canvas = hexOk(themeState.UI.canvas)
    ? themeState.UI.canvas
    : themeState.UI.cad !== false && themeState.UI.theme !== 'light' && !th.light
      ? '#212830'
      : th.canvas;
  rs.setProperty('--canvas', canvas);
  rs.colorScheme = themeState.UI.theme === 'light' || th.light ? 'light' : 'dark';
  if (hexOk(themeState.UI.accent)) rs.setProperty('--accent', themeState.UI.accent);
  else if (th.accent) rs.setProperty('--accent', th.accent);
  else rs.removeProperty('--accent');
  {
    const SKIN_ACC = { mac: '#0066d6', kalka: '#1c2a4a' };
    const acc = hexOk(themeState.UI.accent) ? themeState.UI.accent : th.accent || SKIN_ACC[th.skin] || '#e9ab45';
    rs.setProperty(
      '--accent-t',
      accentText(acc, FRAME[themeState.UI.theme] || FRAME.mac, !!th.light || themeState.UI.theme === 'light')
    );
  }
  if (hexOk(themeState.UI.sel)) {
    rs.setProperty('--sel', themeState.UI.sel);
    C.sel = themeState.UI.sel;
  } else {
    rs.removeProperty('--sel');
    C.sel = th.sel || '#5b8def';
  }
  const ic = ICONS[themeState.UI.icon] || ICONS.m;
  rs.setProperty('--toolS', ic.t + 'px');
  rs.setProperty('--toolI', ic.i + 'px');
  if (DE.dataset) DE.dataset.tlab = themeState.UI.tlab === 'icons' ? 'icons' : 'labels';
  if (document.body && document.body.style) document.body.style.fontSize = (themeState.UI.font || 13) + 'px';
  C.canvas = canvas;
  CANV_LIGHT = lumOf(canvas) > 0.45;
  const gr = hexOk(themeState.UI.grid)
    ? hex2rgb(themeState.UI.grid)
        .map(v => Math.round(v * 255))
        .join(',')
    : CANV_LIGHT
      ? '70,80,95'
      : '150,165,185';
  C.grid = gr;
  C.cross = CANV_LIGHT ? '#2b2f35' : '#d3d9e1';
  C.ghost = CANV_LIGHT ? 'rgba(40,46,54,0.75)' : 'rgba(225,232,242,0.8)';
  C.tipBg = CANV_LIGHT ? 'rgba(255,255,255,0.96)' : 'rgba(30,34,39,0.95)';
  C.tipFg = CANV_LIGHT ? '#1f2328' : '#e8ebef';
  C.tipBd = CANV_LIGHT ? '#c9ced5' : '#454c56';
  if (typeof dirty === 'function') dirty();
}
export function saveUI() {
  try {
    localStorage.setItem('kontur.ui', JSON.stringify(themeState.UI));
  } catch (_) {}
  applyUI();
}
// entity colours stay readable on a light drawing background
const INKC = new Map();
export function inkC(c) {
  if (!CANV_LIGHT || typeof c !== 'string' || c[0] !== '#' || c.length !== 7) return c;
  let r = INKC.get(c);
  if (!r) {
    if (lumOf(c) > 0.35) {
      const a = hex2rgb(c),
        t = Math.max(0.25, 0.75 - lumOf(c) * 0.6);
      r =
        '#' +
        a
          .map(v =>
            Math.round(v * t * 255)
              .toString(16)
              .padStart(2, '0')
          )
          .join('');
    } else r = c;
    INKC.set(c, r);
  }
  return r;
}
