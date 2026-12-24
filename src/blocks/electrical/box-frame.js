/**
 * blocks/electrical/box-frame.js
 *
 * The boxes of the devices and the frame of the framed walls: the niches the studs are fitted to (XT.dev.frameBodies — building/walls/frame-bodies.js) and
 * the remarks with their buttons about a niche on a stud that must stay. The boxes: the backboxes (a block of 1–5 posts, across or upright, on either side of
 * the wall; the panel of the air conditioner), the flush junction box, the flush panel board. The rule of the owner of 2026-12-23: «если стойку можно
 * сместить — то пусть автоматом смещает», if not — an error with the buttons.
 */
import { S, visible } from '../../core/document.js';
import { dot, plural, sub } from '../../core/geom.js';
import { byId, frameClash, frameIssues, isFramedType, slideSide, typeOf, wallInfo } from '../building/index.js';
import { DEVK, devF, devS } from '../routing/index.js';
import { boxHalf, boxLayout } from './backboxes.js';
import { btPlate } from './bticino.js';
import { serKey } from './device-series.js';
import { jbFlush } from './junction-boxes.js';
import { panelDims } from './panel.js';

/** The plate of a post over its box, mm (of an ordinary frame: ArtGallery 83,5, AtlasDesign 83, Nature 85,4; Pure is 90; 71 mm more for every next post). */
const PLATE = 85;

/**
 * What a device takes in its wall and on its face.
 * @param {object} e device
 * @returns {{hw:number,hh:number,dep:number,zc:number,pw:number,ph:number,label:string,word:object,trim?:boolean}|null} the niche: half the width along the wall
 *   and half the height, the depth from the face, its middle in height; pw, ph — the same halves of the plate; null — nothing in the wall
 */
function boxNiche(e) {
  const K = DEVK[e.kind] || {};
  if (K.mount !== 'wall') return null;
  if (e.kind === 'panel') {
    const D = panelDims(e);
    if (!D.fl) return null;
    return {
      hw: D.niche.W / 2,
      hh: D.niche.H / 2,
      dep: D.niche.D,
      zc: e.z || 1700,
      pw: D.frame.W / 2,
      ph: D.frame.H / 2,
      label: 'Щит встраиваемый',
      word: { nom: 'щит', acc: 'щит', gen: 'щита' },
      trim: true
    };
  }
  if (e.kind === 'jbox') {
    const s = jbFlush(e);
    if (!s) return null;
    return {
      hw: s.a / 2,
      hh: s.b / 2,
      dep: s.h,
      zc: +e.z || 0,
      pw: s.a / 2 + 5,
      ph: s.b / 2 + 5,
      label: 'Распаячная коробка',
      word: { nom: 'коробка', acc: 'коробку', gen: 'коробки' }
    };
  }
  const L = boxLayout(e);
  if (!L) return null;
  const M = L.rec.meta,
    n = L.posts.length,
    long = ((n - 1) * M.pitch) / 2,
    H = boxHalf(L),
    // the plate of BTicino is one for the whole block (KA4802 … KA4806)
    pl = e.blk && serKey(e.blk) === 'bt' ? btPlate(e.blk) : null,
    face = pl ? [pl.L / 2, pl.H / 2] : [PLATE / 2 + long, PLATE / 2];
  const turned = pl ? e.blk.orient === 'v' : L.vert;
  // the words: one post — a socket, a switch; more — a block; the panel of a climate unit, a thermostat — its box
  const W = {
    socket: ['Розетка', 'розетку', 'розетки', 'Блок розеток', 'блок розеток', 'блока розеток'],
    switch: [
      'Выключатель',
      'выключатель',
      'выключателя',
      'Блок выключателей',
      'блок выключателей',
      'блока выключателей'
    ]
  }[K.f] || [K.n || 'Коробка', 'коробку', 'коробки', K.n || 'Коробка', 'коробку', 'коробки'];
  const [nom, acc, gen] = n > 1 ? W.slice(3) : W;
  return {
    hw: H.x + (L.vert ? 0 : long),
    hh: H.z + (L.vert ? long : 0),
    dep: M.nicheDep,
    zc: +e.z || 0,
    pw: face[turned ? 1 : 0],
    ph: face[turned ? 0 : 1],
    label: n > 1 ? `${nom} (${n} ${plural(n, 'пост', 'поста', 'постов')})` : nom,
    word: { nom: 'подрозетник', acc, gen }
  };
}
/** The framed wall a device stands on, or null. */
function framedHost(e) {
  const w = e.host != null ? byId(e.host) : null;
  return w && w.a && w.b && w.th && isFramedType(typeOf(w)) ? w : null;
}
/**
 * The niche of a device for the frame of its wall (XT.dev.frameBodies): a box from the face into the wall.
 * @param {object} e device
 * @returns {object[]} [] — nothing in a framed wall
 */
export function devFrameBodies(e) {
  const w = framedHost(e),
    N = w && boxNiche(e);
  if (!N) return [];
  const f = devF(e),
    s = devS(e);
  return [
    {
      a: [e.p.x, e.p.y, N.zc],
      b: [e.p.x - f.x * N.dep, e.p.y - f.y * N.dep, N.zc],
      sec: [
        [s.x * N.hw, s.y * N.hw, 0],
        [0, 0, N.hh]
      ],
      wall: w.id,
      noTrim: true,
      ...(N.trim ? { trim: true } : {}),
      label: N.label,
      word: N.word
    }
  ];
}
/**
 * The remarks about the boxes on the studs that must stay (the rule «dev-frame»).
 * @param {object} e device
 * @returns {{lvl:string,msg:string,p:object,acts:object[]}[]}
 */
export function devFrameIssues(e) {
  if (!frameClash().has(e.id)) return [];
  const w = framedHost(e),
    N = boxNiche(e),
    u = wallInfo(w).u,
    f = devF(e);
  const place = (d, q) => {
    const t = dot(sub(d.p, w.a), u);
    return { x0: t - q.pw, x1: t + q.pw, z0: q.zc - q.ph, z1: q.zc + q.ph };
  };
  const others = [];
  for (const d of S.ents) {
    if (d === e || d.type !== 'dev' || d.host !== w.id || !visible(d)) continue;
    // on the other side only the niches that do not fit back to back
    const q = boxNiche(d) || { pw: PLATE / 2, ph: PLATE / 2, dep: 0, zc: +d.z || 0 };
    if (dot(devF(d), f) > 0 || q.dep + N.dep > w.th) others.push(place(d, q));
  }
  return frameIssues(e, h =>
    slideSide(h, {
      e,
      out: f,
      hw: N.pw,
      z0: N.zc - N.ph,
      z1: N.zc + N.ph,
      acc: N.word.acc,
      others
    })
  );
}
