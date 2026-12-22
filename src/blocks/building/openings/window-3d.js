/**
 * blocks/building/openings/window-3d.js
 *
 * The 3D model of a window (XT.window.build3): the frame, the mullions and the transom, the sashes with the handles, hinges and insect screens, the glass
 * units with the glazing bars, the sill, the drip and the reveals — from the model of windows.js and the shaped parts of window-parts.js. An arched window
 * (M.arch) is built along its outline: the ring of the frame, the fields, the sashes and the reveals go by the curve. A curtain wall — buildAlu3.
 */
import { MB } from '../../../core/mesh.js';
import { meshGroup } from '../../view3d/index.js';
import { buildAlu3 } from './curtain-walls.js';
import { muntMesh, platePoly } from './glazing-bars.js';
import { apexXZ, insetXZ, sideXZ, topAtXZ } from './opening-outline.js';
import {
  profileRing,
  winBar,
  winDrip,
  winFixedBead,
  winFrameRing,
  winHandle,
  winHinges,
  winSashRing,
  winSill
} from './window-parts.js';
import { SILL_M, hingeAtHigh, winBars, winGlassOf, winModel } from './windows.js';

/** The meshes of a window or a curtain wall in the world frame. */
export function buildWin3(e) {
  if (e.cfg && e.cfg.kind === 'alu') return buildAlu3(e);
  const M = winModel(e);
  if (!M) return null;
  const c = M.c,
    z0 = M.I.w.z || 0;
  const P3 = (s, d, z) => {
    const p = M.Wp(s, d);
    return [p.x, p.y, z + z0];
  };
  const mb = MB(P3);
  const { dOut, dIn, x0, x1, z0: fz0, z1: fz1, fw, mw } = M;
  const half = (dOut + dIn) / 2;
  const ring = (a0, a1, b0, b1, w_, da, db, col) => {
    mb.box(a0, da, b0, a1, db, b0 + w_, col);
    mb.box(a0, da, b1 - w_, a1, db, b1, col);
    mb.box(a0, da, b0 + w_, a0 + w_, db, b1 - w_, col);
    mb.box(a1 - w_, da, b0 + w_, a1, db, b1 - w_, col);
  };
  const twoTone = fn => {
    fn(dOut, half, c.colOut);
    fn(half, dIn, c.colIn);
  };
  mb.tag('Рама');
  const A = M.arch;
  winFrameRing(mb, x0, x1, fz0, fz1, fw, dOut, dIn, c.colOut, c.colIn, A && A.out);
  if (M.door) {
    const F = M.door;
    mb.tag('Рама балконной двери');
    twoTone((da, db, col) => {
      mb.box(F.fx0, da, F.fz0 + 30, F.fx0 + fw, db, F.fz1, col);
      mb.box(F.fx1 - fw, da, F.fz0 + 30, F.fx1, db, F.fz1, col);
      mb.box(F.fx0 + fw, da, F.fz1 - fw, F.fx1 - fw, db, F.fz1, col);
    });
    mb.tag('Порог');
    mb.box(F.fx0, dOut, F.fz0, F.fx1, dIn, F.fz0 + 30, '#b9bec4');
  }
  mb.tag('Импосты');
  // in an arched window without a transom the mullions end in the arch
  const topAt = A && A.trZ == null ? x => topAtXZ(A.inn, x) : null;
  for (const [a, b] of M.mulls) winBar(mb, a, b, fz0 + fw, M.mainTop, dOut, dIn, c.colOut, c.colIn, true, topAt);
  if (M.tr || (A && A.trZ != null))
    winBar(mb, x0 + fw, x1 - fw, M.mainTop, M.mainTop + mw, dOut, dIn, c.colOut, c.colIn, false);
  const lines = [];
  const gl = M.gl.t;
  for (const s of M.secs) {
    const GL = winGlassOf(s);
    let gx0 = s.x0,
      gx1 = s.x1,
      gz0 = s.z0,
      gz1 = s.z1;
    const bars = winBars(M, s);
    mb.tag('Створки');
    if (s.t !== 'fixed') {
      const o = 8,
        sw_ = s.door ? 95 : 70;
      const a0 = s.x0 - o,
        a1 = s.x1 + o,
        b0 = s.z0 - o,
        b1 = s.z1 + o;
      winSashRing(mb, a0, a1, b0, b1, sw_, dOut, dIn, gl, c.colOut, c.colIn, GL.poly && GL.sash.poly);
      gx0 = a0 + sw_;
      gx1 = a1 - sw_;
      gz0 = b0 + sw_;
      gz1 = b1 - sw_;
      const hi = hingeAtHigh(M, s);
      const fs = hi ? a0 + sw_ / 2 : a1 - sw_ / 2;
      // the straight sides of an arched sash: the hinges, the handle and the marks of the opening stand on them
      const hSide = GL.poly ? sideXZ(GL.sash.poly, hi) : { z0: b0, z1: b1 },
        fSide = GL.poly ? sideXZ(GL.sash.poly, !hi) : { z0: b0, z1: b1 };
      const apex = GL.poly ? apexXZ(GL.sash.poly) : [(a0 + a1) / 2, b1];
      if (s.t === 'tilt') winHandle(mb, apex[0], dIn + 6, apex[1] - sw_ / 2, c.handleCol, true);
      else {
        const hz = s.door ? e.sill + 1050 : (fSide.z0 + fSide.z1) / 2;
        winHandle(mb, fs, dIn + 6, hz, c.handleCol, false);
        if (s.door) {
          // outer pull handle («ракушка») and the balcony latch
          mb.tag('Ручка-ракушка');
          mb.rbox(fs - 14, dOut - 6, hz - 60, fs + 14, dOut + 6, hz + 60, 6, c.handleCol, 3);
          if (c.door && c.door.latch)
            mb.rbox(fs - 10, dIn + 6, b1 - sw_ - 60, fs + 10, dIn + 18, b1 - sw_ - 20, 4, '#c7ccd2', 2);
        }
      }
      if (s.t === 'turn' || s.t === 'tt')
        winHinges(
          mb,
          hi ? a1 - 6 : a0 + 6,
          dIn + 6,
          hSide.z0,
          hSide.z1,
          c.colIn === '#f4f5f3' ? '#eef0ef' : c.colIn,
          s.t === 'tt'
        );
      if (s.t === 'tilt') {
        winHinges(mb, a0 + 40, dIn + 6, b0 - 60, b0 + 40, '#eef0ef', false);
        winHinges(mb, a1 - 40, dIn + 6, b0 - 60, b0 + 40, '#eef0ef', false);
      }
      mb.tag('Створки');
      if (s.door && s.panel === 'half') {
        const pz = gz0 + Math.min(700, (gz1 - gz0) * 0.38);
        mb.tag('Сэндвич-панель');
        mb.box(gx0, half - 12, gz0, gx1, half + 12, pz, c.colIn);
        mb.box(gx0, dIn - 2, pz - 30, gx1, dIn + 4, pz + 30, c.colIn);
        gz0 = pz + 30;
      }
      if (s.net && GL.poly) {
        mb.tag('Москитная сетка');
        const d0 = dOut - 12,
          d1 = dOut - 2;
        const sec = [
          [0, d0],
          [16, d0],
          [16, d1],
          [0, d1]
        ];
        profileRing(mb, 0, 0, 0, 0, sec, '#e9ebec', insetXZ(GL.poly, -20));
        platePoly(mb, GL.poly, dOut - 8, dOut - 7, '#5b6068', 0.45);
      } else if (s.net) {
        mb.tag('Москитная сетка');
        mb.box(gx0 - 20, dOut - 12, gz0 - 20, gx1 + 20, dOut - 2, gz0 - 4, '#e9ebec');
        mb.box(gx0 - 20, dOut - 12, gz1 + 4, gx1 + 20, dOut - 2, gz1 + 20, '#e9ebec');
        mb.box(gx0 - 20, dOut - 12, gz0 - 4, gx0 - 4, dOut - 2, gz1 + 4, '#e9ebec');
        mb.box(gx1 + 4, dOut - 12, gz0 - 4, gx1 + 20, dOut - 2, gz1 + 4, '#e9ebec');
        mb.box(gx0, dOut - 8, gz0, gx1, dOut - 7, gz1, '#5b6068', 0.45);
      }
      const dl = dIn + 7;
      const hingeSide = hi ? gx1 : gx0,
        handleSide = hi ? gx0 : gx1;
      // an arched sash: the mark goes to the ends of the straight sides of the glass
      if (GL.poly) {
        const f = sideXZ(GL.poly, !hi),
          h = sideXZ(GL.poly, hi),
          xm = (gx0 + gx1) / 2;
        if (s.t !== 'tilt')
          lines.push(
            [handleSide, dl, f.z1, hingeSide, dl, (h.z0 + h.z1) / 2],
            [handleSide, dl, f.z0, hingeSide, dl, (h.z0 + h.z1) / 2]
          );
        if (s.t !== 'turn') lines.push([handleSide, dl, f.z1, xm, dl, gz0], [hingeSide, dl, h.z1, xm, dl, gz0]);
      } else if (s.t === 'turn' || s.t === 'tt') {
        lines.push(
          [handleSide, dl, gz1, hingeSide, dl, (gz0 + gz1) / 2],
          [handleSide, dl, gz0, hingeSide, dl, (gz0 + gz1) / 2]
        );
      }
      if (!GL.poly && (s.t === 'tilt' || s.t === 'tt')) {
        lines.push([gx0, dl, gz1, (gx0 + gx1) / 2, dl, gz0], [gx1, dl, gz1, (gx0 + gx1) / 2, dl, gz0]);
      }
    } else {
      mb.tag('Штапик');
      winFixedBead(mb, s.x0, s.x1, s.z0, s.z1, dOut, dIn, gl, c.colIn, s.poly);
    }
    if (bars.length) muntMesh(mb, bars, c.munt, half - gl / 2, half + gl / 2, c.colOut, c.colIn);
    mb.tag('Стеклопакет');
    if (GL.poly) {
      platePoly(mb, GL.poly, half - gl / 2, half + gl / 2, '#a9d6ef', 0.3);
      mb.lod('n');
      mb.tag('Дистанционная рамка');
      const a = half - gl / 2 + 4,
        b = half + gl / 2 - 4;
      const sec = [
        [0, a],
        [9, a],
        [9, b],
        [0, b]
      ];
      profileRing(mb, 0, 0, 0, 0, sec, '#9aa0a6', GL.poly);
      mb.lod('');
      continue;
    }
    mb.box(gx0, half - gl / 2, gz0, gx1, half + gl / 2, gz1, '#a9d6ef', 0.3);
    mb.lod('n');
    // the spacer frame of the double glazing (seen through the glass)
    mb.tag('Дистанционная рамка');
    const sp = 9;
    mb.box(gx0, half - gl / 2 + 4, gz0, gx1, half + gl / 2 - 4, gz0 + sp, '#9aa0a6');
    mb.box(gx0, half - gl / 2 + 4, gz1 - sp, gx1, half + gl / 2 - 4, gz1, '#9aa0a6');
    mb.box(gx0, half - gl / 2 + 4, gz0 + sp, gx0 + sp, half + gl / 2 - 4, gz1 - sp, '#9aa0a6');
    mb.box(gx1 - sp, half - gl / 2 + 4, gz0 + sp, gx1, half + gl / 2 - 4, gz1 - sp, '#9aa0a6');
    mb.lod('');
  }
  // sill and drip only under the window part (a balcony door has a threshold instead)
  const sx0 = M.wx0 > 0 ? M.wx0 : -c.sill.side,
    sx1 = M.wx1 < M.W ? M.wx1 : M.W + c.sill.side;
  if (c.sill.on) {
    const sm = SILL_M[c.sill.mat] || SILL_M.pvc;
    winSill(mb, sx0, sx1, dIn - 20, c.sill.over, fz0, c.sill.th, sm[1], c.sill.mat || 'pvc');
  }
  if (c.drip.on)
    winDrip(
      mb,
      M.wx0 > 0 ? M.wx0 : -20,
      M.wx1 < M.W ? M.wx1 : M.W + 20,
      dOut + 20,
      -M.T - c.drip.over,
      fz0 - c.sill.th,
      c.colOut === '#f4f5f3' ? '#e6e8ea' : c.colOut
    );
  mb.tag('Откосы');
  if (c.slopes !== 'none') {
    const host = M.I.w;
    const inA = (e.flip ? -1 : 1) > 0;
    const f = inA ? host.fa : host.fb;
    const sc = c.slopes === 'plaster' && f && f.k !== 'none' ? f.col : '#f1f2f4';
    const zb = e.sill,
      zt = e.sill + M.H;
    if (A) {
      // the reveals follow the arch; the sill takes the bottom
      const hole = A.hole.map(([x, z]) => [x, z < zb + 0.5 ? zb - 10 : z]);
      const sec = [
        [0, dIn],
        [10, dIn],
        [10, 0],
        [0, 0]
      ];
      profileRing(mb, 0, 0, 0, 0, sec, sc, hole, (p, q) => p[1] < zb && q[1] < zb);
    } else {
      mb.box(0, dIn, zb, 10, 0, zt, sc);
      mb.box(M.W - 10, dIn, zb, M.W, 0, zt, sc);
      mb.box(0, dIn, zt - 10, M.W, 0, zt, sc);
    }
  }
  const g = meshGroup(mb.meshes(), { edges: true });
  if (lines.length && g && g.add) {
    const arr = [];
    for (const L of lines) {
      const a = P3(L[0], L[1], L[2]),
        b = P3(L[3], L[4], L[5]);
      arr.push(...a, ...b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3a3f45 }));
    ls.userData.edge = true;
    g.add(ls);
  }
  return g;
}
