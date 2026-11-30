import { byId } from '../building/walls/walls.js';
import { addEntNoUndo } from '../drafting/modify.js';
import { keyName } from './devices.js';
import { isLight, lightKeyOf } from './wiring.js';
import { CABLES, groupOf, methodZ, plen } from '../routing/engineering-data.js';
import { log } from '../uikit/messages.js';
import { S, ensureLayer, visible } from '../../core/document.js';
import { P, add, dist, dot, mul, nrm, segPt, sub } from '../../core/geom.js';
import { entsSet } from '../../core/model-api.js';

/**
 * blocks/electrical/auto-wiring
 *
 * Wire to a light as soon as it is assigned to a switch key, merged into the existing line of that key.
 */










/* провод к светильнику при назначении клавиши (с объединением в дерево той же клавиши)
         и пересечения коммуникаций: трубы — обводы, кабели — огибают (подъём / опуск) */
export function segX2(a, b, c, d) {
  const r = sub(b, a),
    s = sub(d, c);
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const q = sub(c, a);
  const t = (q.x * s.y - q.y * s.x) / den,
    u = (q.x * r.y - q.y * r.x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, p: add(a, mul(r, t)) };
}
const mdist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function keyWires(dev, key) {
  return S.ents.filter(w => w.type === 'wire' && w.sw && w.sw.dev === dev && String(w.sw.key) === String(key));
}
function wireCrossCount(pts, skip) {
  let n = 0;
  for (const w of S.ents) {
    if (w.type !== 'wire' || skip.has(w.id) || !visible(w)) continue;
    for (let i = 0; i + 1 < w.pts.length; i++)
      for (let j = 0; j + 1 < pts.length; j++) {
        const X = segX2(pts[j], pts[j + 1], w.pts[i], w.pts[i + 1]);
        if (X && X.t > 0.02 && X.t < 0.98 && X.u > 0.02 && X.u < 0.98) n++;
      }
  }
  return n;
}
/* attach light l to the switched line of its key: nearest point of the key's existing tree (switch, lights, any point on their wires) */
export function autoKeyWire(l, quiet) {
  if (!l || !isLight(l) || S.elec.autoKeyWire === false || !l.swk) return null;
  const [ds, key] = String(l.swk).split('|');
  const sw = byId(+ds);
  if (!sw) return null;
  // 1) drop this light's old switched wires that belong to another key (auto-made only) and remember lights fed through them
  const old = S.ents.filter(
    w =>
      w.type === 'wire' &&
      w.sw &&
      (w.from === l.id || w.to === l.id) &&
      !(w.sw.dev === sw.id && String(w.sw.key) === key)
  );
  const orphans = [];
  for (const w of old) {
    const o = byId(w.from === l.id ? w.to : w.from);
    if (o && isLight(o) && !o.swk) o.swk = w.sw.dev + '|' + w.sw.key;
    if (o && isLight(o)) orphans.push(o);
  }
  if (old.length) {
    const rm = new Set(old.map(w => w.id));
    entsSet(S.ents.filter(e => !rm.has(e.id)));
  }
  const tree0 = keyWires(sw.id, key);
  const comp = new Set([sw.id]);
  {
    let ch = true;
    while (ch) {
      ch = false;
      for (const w of tree0) {
        const a = comp.has(w.from),
          b = comp.has(w.to);
        if (a !== b) {
          comp.add(a ? w.to : w.from);
          ch = true;
        }
      }
    }
  }
  const tree = tree0.filter(w => comp.has(w.from) && comp.has(w.to));
  if (comp.has(l.id)) {
    for (const o of orphans) if (o.swk && o !== l) autoKeyWire(o, true);
    return null;
  }
  // 2) nearest attachment point
  let best = { q: sw.p, from: sw.id, c: mdist(sw.p, l.p), seg: null };
  for (const w of tree) {
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const q = segPt(w.pts[i], w.pts[i + 1], l.p);
      const c = mdist(q, l.p);
      if (c < best.c - 1) {
        const atA = dist(q, w.pts[0]) < 30,
          atB = dist(q, w.pts[w.pts.length - 1]) < 30;
        const ends = [w.from, w.to].map(byId);
        const devEnd = atA ? ends[0] : atB ? ends[1] : ends.find(isLight) || ends[0];
        best = {
          q: atA ? w.pts[0] : atB ? w.pts[w.pts.length - 1] : q,
          from: devEnd ? devEnd.id : sw.id,
          c,
          seg: atA || atB ? null : [w.pts[i], w.pts[i + 1]],
          tap: !(atA || atB) ? w.id : null
        };
      }
    }
  }
  for (const o of S.ents) {
    if (o === l || !isLight(o)) continue;
    const a = lightKeyOf(o);
    if (!a || a.dev !== sw.id || String(a.key) !== key) continue;
    if (!comp.has(o.id)) continue;
    const c = mdist(o.p, l.p);
    if (c < best.c - 1) best = { q: o.p, from: o.id, c, seg: null };
  }
  // 3) Manhattan route; first leg perpendicular to the tapped run; fewer crossings with other lines
  const q = best.q,
    b = l.p;
  const opts = [
    [q, P(b.x, q.y), b],
    [q, P(q.x, b.y), b]
  ].map(pts => pts.filter((p, i, arr) => i === 0 || dist(p, arr[i - 1]) > 1));
  const same = new Set(tree.map(w => w.id));
  const score = pts => {
    let s = wireCrossCount(pts, same) * 10;
    if (best.seg && pts.length > 1) {
      const d0 = nrm(sub(pts[1], pts[0])),
        ds_ = nrm(sub(best.seg[1], best.seg[0]));
      if (Math.abs(dot(d0, ds_)) > 0.9) s += 5;
    }
    return s;
  };
  const pts = opts.sort((x, y) => score(x) - score(y))[0];
  const g = l.group ?? (tree[0] && tree[0].group) ?? sw.group ?? 1;
  if (l.group == null) l.group = g;
  const cab = groupOf(g).cable || CABLES[1];
  const w = addEntNoUndo({
    type: 'wire',
    pts,
    group: g,
    cable: cab,
    method: 'ceil',
    z: methodZ('ceil'),
    from: best.from,
    to: l.id,
    sw: { dev: sw.id, key },
    auto: true,
    tap: best.tap || undefined,
    layer: ensureLayer('Электрика')
  });
  for (const o of orphans) if (o.swk && o !== l) autoKeyWire(o, true);
  if (!quiet)
    log(
      `Провод к светильнику №${l.id} проложен от ${best.tap ? 'ответвления линии №' + best.tap : best.from === sw.id ? 'выключателя №' + sw.id : 'светильника №' + best.from} (${keyName(sw, key)}), ${(plen(pts) / 1000).toFixed(2)} м по потолку.`
    );
  return w;
}
export function unKeyWire(l) {
  const old = S.ents.filter(w => w.type === 'wire' && w.auto && w.sw && (w.from === l.id || w.to === l.id));
  if (!old.length) return;
  const orph = [];
  for (const w of old) {
    const o = byId(w.from === l.id ? w.to : w.from);
    if (o && isLight(o) && o !== l) {
      if (!o.swk) o.swk = w.sw.dev + '|' + w.sw.key;
      orph.push(o);
    }
  }
  const rm = new Set(old.map(w => w.id));
  entsSet(S.ents.filter(e => !rm.has(e.id)));
  for (const o of orph) autoKeyWire(o, true);
}

