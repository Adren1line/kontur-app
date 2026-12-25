/**
 * blocks/electrical/cables
 *
 * Cables, corrugated conduits, colours by purpose.
 */
import { S } from '../../core/document.js';
import { byId } from '../building/index.js';
import { DEVK, cableMm, groupOf } from '../routing/index.js';
import { MODK, hasSock, modF } from './devices.js';
import { isLV } from './power-supplies.js';
import { KIND_CAT, WCAT, isDedicated, wcatColor, wireLoad } from './wire-colors.js';
import { switchKeys } from './wiring.js';

/* ---------- cables, corrugation, colours by purpose ---------- */
// outer diameter, mm: the first five — the values the project has always had; the rest — ВВГнг(А)-LS 0,66 кВ, the catalogue «Цветлит», p. 54–55 (ГОСТ 31996-2012)
const CAB_OD = {
  '3×1,5': 8.6,
  '3×2,5': 9.8,
  '3×4': 11.2,
  '3×6': 12.5,
  '5×2,5': 11.6,
  '3×10': 14.5,
  '3×16': 18.7,
  '4×1,5': 9.2,
  '4×2,5': 10.1,
  '4×4': 11.7,
  '4×6': 12.9,
  '4×10': 15.8,
  '4×16': 20.4,
  '5×1,5': 10.0,
  '5×4': 12.8,
  '5×6': 14.1,
  '5×10': 17.4,
  '5×16': 22.3,
  UTP: 6.2,
  'RG-6': 7.0
};
export function cableOD(c) {
  c = String(c);
  for (const k in CAB_OD) if (c.includes(k)) return CAB_OD[k];
  return 10;
}
const GOFRA = [
  [16, 10.7],
  [20, 14.1],
  [25, 18.3],
  [32, 24.3]
]; // наружный / внутренний Ø
export function gofraFor(c) {
  const od = cableOD(c);
  return (GOFRA.find(g => g[1] >= od * 1.15) || GOFRA[3])[0];
}
const WIRECOL = {
  sw: '#f2d15e',
  swp: '#f5b041',
  swx: '#ec8b3a',
  dim: '#f4e39a',
  light: '#f7e27a',
  sock: '#7fa8f5',
  sockIP: '#5fc4e6',
  sockPow: '#9b6cf2',
  rj45: '#62d0a0',
  tv: '#a6d36a',
  av: '#8fd0a8',
  lv: '#c9a6f2',
  feed: '#e86a5a'
};
export const WKN = {
  sw: 'Выключатель обычный',
  swp: 'Выключатель проходной',
  swx: 'Выключатель перекрёстный',
  dim: 'Диммер',
  light: 'Питание светильников',
  sock: 'Розетки',
  sockIP: 'Розетки IP44 (влажные зоны)',
  sockPow: 'Силовые розетки (≥4 мм² / 32 А)',
  rj45: 'Интернет UTP',
  tv: 'ТВ коаксиальный',
  av: 'HDMI и аудио',
  lv: 'Подсветка 12–48 В',
  feed: 'Питание от щита'
};
export function wireKind(e) {
  if (e.role === 'lfeed') return 'light';
  const c = String(e.cable || '');
  if (/UTP/.test(c)) return 'rj45';
  if (/RG/.test(c)) return 'tv';
  if (/HDMI|акуст/i.test(c)) return 'av';
  const mm = cableMm(c) || 0;
  const ends = [e.from, e.to].map(id => (id != null ? byId(id) : null)).filter(d => d && d.type === 'dev');
  if (ends.some(d => isLV(d))) return 'lv';
  if (ends.some(d => (hasSock(d) || d.kind === 'eout') && isDedicated(d))) return 'sockPow';
  if (e.sw) {
    const s = byId(e.sw.dev);
    if (s) {
      const k = (switchKeys(s).find(k => k.id === e.sw.key) || {}).mod || s.kind;
      return /^swp/.test(k) ? 'swp' : /^swx/.test(k) ? 'swx' : k === 'dim' ? 'dim' : 'sw';
    }
  }
  for (const d of ends) {
    const ms = d.blk ? (d.blk.mods || []).slice(0, d.blk.posts || 1) : [d.kind];
    if (hasSock(d)) continue;
    if (ms.some(m => /^swx/.test(m))) return 'swx';
    if (ms.some(m => /^swp/.test(m))) return 'swp';
    if (ms.includes('dim')) return 'dim';
    if (ms.some(m => ['sw1', 'sw2', 'sw3', 'btn2', 'card'].includes(m))) return 'sw';
  }
  // power lines first, whichever end is «from»: a 32 A socket, a thick cable or a dedicated group
  const allM = ends.flatMap(d => (d.blk ? (d.blk.mods || []).slice(0, d.blk.posts || 1) : [d.kind]));
  if (allM.includes('sock32') || allM.includes('s32') || mm >= 4) return 'sockPow';
  if (
    allM.some(m => modF(m) === 'socket') &&
    isDedicated(
      null,
      S.elec.groups.find(g => g.n === e.group)
    )
  )
    return 'sockPow';
  for (const d of ends) {
    const ms = d.blk ? (d.blk.mods || []).slice(0, d.blk.posts || 1) : [d.kind];
    if (
      ms.some(m => modF(m) === 'socket') &&
      isDedicated(
        null,
        S.elec.groups.find(g => g.n === e.group)
      )
    )
      return 'sockPow';
    if (ms.includes('sockIP') || ms.includes('sc')) return 'sockIP';
    if (ms.some(m => m === 'rj45' || m === 'rj' || m === 'rj2') && !ms.some(m => m === 's' || m === 'su'))
      return 'rj45';
    if (ms.includes('tv') && ms.length === 1) return 'tv';
    // the rest of the low-current posts, when no post of the block takes 230 V: by the first port
    const pt = ms.flatMap(m => (MODK[m] || {}).port || []);
    if (pt.length && ms.every(m => (MODK[m] || {}).weak || modF(m) === 'any'))
      return { lan: 'rj45', tel: 'rj45', tv: 'tv' }[pt[0]] || 'av';
    if (ms.some(m => modF(m) === 'socket')) return 'sock';
    if (ms.some(m => (DEVK[m] || {}).f === 'light')) return 'light';
  }
  const gd = S.ents.filter(d => d.type === 'dev' && d.group === e.group);
  if (gd.some(d => (DEVK[d.kind] || {}).f === 'light')) return 'light';
  if (gd.some(d => isLV(d))) return 'lv';
  if (
    e.group != null &&
    isDedicated(
      null,
      S.elec.groups.find(g => g.n === e.group)
    )
  )
    return 'sockPow';
  if (mm >= 4 || gd.some(d => d.kind === 'sock32')) return 'sockPow';
  if (gd.some(d => (DEVK[d.kind] || {}).f === 'socket' || d.blk)) return 'sock';
  return 'feed';
}
/** Colour category of a wire: sock / light / pow / weak / lv / feed. */
const wireCat = e => KIND_CAT[wireKind(e)] || 'feed';
export function wireColor(e) {
  // the colour of the route itself, then the colour assigned to the group («по группам (назначенные цвета)» and «по группам»), then the mode
  if (e.wc) return e.wc;
  // the colour assigned to the group beats every automatic mode (by purpose, by group)
  const g = (S.elec.groups || []).find(x => x.n === e.group);
  if (g && g.wc) return g.wc;
  if ((S.elec.colorBy || 'kind') === 'group') return groupOf(e.group).col;
  const c = wireCat(e);
  return WCAT[c].max ? wcatColor(c, wireLoad(e)) : wcatColor(c, 0);
}
