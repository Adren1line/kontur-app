/**
 * core/env.js
 *
 * Environment: DOM handles of the main canvas and command input, colour constants, math constants.
 */
/** Version of the program (shown in «Справка → О программе» and on the logo). */
export const APP_VER = '59.115';
/** Input scale: pick and snap radii in px are multiplied by k (touch screens — larger). */
export const INPUT = { k: 1 };
export const TAU = Math.PI * 2,
  D2R = Math.PI / 180;
export const $ = s => document.querySelector(s);
export const cv = $('#cv'),
  cin = $('#cin');
/** The 2D context everything on the plan draws to; swapped temporarily to render sheets off-screen (swapCtx). */
export let ctx = cv.getContext('2d');
export function swapCtx(c) {
  const o = ctx;
  ctx = c;
  return o;
}
export const TFONT = '"IBM Plex Sans", system-ui, sans-serif';
export const C = {
  canvas: '#16191d',
  grid: '150,165,185',
  cross: '#d3d9e1',
  snap: '#f0b44c',
  track: '#8db6ff',
  ghost: 'rgba(225,232,242,0.8)',
  sel: '#5b8def',
  gripCold: '#3d70e2',
  gripHover: '#ff7aa8',
  gripHot: '#ef4f4f',
  winF: 'rgba(70,120,230,0.13)',
  winS: '#5b8def',
  crF: 'rgba(70,200,120,0.11)',
  crS: '#4fc77f',
  tipBg: 'rgba(30,34,39,0.95)',
  tipFg: '#e8ebef',
  tipBd: '#454c56',
  ucsX: '#e06c6c',
  ucsY: '#6cc98a'
};
export const DS = { gap: 80, ext: 120, dle: 120, tick: 70, th: 160, tgap: 60 };
export const HAS3 = () => typeof THREE !== 'undefined';

