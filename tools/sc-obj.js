#!/usr/bin/env node
/**
 * SolidCraft OBJ → OBJ + MTL for the model intake (docs/MODELS.md).
 * SolidCraft writes one `o <body>` per body and no materials; the intake selects parts by material (`usemtl`).
 * This tool gives every body its own material named after the body (`mat` in model.json = body name),
 * writes `model.mtl` next to the output and the `mtllib model.mtl` line.
 *
 * usage: node tools/sc-obj.js <solidcraft.obj> <out-folder> [--color Body=#rrggbb …]
 *   → <out-folder>/model.obj, <out-folder>/model.mtl
 */
'use strict';
const fs = require('fs');
const path = require('path');

/** Hex colour '#rrggbb' → 'r g b' (0..1) for the MTL Kd line; grey when the value is not a colour. */
function kd(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return '0.7 0.7 0.7';
  return [m[1], m[2], m[3]].map(h => (parseInt(h, 16) / 255).toFixed(3)).join(' ');
}

/** Body name → material name the intake can use (latin letters, digits, _ and -; the rest becomes _). */
function matName(body, used) {
  let n = String(body || 'body').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'body';
  let k = n;
  for (let i = 2; used.has(k); i++) k = n + '_' + i;
  used.add(k);
  return k;
}

/** Converts the text of a SolidCraft OBJ; returns { obj, mtl, mats: [{ body, mat }] }. */
function convert(text, colors = {}) {
  const used = new Set();
  const mats = [];
  const out = ['mtllib model.mtl'];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^(mtllib|usemtl)\s/.test(line)) continue;
    const o = /^[og]\s+(.*)$/.exec(line);
    if (o) {
      const body = o[1].trim();
      cur = matName(body, used);
      mats.push({ body, mat: cur });
      out.push('o ' + body, 'usemtl ' + cur);
      continue;
    }
    if (/^f\s/.test(line) && !cur) {
      cur = matName('body', used);
      mats.push({ body: 'body', mat: cur });
      out.push('usemtl ' + cur);
    }
    out.push(line);
  }
  const mtl = mats.map(m => `newmtl ${m.mat}\nKd ${kd(colors[m.body])}\nKa 0 0 0\nd 1\n`).join('\n');
  return { obj: out.join('\n'), mtl, mats };
}

if (require.main === module) {
  const a = process.argv.slice(2);
  const src = a[0];
  const dir = a[1];
  if (!src || !dir) {
    console.error('usage: node tools/sc-obj.js <solidcraft.obj> <out-folder> [--color Body=#rrggbb …]');
    process.exit(2);
  }
  const colors = {};
  for (let i = 2; i < a.length; i++)
    if (a[i] === '--color' && a[i + 1]) {
      const [b, c] = a[++i].split('=');
      colors[b] = c;
    }
  const r = convert(fs.readFileSync(src, 'utf8'), colors);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'model.obj'), r.obj);
  fs.writeFileSync(path.join(dir, 'model.mtl'), r.mtl);
  for (const m of r.mats) console.log(`${m.body} → ${m.mat}`);
}

module.exports = { convert };
