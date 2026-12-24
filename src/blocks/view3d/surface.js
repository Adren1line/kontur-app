/**
 * view3d/surface.js
 *
 * Materials of the surfaces with a texture: procedural pictures drawn on a canvas (no files, cached by key, light), the finish
 * (matt / semi-matt / gloss — roughness and the reflection of a simple environment map), an own picture of a tile from the
 * store of pictures of the project (S.x.pics). The descriptor and the UV are in core/surface.js; the meshes carry them (MB.surf).
 */
import { uiHooks } from '../../core/document.js';
import { meshState } from '../../core/mesh.js';
import { PRINT_INK, PRINT_NARROW, surfHash, surfSpec } from '../../core/surface.js';

/** Caches: textures by the key of the picture, materials by colour + surface, the environment map (one). */
export const SURF = { tex: new Map(), mats: new Map(), env: null, redraw: null };

/** Seeded random generator (mulberry32): the same key gives the same picture. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Grey `rgb(v,v,v)` of a level 0…255. */
const g8 = v => {
  v = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${v},${v},${v})`;
};
/** Grain: n random dots of grey around `base` on the canvas (wrapping at the edges: the picture tiles without a seam). */
function grain(ctx, W, H, R, n, base, amp, size) {
  for (let i = 0; i < n; i++) {
    const x = R() * W,
      y = R() * H,
      s = size * (0.5 + R());
    ctx.fillStyle = g8(base + (R() - 0.5) * 2 * amp);
    for (const dx of [0, x > W - s ? -W : 0])
      for (const dy of [0, y > H - s ? -H : 0]) ctx.fillRect(x + dx, y + dy, s, s);
  }
}
/**
 * Draws the picture of a kind (a neutral light picture: it is multiplied by the colour of the material).
 * @param {string} k kind (core/surface SURF_KINDS)
 * @param {object} ctx 2D context
 * @param {number} W width px
 * @param {number} H height px
 * @param {object} o { per:[mm,mm], lab, dir, seed }
 */
function drawSurf(k, ctx, W, H, o) {
  const R = rng(o.seed);
  if (k === 'screws') {
    // a transparent strip with one screw head per period (a dark disc with a lighter rim)
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgb(160,164,168)';
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.46, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = 'rgb(88,92,98)';
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.34, 0, 6.3);
    ctx.fill();
    return;
  }
  if (k === 'print') {
    // the marks of the print in mm, y down: ['s', w, h] — the first — the size of the face, ['f', x, y, w, h, colour] a field, ['l', width, x, y, …] a line, ['r', width, x, y, w, h] a frame,
    // ['t', x, y, size, text, bold, anchor 0 / .5 / 1, colour] a narrow text on its base line
    ctx.fillStyle = g8(255);
    ctx.fillRect(0, 0, W, H);
    const L = JSON.parse(o.lab);
    // the size of the face in the frame of its model (the model is stretched to its place, the picture goes with it)
    ctx.setTransform(W / L[0][1], 0, 0, H / L[0][2], 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const m of L) {
      ctx.strokeStyle = PRINT_INK;
      if (m[0] === 'f') {
        ctx.fillStyle = m[5];
        ctx.fillRect(m[1], m[2], m[3], m[4]);
      } else if (m[0] === 'r') {
        ctx.lineWidth = m[1];
        ctx.strokeRect(m[2], m[3], m[4], m[5]);
      } else if (m[0] === 'l' || m[0] === 'L') {
        if (m[0] === 'L') ctx.strokeStyle = '#dfe2e4'; // light on a dark body
        ctx.lineWidth = m[1];
        ctx.beginPath();
        for (let i = 2; i < m.length; i += 2) ctx.lineTo(m[i], m[i + 1]);
        ctx.stroke();
      } else if (m[0] === 't') {
        // the font in tens of mm: a size below 1 px is not taken by the canvas
        ctx.save();
        ctx.translate(m[1], m[2]);
        ctx.scale((m[3] / 10) * PRINT_NARROW, m[3] / 10);
        ctx.font = `${m[5] ? 700 : 500} 14px Arial, Helvetica, sans-serif`;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = m[6] === 0.5 ? 'center' : m[6] ? 'right' : 'left';
        ctx.fillStyle = m[7] || PRINT_INK;
        ctx.fillText(m[4], 0, 0);
        ctx.restore();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  if (k === 'label') {
    // the lines of the text from the top left: the first one large, as wide as the print
    ctx.fillStyle = g8(255);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgb(44,48,54)';
    ctx.textBaseline = 'top';
    let y = H * 0.06;
    String(o.lab)
      .split('|')
      .forEach((t, i) => {
        let f = Math.min(W / 3.6, H * 0.34) * (i ? 0.7 : 1);
        ctx.font = `${i ? 500 : 700} ${f}px sans-serif`;
        const w = ctx.measureText(t).width;
        if (w > W * 0.92) ctx.font = `${i ? 500 : 700} ${(f *= (W * 0.92) / w)}px sans-serif`;
        ctx.fillText(t, W * 0.04, y);
        y += f * 1.25;
      });
    return;
  }
  ctx.fillStyle = g8(k === 'tape' ? 245 : 235);
  ctx.fillRect(0, 0, W, H);
  if (k === 'plaster' || k === 'plain') {
    grain(ctx, W, H, R, (W * H) / 3, 226, 26, 1.6);
    grain(ctx, W, H, R, (W * H) / 40, 200, 30, 3);
  } else if (k === 'veneer') {
    // the grain runs along v (down the picture); lines of different density and darkness
    for (let x = 0; x < W; x += 0.7) {
      const t = Math.sin(x * 0.11 + R() * 0.4) * 0.5 + Math.sin(x * 0.037) * 0.5;
      ctx.fillStyle = g8(232 - 22 * Math.abs(t) - R() * 18);
      ctx.fillRect(x, 0, 0.9, H);
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = g8(185 + R() * 30);
      ctx.fillRect(R() * W, R() * H, 0.8, 8 + R() * 30);
    }
  } else if (k === 'wood') {
    // the grain runs along u (across the picture); the plank is shifted per piece by the UV origin
    for (let y = 0; y < H; y += 0.6) {
      const t = Math.sin(y * 0.5 + R()) * 0.5 + Math.sin(y * 0.13) * 0.5;
      ctx.fillStyle = g8(236 - 26 * Math.abs(t) - R() * 22);
      ctx.fillRect(0, y, W, 0.8);
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = g8(170 + R() * 30);
      const y = R() * H;
      ctx.fillRect(R() * W, y, 6 + R() * 30, 1);
    }
  } else if (k === 'tile') {
    grain(ctx, W, H, R, (W * H) / 6, 236, 5, 1.4);
    grain(ctx, W, H, R, (W * H) / 120, 226, 7, 2.4);
  } else if (k === 'concrete') {
    grain(ctx, W, H, R, (W * H) / 5, 222, 22, 1.5);
    // pores: small dark spots; a seam of the pour at the edge of the period
    for (let i = 0; i < (W * H) / 220; i++) {
      ctx.fillStyle = g8(150 + R() * 40);
      const s = 0.6 + R() * 1.2;
      ctx.beginPath();
      ctx.arc(R() * W, R() * H, s, 0, 6.3);
      ctx.fill();
    }
    ctx.fillStyle = g8(150);
    ctx.fillRect(0, 0, W, 1);
    ctx.fillRect(0, 0, 1, H);
  } else if (k === 'block') {
    grain(ctx, W, H, R, (W * H) / 4, 220, 26, 1.8);
    for (let i = 0; i < (W * H) / 160; i++) {
      ctx.fillStyle = g8(175 + R() * 35);
      ctx.beginPath();
      ctx.arc(R() * W, R() * H, 0.7 + R() * 1.8, 0, 6.3);
      ctx.fill();
    }
  } else if (k === 'brick') {
    // 2 courses × 2 bricks (250 + 10 joint, 65 + 10): the second course shifted by half a brick; the mortar is light
    const jx = (W * 10) / o.per[0],
      jy = (H * 10) / o.per[1];
    ctx.fillStyle = g8(200);
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < 2; r++) {
      const y0 = (r * H) / 2,
        off = r ? W / 4 : 0;
      for (let c = -1; c < 3; c++) {
        const x0 = off + (c * W) / 2;
        const v = 218 + (R() - 0.5) * 34;
        ctx.fillStyle = g8(v);
        ctx.fillRect(x0 + jx / 2, y0 + jy / 2, W / 2 - jx, H / 2 - jy);
        grain(ctx, W, H, R, 6, v, 14, 1.5);
      }
    }
  } else if (k === 'gkl') {
    // the sheet 1200 wide (u 0…1): a cardboard face with fibres, edges (tapered edge), a faint printed mark along the length
    ctx.fillStyle = g8(238);
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 5; i++) {
      ctx.fillStyle = g8(228 + R() * 14);
      ctx.fillRect(R() * W, R() * H, 1 + R() * 3, 0.6);
    }
    ctx.fillStyle = g8(212);
    ctx.fillRect(0, 0, 2, H);
    ctx.fillRect(W - 2, 0, 2, H);
    ctx.fillStyle = g8(226);
    ctx.fillRect(2, 0, 3, H);
    ctx.fillRect(W - 5, 0, 3, H);
    if (o.lab) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = g8(176);
      ctx.font = `${Math.round(H * 0.16)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.lab, 0, 0);
      ctx.restore();
    }
  } else if (k === 'tape') {
    // fibreglass mesh (serpyanka): a net of threads on the putty
    ctx.fillStyle = g8(236);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = g8(255);
    ctx.fillRect(0, 0, W, 3);
    ctx.fillRect(0, 0, 3, H);
    ctx.fillStyle = g8(205);
    ctx.fillRect(0, H - 1, W, 1);
    ctx.fillRect(W - 1, 0, 1, H);
  }
}
/** The environment of the reflections: a light room (a bright «window» band, a dark floor), drawn once. */
function envMap() {
  if (SURF.env || typeof document === 'undefined') return SURF.env;
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, '#f4f7fb');
    gr.addColorStop(0.5, '#dfe5ea');
    gr.addColorStop(0.52, '#8c8a86');
    gr.addColorStop(1, '#4a4844');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#ffffff';
    for (const wx of [8, 52, 96]) x.fillRect(wx, 14, 22, 16);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    SURF.env = t;
  } catch (err) {
    SURF.env = null;
  }
  return SURF.env;
}
/** Sets a texture to repeat, filtered and decoded as sRGB. */
function texSetup(t, lite) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = lite ? 1 : 4;
  return t;
}
/**
 * The texture of a spec: procedural (cached by `spec.tex`); an own picture of the project is read through `uiHooks.picGet`
 * (the store of the pictures of the sheets) and replaces the canvas when it is loaded.
 * @returns {object|null} THREE.Texture or null (no canvas)
 */
function surfTexture(d, spec) {
  if (SURF.tex.has(spec.tex)) return SURF.tex.get(spec.tex);
  let tex = null;
  try {
    const wide = spec.per[0] >= spec.per[1],
      r = Math.min(spec.per[0], spec.per[1]) / Math.max(spec.per[0], spec.per[1]);
    const cw = wide ? spec.px : Math.max(16, Math.round(spec.px * r)),
      ch = wide ? Math.max(16, Math.round(spec.px * r)) : spec.px;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    drawSurf(d.k, ctx, cw, ch, { per: spec.per, lab: d.lab, dir: d.dir, seed: surfHash(spec.tex) });
    tex = texSetup(new THREE.CanvasTexture(c), meshState.lite);
    const pic = d.pic && uiHooks.picGet ? uiHooks.picGet(d.pic) : null;
    if (pic && typeof Image !== 'undefined') {
      const im = new Image();
      im.onload = () => {
        tex.image = im;
        tex.needsUpdate = true;
        if (SURF.redraw) SURF.redraw();
      };
      im.src = pic.image;
    }
  } catch (err) {
    tex = null;
  }
  SURF.tex.set(spec.tex, tex);
  return tex;
}
/**
 * The material of a mesh with a surface: colour × texture, roughness and reflection by the finish (cached). An own picture
 * of a tile is shown in its own colours (the tint is white).
 * @param {number[]} rgb colour 0..1
 * @param {number} op opacity
 * @param {object} d descriptor (core/surface surfDesc)
 * @param {Function} base creates the plain material for the colour (matFor of scene.js)
 * @returns {object} THREE.MeshStandardMaterial
 */
export function surfMat(rgb, op, d, base) {
  const spec = surfSpec(d, meshState.lite);
  const k = rgb.map(v => v.toFixed(3)).join(',') + '|' + op + '|' + spec.key;
  if (SURF.mats.has(k)) return SURF.mats.get(k);
  const src = base(d.pic ? [1, 1, 1] : rgb, op);
  const m = src.clone();
  m.userData = { ...src.userData, rgb, surf: spec.key };
  m.roughness = spec.rough;
  if (spec.alpha) {
    m.alphaTest = 0.5;
    m.transparent = false;
    m.polygonOffsetFactor = -1;
  }
  if (spec.lit) {
    // its own light: the colour as it is in any light of the scene
    m.emissive = m.color.clone();
    m.color.multiplyScalar(0.12);
    m.emissiveIntensity = 0.95;
  }
  const tex = spec.flat ? null : surfTexture(d, spec);
  if (tex) {
    m.map = tex;
    if (spec.bump && !d.pic) {
      m.bumpMap = tex;
      m.bumpScale = spec.bump;
    }
  }
  if (spec.env) {
    const e = envMap();
    if (e) {
      m.envMap = e;
      m.envMapIntensity = spec.env;
    }
  }
  m.needsUpdate = true;
  const s = m.clone();
  s.emissive = new THREE.Color(0x2b5cd6);
  s.emissiveIntensity = 0.55;
  m.userData.selMat = s;
  SURF.mats.set(k, m);
  return m;
}
