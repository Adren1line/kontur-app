/**
 * blocks/electrical/devices-3d
 *
 * 3D models of socket/switch blocks. AtlasDesign (and what the user's own series has no model for): the frames and mechanisms of the library (frame-models.js,
 * mech-models.js) near the camera, plain stand-ins of the same sizes from afar and while the files are loading. The flush series:
 * mechanisms (RJ45, TV, keys) made here.
 */
import { TAU } from '../../core/env.js';
import { sanCap, sanLoft, sanStrip, seRing } from '../../core/loft.js';
import { MB, meshState } from '../../core/mesh.js';
import { backboxRow, libModelReady, skinGet, skinPut, skinsName } from '../catalog/index.js';
import { meshGroup } from '../view3d/index.js';
import { devBackbox, putBackboxes } from './backboxes.js';
import { btMeshes } from './bticino-3d.js';
import { btSpec } from './bticino.js';
import { GAL_FMAT, blkNorm, blkSize, mechHex, serKey, shade } from './device-series.js';
import { MODK } from './devices.js';
import { frameArt, frameColRow, frameDims, framePut, frameRec, mech44Art } from './frame-models.js';
import {
  adapterArt,
  blkMono,
  mechArt,
  mechPut,
  mechReady,
  mechSink,
  partSurf,
  postMech,
  skinOf
} from './mech-models.js';

/* детальные электроустановочные изделия: евророзетка (Schuko, заземляющие контакты, шторки), RJ45 (кейстоун, контакты, шторка),
   ТВ (F-разъём), USB, клавиши выключателей; рамки со скруглением. Светильники: споты (встраиваемые, накладные, гипсовые, скрытые для натяжного),
   люстры, подвесы, бра (выключатель на группе или на самом светильнике)
   face coords: u — вдоль стены, v — вверх, w — от стены в помещение (−y в модели устройства) */
function faceMB(mb, cx, cz) {
  return {
    ring: (a, b, n, w, N = 40) => seRing(cx, cz, a, b, n, n, w, N).map(([u, v, ww]) => [u, -ww, v]),
    pt: (u, v, w) => [cx + u, -w, cz + v],
    box: (u0, v0, w0, u1, v1, w1, col, op) => mb.box(cx + u0, -w1, cz + v0, cx + u1, -w0, cz + v1, col, op),
    cylW: (u, v, w0, w1, r, col, seg) => mb.tube([cx + u, -w0, cz + v], [cx + u, -w1, cz + v], r, col, seg || 20)
  };
}
/* rounded-rect ring with fixed sample layout (pairs index-to-index with any other rrRing) */
const RR_NS = 6,
  RR_NC = 5;
function rrRing2(cx, cy, a, b, r, z) {
  r = Math.max(0, Math.min(r, a, b));
  const P = [];
  const ns = RR_NS,
    nc = RR_NC;
  const side = (x0, y0, x1, y1) => {
    for (let i = 0; i < ns; i++) {
      const t = i / ns;
      P.push([cx + x0 + (x1 - x0) * t, cy + y0 + (y1 - y0) * t, z]);
    }
  };
  const arc = (ox, oy, a0) => {
    for (let i = 0; i < nc; i++) {
      const t = a0 + ((i / nc) * Math.PI) / 2;
      P.push([cx + ox + r * Math.cos(t), cy + oy + r * Math.sin(t), z]);
    }
  };
  side(a, 0, a, b - r);
  arc(a - r, b - r, 0);
  side(a - r, b, -(a - r), b);
  arc(-(a - r), b - r, Math.PI / 2);
  side(-a, b - r, -a, -(b - r));
  arc(-(a - r), -(b - r), Math.PI);
  side(-(a - r), -b, a - r, -b);
  arc(a - r, -(b - r), Math.PI * 1.5);
  side(a, -(b - r), a, 0);
  // last side is half-length: duplicate sample count to keep layout fixed — it already uses ns samples
  return P;
}
function circRing(cx, cy, r, z, N) {
  const P = [];
  for (let i = 0; i < N; i++) {
    const t = (i / N) * TAU;
    P.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]);
  }
  return P;
}
const RRN = () => RR_NS * 5 + RR_NC * 4;
function fRing(F_cx, F_cz, P) {
  return P.map(([u, v, w]) => [u, -w, v]);
}
const MSTY = {
  atlas: { base: 0.1, top: 12, rr: 0.4, r: 1.2, kt: 0, fTop: 11.8 },
  flush: { base: -2, top: 1.6, rr: 0.4, r: 2, kt: 0, fTop: 0 }
};
/* insert plate 56×56 */
function insPlate(mb, cx, cz, st, col, a = st.a || 28, topTo) {
  const T = topTo ?? st.top;
  const R = st.r,
    rr = st.rr;
  const rings = [
    rrRing2(cx, cz, a, a, R, st.base),
    rrRing2(cx, cz, a, a, R, T - rr),
    rrRing2(cx, cz, a - rr * 0.35, a - rr * 0.35, Math.max(0, R - rr * 0.35), T - rr * 0.3),
    rrRing2(cx, cz, a - rr, a - rr, Math.max(0, R - rr), T)
  ].map(r => fRing(cx, cz, r));
  sanLoft(mb, rings, col, false, false);
  return rings[rings.length - 1];
}
function mechSocket2(mb, cx, cz, st, mc, k) {
  const F = faceMB(mb, cx, cz);
  const metal = '#c7ccd2',
    dark = '#22262b';
  mb.smooth(true);
  const T = st.top;
  const plate = k === 's32' ? '#c94a3a' : mc;
  mb.tag(k === 's32' ? 'Механизм: розетка силовая 32 А' : 'Механизм: розетка 2К+З со шторками');
  const top = insPlate(mb, cx, cz, st, plate);
  const r = 19.5;
  const N = RRN();
  const lip = fRing(cx, cz, circRing(cx, cz, r + 1.4, T, N));
  sanStrip(mb, top, lip, plate);
  mb.tag('Гнездо Ø39 (Schuko)');
  const L1 = fRing(cx, cz, circRing(cx, cz, r, T - 0.9, N)),
    L2 = fRing(cx, cz, circRing(cx, cz, r, T - 12, N)),
    L3 = fRing(cx, cz, circRing(cx, cz, r - 1, T - 12.6, N));
  sanLoft(mb, [lip, L1, L2, L3], k === 's32' ? '#b33f31' : plate, false, true);
  mb.tag('Защитные шторки');
  for (const u of [-9.5, 9.5]) {
    const h0 = F.ring(2.6, 2.6, 2, T - 12.55, 16).map(p => [p[0] + u, p[1], p[2]]);
    sanCap(mb, h0, dark);
  }
  mb.tag('Заземляющие контакты');
  for (const v of [-1, 1]) {
    F.box(-5, v * r - (v > 0 ? 2.2 : 0), T - 12, 5, v * r + (v > 0 ? 0 : 2.2), T - 2.5, metal);
  }
  if (k === 'su') {
    mb.tag('USB-порты A+C');
    F.box(-23, -25, T - 0.3, -14, -21, T + 0.15, dark);
    F.box(14, -24.6, T - 0.3, 22, -21.6, T + 0.15, dark);
  }
  mb.smooth(false);
}
/** The hinged transparent cover IP44 over a socket with its face at T. */
function lidIP44(mb, cx, cz, T) {
  const F = faceMB(mb, cx, cz);
  mb.smooth(true);
  mb.tag('Крышка IP44 (откидная, прозрачная)');
  const C0 = F.ring(27, 27, 5, T, 40),
    C1 = F.ring(26, 26, 5, T + 16, 40),
    C2 = F.ring(24, 24, 5, T + 19, 40);
  sanLoft(mb, [C0, C1, C2], '#dfe6ee', false, true, 0.5);
  mb.smooth(false);
}
/**
 * A post with a mechanism of the library (mech-models.js): the model near the camera, its plain stand-in with the sizes of the model from afar and while
 * the file is loading. The part behind the finish — only with a backbox in the wall; on a phone (meshState.lite) — the face alone, always.
 * @param {object} mb mesh builder
 * @param {number} cx middle of the post
 * @param {number} cz
 * @param {{k:string, rec:object, a:object}} q the mechanism of the post (postMech)
 * @param {{mc:string, name:string, sink:number, back:boolean}} o mc — the colour, name — its name, sink — the shift into the wall, back — the part behind the finish
 */
function mechModel(mb, cx, cz, q, o) {
  const { k, rec, a } = q,
    M = rec.meta,
    red = k === 's32',
    lite = meshState.lite,
    ready = mechReady(rec);
  const pale = M.ser && parseInt(shade(o.mc, 0).slice(3, 5), 16) < 110; // the marks of ArtGallery on a dark face are light
  const skin = skinOf(rec, o.name);
  const col = (id, face) => {
    if (skin[id]) return skin[id];
    if (M.shade && M.shade[id]) return shade(o.mc, M.shade[id]);
    if (!face) return pale && /^(mark|arrow|ip44)/.test(id) ? '#d5d8da' : null;
    return red ? (id === 'cover' ? '#c94a3a' : '#b33f31') : o.mc;
  };
  const groups = o.back && !lite ? ['face', 'inner', 'plate', 'back'] : ['face', 'inner'];
  if (!lite) mb.lod('n');
  mechPut(mb, rec, cx, cz, { groups, a, sink: o.sink, col });
  if (!ready || !lite) {
    mb.lod(ready ? 'f' : '');
    // a slanted key: the middle of its face
    const T = M.front - o.sink - (M.move && M.move[0].kind === 'rock' ? 2 : 0.1);
    const st = {
      base: 0.1,
      top: T,
      rr: 0.4,
      r: M.coverR,
      a: (M.ser || M.mono ? M.cover : Math.min(M.cover, 55.5)) / 2 - 0.05
    };
    if (M.adapter) {
      mb.tag('Адаптер');
      sanCap(mb, insPlate(mb, cx, cz, { ...st, r: 1 }, o.mc, 35.1, 11.2), o.mc);
    }
    if (MODK[k].f === 'socket' && !MODK[k].weak && k !== 'usb') mechSocket2(mb, cx, cz, st, o.mc, k);
    else {
      mb.smooth(true);
      mb.tag('Механизм: ' + (a.name || MODK[k].n));
      const top = insPlate(mb, cx, cz, st, o.mc);
      mb.smooth(false);
      sanCap(mb, top, o.mc);
      const F = faceMB(mb, cx, cz);
      // c — a colour or the name of a part of the face; up — a layer over the others (the digits of a screen, seen from afar)
      for (const [u0, v0, u1, v1, c, up] of M.far || []) {
        mb.surf(c === 'lit' ? partSurf(rec, 'lit') : null);
        F.box(u0, v0, T, u1, v1, T + (up ? 0.8 : 0.2), skin[c] || c);
      }
      mb.surf(null);
    }
  }
  mb.lod('');
}
function mechKey2(mb, cx, cz, st, mc, n, ind, kind) {
  const F = faceMB(mb, cx, cz);
  mb.smooth(true);
  const T = st.top;
  mb.tag('Механизм выключателя (вставка)');
  insPlate(mb, cx, cz, st, mc, 28, T - 1.6);
  const us = n === 2 ? [-13.9, 13.9] : [0];
  const kw = n === 2 ? 13.4 : 27.2;
  for (const u of us) {
    mb.tag(n === 2 ? 'Клавиша (2 шт)' : 'Клавиша');
    const kr = 1.6;
    const R0 = rrRing2(cx + u, cz, kw, 27.2, kr, T - 1.6),
      R1 = rrRing2(cx + u, cz, kw, 27.2, kr, T - 0.4),
      R2 = rrRing2(cx + u, cz, kw - 0.6, 26.6, Math.max(0, kr - 0.6), T + st.kt * 0.6),
      R3 = rrRing2(cx + u, cz, kw - 1.4, 25.8, Math.max(0, kr - 1.4), T + st.kt);
    for (const R of [R2, R3])
      R.forEach(p => {
        p[2] += st.kt * 0.5 * ((p[1] - cz) / 27);
      });
    {
      const RS = [R0, R1, R2, R3].map(R => fRing(cx, cz, R));
      sanLoft(mb, RS, mc, false, false);
      mb.smooth(false);
      sanCap(mb, RS[3], mc);
      mb.smooth(true);
    }
  }
  if (kind === 'dim') {
    mb.tag('Поворотная ручка светорегулятора');
    F.cylW(0, 0, T, T + 9, 13, shade(mc, -6), 36);
  }
  if (ind) {
    mb.tag('Индикатор подсветки');
    for (const u of us) F.box(u - 1.6, -22.5, T + st.kt * 0.7, u + 1.6, -21, T + st.kt * 0.7 + 0.4, '#5fd38d');
  }
  if (/swp|swx/.test(kind || '')) {
    mb.tag('Маркировка проходного');
    for (const u of us) F.box(u - 4, 19.5, T + st.kt * 0.6, u + 4, 20.5, T + st.kt * 0.6 + 0.3, shade(mc, -30));
  }
  mb.smooth(false);
}
function mechRJ2(mb, cx, cz, st, mc, dual) {
  const F = faceMB(mb, cx, cz);
  const dark = '#1f2327';
  const T = st.top;
  mb.smooth(true);
  mb.tag(dual ? 'Механизм: 2×RJ45 кат.6' : 'Механизм: RJ45 кат.6');
  const top = insPlate(mb, cx, cz, st, mc);
  mb.smooth(false);
  sanCap(mb, top, mc);
  const us = dual ? [-9.5, 9.5] : [0];
  for (const u of us) {
    mb.tag('Гнездо RJ45 (кейстоун)');
    F.box(u - 8.5, -8, T - 10, u - 7.5, 6, T + 0.1, mc);
    F.box(u + 7.5, -8, T - 10, u + 8.5, 6, T + 0.1, mc);
    F.box(u - 8.5, -8, T - 10, u + 8.5, -7, T + 0.1, mc);
    F.box(u - 8.5, 5, T - 10, u + 8.5, 6, T + 0.1, mc);
    F.box(u - 7.5, -7, T - 10.5, u + 7.5, 5, T - 10, dark);
    mb.tag('Ключ-защёлка');
    F.box(u - 3, -7, T - 10, u + 3, -4.5, T - 6, dark);
    mb.tag('Контакты 8P8C');
    for (let i = 0; i < 8; i++) {
      const x = u - 5.25 + i * 1.5;
      F.box(x - 0.3, 3, T - 10, x + 0.3, 5, T - 4, '#d4a017');
    }
    mb.tag('Шторка от пыли');
    const a = F.pt(u - 7.4, 5.8, T - 0.4),
      b = F.pt(u + 7.4, 5.8, T - 0.4),
      c = F.pt(u + 7.4, -4, T + 5),
      d = F.pt(u - 7.4, -4, T + 5);
    mb.tri3(mc, a, b, c);
    mb.tri3(mc, a, c, d);
  }
  mb.tag('Окно маркировки');
  F.box(-12, 16, T, 12, 21.5, T + 0.3, shade(mc, -10));
}
function mechTV2(mb, cx, cz, st, mc) {
  const F = faceMB(mb, cx, cz);
  const T = st.top;
  mb.smooth(true);
  mb.tag('Механизм: ТВ (F-разъём)');
  const top = insPlate(mb, cx, cz, st, mc);
  mb.smooth(false);
  sanCap(mb, top, mc);
  mb.smooth(true);
  mb.tag('Гнездо F (резьба)');
  F.cylW(0, 0, T, T + 2, 7.5, '#c7ccd2', 6);
  F.cylW(0, 0, T + 2, T + 11, 4.8, '#d6dade', 20);
  mb.tag('Центральный контакт');
  F.cylW(0, 0, T + 10.9, T + 11.2, 1.4, '#2b2f35', 12);
  mb.smooth(false);
}
function mechBlank2(mb, cx, cz, st, mc, k) {
  mb.smooth(true);
  mb.tag(k === 'therm' ? 'Терморегулятор (вставка)' : 'Заглушка');
  const top = insPlate(mb, cx, cz, st, mc);
  mb.smooth(false);
  sanCap(mb, top, mc);
  if (k === 'therm') {
    const F = faceMB(mb, cx, cz);
    mb.tag('Дисплей терморегулятора');
    F.box(-16, -4, st.top, 16, 14, st.top + 0.3, '#1b1e22');
    F.cylW(0, -15, st.top, st.top + 3, 6, shade(mc, -8), 24);
  }
  mb.smooth(false);
}
/* frame: a thin flat profile, the stand-in of a frame of the library with its thickness T and window `win`: one per post, or (ArtGallery, wider than the
   pitch of the posts) one for all of them */
function frameS(mb, cx, cz, W, H, n, orient, fc, win, T) {
  const R = 1.5;
  const ring = (a, b, r, w) => fRing(cx, cz, rrRing2(cx, cz, a, b, r, w));
  mb.smooth(true);
  mb.tag(win > 71 ? 'Рамка ArtGallery' : 'Рамка AtlasDesign');
  const outer = [
    ring(W / 2, H / 2, R, 0),
    ring(W / 2, H / 2, R, T - 0.6),
    ring(W / 2 - 0.35, H / 2 - 0.35, R - 0.35, T - 0.12),
    ring(W / 2 - 0.7, H / 2 - 0.7, R - 0.7, T)
  ];
  sanLoft(mb, outer, fc, false, false);
  if (win > 71) {
    const L = ((n - 1) * 71 + win) / 2,
      [a, b] = orient === 'v' ? [win / 2, L] : [L, win / 2];
    const w0 = ring(a, b, 1, T);
    sanStrip(mb, outer[outer.length - 1], w0, fc);
    sanLoft(mb, [w0, ring(a, b, 1, 0)], fc, false, false);
    mb.smooth(false);
    return;
  }
  const bw = orient === 'v' ? 35.5 : n * 35.5,
    bh = orient === 'v' ? n * 35.5 : 35.5;
  const bb = ring(bw, bh, 0, T);
  sanStrip(mb, outer[outer.length - 1], bb, fc);
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 71;
    const wa = win / 2,
      wr = 1.8;
    const ux = orient === 'v' ? 0 : o,
      vz = orient === 'v' ? -o : 0;
    const rg = (a, b, r, w) => fRing(cx, cz, rrRing2(cx + ux, cz + vz, a, b, r, w));
    const cell = rg(35.5, 35.5, 0, T),
      w0 = rg(wa + 0.3, wa + 0.3, wr + 0.3, T),
      w1 = rg(wa, wa, wr, T - 0.3),
      w2 = rg(wa, wa, wr, 0);
    sanStrip(mb, cell, w0, fc);
    sanLoft(mb, [w0, w1, w2], fc, false, false);
  }
  mb.smooth(false);
}
/** The frame of the library (frame-models.js) near the camera, a flat frame of the same outline from afar and while the file is loading. */
function frameModel(mb, rec, b, n, z, fc) {
  const lite = meshState.lite,
    ready = libModelReady(rec.id),
    [L, H] = frameDims(rec, n);
  if (!lite) mb.lod('n');
  framePut(mb, rec, b, z, fc);
  if (!ready || !lite) {
    mb.lod(ready ? 'f' : '');
    const v = b.orient === 'v';
    frameS(mb, 0, z, v ? H : L, v ? L : H, n, v ? 'v' : 'h', fc, rec.meta.win, rec.meta.front);
  }
  mb.lod('');
}
export function blkMeshes(e) {
  if (serKey(e.blk) === 'bt') return btMeshes(e);
  const b = blkNorm(e.blk),
    n = Math.max(1, b.posts | 0),
    z = e.z || 0,
    mb = MB();
  const P_ = 71,
    Wd = 85 + P_ * (n - 1);
  const sk = serKey(b);
  const own = sk === 'own';
  const st = MSTY[sk] || MSTY.atlas;
  const fc = b.frameCol;
  const mc = mechHex(b);
  const box = devBackbox(e);
  const skinned = k => own && !!skinGet('el.mech.' + k);
  const mechs = Array.from({ length: n }, (_, i) => (skinned(b.mods[i]) ? null : postMech(b, i)));
  const recs = mechs.map(q => q && q.rec);
  // the user's own frame model: made horizontal, a vertical block turns it
  const ownFrame =
    own &&
    skinPut(
      mb,
      'el.frame.' + n,
      b.orient === 'v' ? (x, y, zz) => [zz, y, z - x] : (x, y, zz) => [x, y, z + zz],
      'Рамка · ' + skinsName(),
      fc
    );
  const lib = frameRec(b);
  if (lib && !ownFrame && !blkMono(b)) frameModel(mb, lib, b, n, z, fc);
  for (let i = 0; i < n; i++) {
    const k = b.mods[i] || 'blank';
    const o = (i - (n - 1) / 2) * P_;
    const cx = b.orient === 'v' ? 0 : o,
      cz = b.orient === 'v' ? z - o : z;
    const M = MODK[k] || {};
    if (
      own &&
      skinPut(mb, 'el.mech.' + k, (x, y, zz) => [cx + x, y, cz + zz], (M.n || 'Механизм') + ' · ' + skinsName(), mc)
    )
      continue;
    if (recs[i]) {
      const sink = mechSink(b, recs[i], st.top, box);
      mechModel(mb, cx, cz, mechs[i], { mc, name: b.col, sink, back: !!box && (e.host != null || !e.id) });
      if (k === 'sc' && !recs[i].meta.ser) lidIP44(mb, cx, cz, recs[i].meta.front - sink);
      continue;
    }
    {
      const F = faceMB(mb, cx, cz);
      mb.tag('Суппорт механизма');
      F.box(-29.5, -29.5, 0, 29.5, 29.5, Math.max(0.5, st.base), shade(mc, -14));
    }
    if (M.f === 'socket' && !M.weak) mechSocket2(mb, cx, cz, st, mc, k);
    else if (k === 'rj' || k === 'rj2') mechRJ2(mb, cx, cz, st, mc, k === 'rj2');
    else if (k === 'tv') mechTV2(mb, cx, cz, st, mc);
    else if (M.f === 'switch' && k !== 'therm')
      mechKey2(mb, cx, cz, st, mc, /2/.test(k) ? 2 : 1, !(k === 'dim' || k === 'btn'), k);
    else mechBlank2(mb, cx, cz, st, mc, k);
  }
  if (sk === 'flush') {
    const F = faceMB(mb, 0, z);
    mb.tag('Шпаклёвочная рамка (скрытый монтаж)');
    const W_ = b.orient === 'v' ? 66 : Wd - 19,
      H_ = b.orient === 'v' ? Wd - 19 : 66;
    F.box(-W_ / 2 - 4, -H_ / 2 - 4, -3, W_ / 2 + 4, -H_ / 2, 0.2, '#d9d9d6');
    F.box(-W_ / 2 - 4, H_ / 2, -3, W_ / 2 + 4, H_ / 2 + 4, 0.2, '#d9d9d6');
    F.box(-W_ / 2 - 4, -H_ / 2, -3, -W_ / 2, H_ / 2, 0.2, '#d9d9d6');
    F.box(W_ / 2, -H_ / 2, -3, W_ / 2 + 4, H_ / 2, 0.2, '#d9d9d6');
  }
  return meshGroup(mb.meshes(), { edges: false });
}
/** The backboxes of a block in the frame of the device (the exploded view of the element card). */
export function blkBoxes3D(e) {
  const mb = MB();
  putBackboxes(mb, e);
  return mb;
}
export function blkSpec(e, put) {
  if (serKey(e.blk) === 'bt') return btSpec(e, put);
  blkNorm(e.blk);
  const b = e.blk,
    n = Math.max(1, b.posts | 0);
  const S_ = 'Электроустановочные изделия (модульно)';
  const sk = serKey(b);
  const serN = sk === 'own' ? skinsName() : b.series;
  const row = sk === 'atlas' || (sk === 'gal' && b.fmat === 'plastic') ? frameColRow(b) : null,
    fart = frameArt(b),
    ser = (sk === 'atlas' || sk === 'gal') && b.frame && b.frame !== 'std' ? 'Schneider ' + frameRec(b).series : serN;
  const fr = row ? row.n : b.fcol === 'как механизм' ? b.col : b.fcol === 'свой' ? 'по образцу' : b.fcol;
  if (sk !== 'flush' && !blkMono(b))
    put(
      S_,
      'fr' + n + b.orient + b.series + fr + b.fmat + (b.frame && b.frame !== 'std' ? b.frame : ''),
      {
        name: `Рамка ${n}-постовая${n > 1 ? (b.orient === 'v' ? ' вертикальная' : ' горизонтальная') : ''} ${blkSize(b)} · ${ser}${sk === 'gal' && b.fmat !== 'plastic' ? ' · ' + GAL_FMAT[b.fmat].n : ''}, ${fr}${fart ? ', ' + fart : ''}`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
  b.mods.slice(0, n).forEach((k, i) => {
    const art = mechArt(b, i),
      m = postMech(b, i),
      q = art ? m : null,
      ad = sk === 'gal' && m && m.rec.meta.adapter && mech44Art(b, k) == null,
      ip = art && mech44Art(b, k);
    // a chosen version is called as in the catalogue («Выключатель 1-клавишный с подсветкой»)
    const name = q && q.a.mod && !ip ? q.a.name : (MODK[k] || {}).n + (ip && !/IP44/.test(MODK[k].n) ? ' IP44' : '');
    put(
      S_,
      'm' + k + b.series + b.col + art,
      { name: `${name} · ${ad ? 'Schneider AtlasDesign' : serN}, ${b.col}${art ? ', ' + art : ''}`, u: 'шт' },
      r => {
        r.q++;
        r.ids.push(e.id);
      }
    );
    if (ad)
      put(
        S_,
        'gal-adapter' + b.col,
        { name: `Адаптер для механизма AtlasDesign · ${serN}, ${b.col}, ${adapterArt(b)}`, u: 'шт' },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
  });
  if (sk === 'flush')
    put(S_, 'flush' + n, { name: 'Монтажная коробка скрытого монтажа под шпаклёвку (на пост)', u: 'шт' }, r => {
      r.q += n;
      r.ids.push(e.id);
    });
  backboxRow((k, init, f) => put(S_, k, init, f), devBackbox(e), n, e.id);
}
