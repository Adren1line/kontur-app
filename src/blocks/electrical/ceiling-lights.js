/**
 * blocks/electrical/ceiling-lights
 *
 * Lights in ceilings: cut-outs, profile collisions, stretch-ceiling platforms and reinforcement.
 */
import { S, view } from '../../core/document.js';
import { TAU, ctx } from '../../core/env.js';
import { P, add, inPoly, mul, nrm, sub } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { themeState } from '../../ui/theme.js';
import { ceilLayout, ceilTh, offsetPolyline } from '../building/index.js';
import { DEVK } from '../routing/index.js';
import { hexA, pathPoly, w2s } from '../view2d/index.js';
import { groupAddMesh, meshGroup } from '../view3d/index.js';
import { ceilKindAt, lcOf } from './lights.js';
import { pendBox } from './pendants.js';
import { SPOT_MODELS, spotCutHits, spotHoleR, spotSeat } from './spot-models.js';
import { trackChecks, trackPath, trackSize } from './tracks.js';

/* свет ↔ потолок: раскладка профиля ГКЛ на плане, споты не должны попадать на профиль (иначе обрамление),
   закладные под споты/люстры/трек в натяжном потолке, ниша встроенного трека в ГКЛ — в 3D, плане и спецификации */
const RECESSED = new Set(['lspot', 'lspotG', 'lspotH']);
function ceilLights(c) {
  return S.ents.filter(
    d =>
      d.type === 'dev' &&
      DEVK[d.kind] &&
      DEVK[d.kind].f === 'light' &&
      DEVK[d.kind].mount === 'ceil' &&
      inPoly(d.p, c.pts)
  );
}
function ceilTracks(c) {
  return S.ents.filter(t => t.type === 'track' && t.pts.some(p => inPoly(p, c.pts)));
}
/** The holes of the recessed spots of a plasterboard ceiling: [{ p, r }] — the place and the radius with the clearance of the hole (the layout of the frame goes by them). */
export function ceilSpotZones(e) {
  return ceilLights(e)
    .filter(d => RECESSED.has(d.kind))
    .map(d => ({ p: d.p, r: spotCut(d) / 2 }));
}
function spotCut(d) {
  const c = lcOf(d);
  return +(c.cut || c.dia || 80);
}
// which GKL profiles does a recessed spot hit?
export function spotHits(c, d) {
  if (c.kind !== 'gkl' || !RECESSED.has(d.kind)) return [];
  return spotCutHits(c, d, spotCut(d));
}
/**
 * The clamps of a recessed spot against the profiles of its plasterboard ceiling: the seat of the spot (spot-models.js spotSeat) when the hole itself is
 * clear of the profiles or framed; `clash` — no turn of the spot lays its clamps free. null for a spot without clamps or outside a plasterboard ceiling.
 */
function spotClamps(c, d) {
  if (c.kind !== 'gkl' || d.kind !== 'lspot') return null;
  return spotSeat(d, lcOf(d));
}
/** The round holes the spots drawn by a model make in a ceiling: [{ p, r }] (the sheet and the film are really cut: the reflector is seen in the depth). */
export function ceilSpotCuts(e) {
  const out = [];
  for (const d of ceilLights(e)) {
    if (!SPOT_MODELS[d.kind]) continue;
    const r = spotHoleR(d, lcOf(d));
    if (r > 0) out.push({ p: d.p, r });
  }
  return out;
}
function ceilExtras(c, mb) {
  const z = c.z;
  const th = c.kind === 'gkl' ? ceilTh(c) : 2;
  const lights = ceilLights(c);
  const top = z + (c.gap || 100);
  for (const d of lights) {
    const k = d.kind;
    const cut = spotCut(d);
    if (c.kind === 'gkl' && RECESSED.has(k)) {
      // the sheets of the detailed ceiling are whole boxes: the hole is shown by a dark disc under the sheet
      mb.tag('Отверстия под споты (вырез в ГКЛ)');
      mb.cyl(d.p.x, d.p.y, z - 0.6, z - 0.2, cut / 2, '#1f2327', 28);
    }
    if (c.kind === 'stretch') {
      // the hidden spot is a housing fixed to the slab by its own brackets (the model): no platform is drawn for it
      if ((RECESSED.has(k) || k === 'lspotS') && k !== 'lspotH') {
        mb.tag('Закладная платформа под светильник');
        const s = cut / 2 + 35;
        if (k === 'lspot') {
          // the platform with a square opening for the body of the spot
          const h = cut / 2 + 1;
          mb.box(d.p.x - s, d.p.y - s, z + 1, d.p.x - h, d.p.y + s, z + 13, '#c9a46a');
          mb.box(d.p.x + h, d.p.y - s, z + 1, d.p.x + s, d.p.y + s, z + 13, '#c9a46a');
          mb.box(d.p.x - h, d.p.y - s, z + 1, d.p.x + h, d.p.y - h, z + 13, '#c9a46a');
          mb.box(d.p.x - h, d.p.y + h, z + 1, d.p.x + h, d.p.y + s, z + 13, '#c9a46a');
        } else mb.box(d.p.x - s, d.p.y - s, z + 1, d.p.x + s, d.p.y + s, z + 13, '#c9a46a');
        if (k === 'lspotG') {
          mb.tag('Термокольцо');
          mb.cyl(d.p.x, d.p.y, z - 0.5, z + 1, cut / 2 + 6, '#d6d3cc', 24);
        }
        mb.tag('Подвесы закладной (прямые)');
        for (const sx of [-1, 1])
          mb.box(
            d.p.x + sx * (s - 15) - 15,
            d.p.y - 15,
            z + 13,
            d.p.x + sx * (s - 15) + 15,
            d.p.y + 15,
            top,
            '#9aa1a9'
          );
      }
      if (k === 'lpendL') {
        // linear pendant: a board along the whole fixture, from the feed end to the other hanger
        const lc = d.lc || {},
          Lh = (+lc.L || 1200) - 180,
          ms = lc.side === 'R' ? -1 : 1,
          ca = Math.cos(d.rot || 0),
          sa = Math.sin(d.rot || 0);
        const A = [d.p.x - ca * ms * 120, d.p.y - sa * ms * 120],
          B = [d.p.x + ca * ms * (Lh + 120), d.p.y + sa * ms * (Lh + 120)];
        mb.tag('Закладная под линейный подвес (фанера 18 мм на брусе)');
        mb.obox([A[0], A[1], z + 11], [B[0], B[1], z + 11], 200, 18, '#c9a46a');
        mb.obox([A[0], A[1], (z + 20 + top) / 2], [B[0], B[1], (z + 20 + top) / 2], 50, top - z - 20, '#b88a5a');
      } else if (pendBox(d)) {
        // a wide new-model fixture (a row, a cluster, a ring): the board covers its whole outline
        const b = pendBox(d),
          ca = Math.cos(d.rot || 0),
          sa = Math.sin(d.rot || 0),
          w = (x, y) => [d.p.x + x * ca - y * sa, d.p.y + x * sa + y * ca];
        const A = w(b[0] - 40, (b[2] + b[3]) / 2),
          B = w(b[1] + 40, (b[2] + b[3]) / 2);
        mb.tag('Закладная под подвесной светильник (фанера 18 мм на брусе)');
        mb.obox([A[0], A[1], z + 11], [B[0], B[1], z + 11], b[3] - b[2] + 80, 18, '#c9a46a');
        mb.obox([A[0], A[1], (z + 20 + top) / 2], [B[0], B[1], (z + 20 + top) / 2], 50, top - z - 20, '#b88a5a');
        mb.tag('Крюк / монтажная планка');
        mb.cyl(d.p.x, d.p.y, z - 2, z + 20, 6, '#7d848c', 10);
      } else if (k === 'lchand' || k === 'lpend' || k === 'lring' || k === 'lsurf') {
        mb.tag('Закладная под люстру/подвес (фанера 18 мм на брусе)');
        mb.box(d.p.x - 180, d.p.y - 180, z + 2, d.p.x + 180, d.p.y + 180, z + 20, '#c9a46a');
        mb.box(d.p.x - 180, d.p.y - 25, z + 20, d.p.x + 180, d.p.y + 25, top, '#b88a5a');
        mb.tag('Крюк / монтажная планка');
        mb.cyl(d.p.x, d.p.y, z - 2, z + 20, 6, '#7d848c', 10);
      }
    }
  }
  for (const t of ceilTracks(c)) {
    const { W: W_, H: H_, FL } = trackSize(t);
    const T = trackPath(t);
    for (const s of T.segs) {
      const u = nrm(sub(s.b, s.a)),
        n = P(-u.y, u.x);
      if (c.kind === 'gkl' && t.mount === 'recessed') {
        mb.tag('Обрамление ниши трека: ПП 60/27 по двум сторонам');
        for (const sd of [-1, 1]) {
          const a = add(s.a, mul(n, sd * (FL / 2 + 30))),
            b = add(s.b, mul(n, sd * (FL / 2 + 30)));
          mb.obox([a.x, a.y, z + th + 13.5], [b.x, b.y, z + th + 13.5], 60, 27, '#d9a441');
        }
        mb.tag('Вырез в ГКЛ под трек');
        mb.obox([s.a.x, s.a.y, z - 0.4], [s.b.x, s.b.y, z - 0.4], W_ + 2, 0.6, '#1f2327');
      }
      if (c.kind === 'stretch' && t.mount === 'recessed') {
        mb.tag('Профиль-закладная под встроенный трек (натяжной потолок)');
        for (const sd of [-1, 1]) {
          const a = add(s.a, mul(n, sd * (W_ / 2 + 12))),
            b = add(s.b, mul(n, sd * (W_ / 2 + 12)));
          mb.obox([a.x, a.y, z + H_ / 2], [b.x, b.y, z + H_ / 2], 20, H_ + 10, '#b9c0c8');
        }
      }
      if (c.kind === 'stretch' && t.mount !== 'recessed') {
        mb.tag('Усиление под накладной трек: брус 40×50 на подвесах');
        mb.obox([s.a.x, s.a.y, z + 27], [s.b.x, s.b.y, z + 27], 40, 50, '#c9a46a');
        const k = Math.max(1, Math.ceil(s.L / 600));
        for (let i = 0; i <= k; i++) {
          const q = add(s.a, mul(u, (s.L * i) / k));
          mb.box(q.x - 15, q.y - 15, z + 52, q.x + 15, q.y + 15, top, '#9aa1a9');
        }
      }
    }
  }
}
/** Exploded / parts view of a ceiling: profile frame, platforms and reinforcement for the lights (added to XT.ceil.parts3). */
export function addCeilLightParts(e, g) {
  try {
    const mb = MB();
    ceilExtras(e, mb);
    const ms = mb.meshes();
    if (ms.length) groupAddMesh(g, meshGroup(ms, { edges: true }));
  } catch (err) {
    console.error(err);
  }
}
/** Cut-outs for recessed spots in a GKL ceiling (added to XT.ceil.build3). */
export function addCeilSpotHoles(e, g) {
  const mb = MB();
  for (const d of ceilLights(e)) {
    // the spots drawn by a model cut a real hole in the ceiling (ceilSpotCuts); the plaster light keeps the dark disc
    if (e.kind === 'gkl' && RECESSED.has(d.kind) && !SPOT_MODELS[d.kind]) {
      mb.tag('Отверстие под спот');
      mb.cyl(d.p.x, d.p.y, e.z - 0.6, e.z - 0.2, spotCut(d) / 2, '#1f2327', 24);
    }
  }
  const ms = mb.meshes();
  if (ms.length) groupAddMesh(g, meshGroup(ms, {}));
}
/** 3D cache key part: lights and tracks in the ceiling. */
export function ceilLightsKey(e) {
  return [
    ceilLights(e).map(d => [
      d.kind,
      d.p,
      lcOf(d).cut || 0,
      pendBox(d),
      SPOT_MODELS[d.kind] ? spotHoleR(d, lcOf(d)) : 0
    ]),
    ceilTracks(e).map(t => [t.pts, t.mount, t.kind])
  ];
}
// plan: profile layout of the GKL ceiling (when the ceiling or a light in it is selected, or always with UI.ceilFrame), spot collisions, stretch platforms
/** Plan overlay: GKL profile layout, spot collisions with profiles, stretch-ceiling platforms (called from XT.ceil.draw). */
export function drawCeilLightsOverlay(e, o) {
  const lights = ceilLights(e);
  const selIn = lights.some(d => S.sel.has(d.id)) || ceilTracks(e).some(t => S.sel.has(t.id));
  if (!(o.sel || selIn || themeState.UI.ceilFrame)) return;
  ctx.save();
  if (e.kind === 'gkl') {
    const r = ceilLayout(e);
    ctx.strokeStyle = hexA('#d9a441', 0.75);
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (const [a, b] of r.base) {
      pathPoly([r.R.back(a), r.R.back(b)], false);
      ctx.stroke();
    }
    ctx.strokeStyle = hexA('#a7afb8', 0.6);
    ctx.setLineDash([6, 4]);
    for (const [a, b] of r.bear) {
      pathPoly([r.R.back(a), r.R.back(b)], false);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = hexA('#3f9d5a', 0.9);
    for (const [a, b] of r.lint) {
      pathPoly([r.R.back(a), r.R.back(b)], false);
      ctx.stroke();
    }
    ctx.fillStyle = hexA('#a7afb8', 0.8);
    for (const h of r.hang) {
      const s = w2s(r.R.back(h));
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    for (const d of lights) {
      const hits = spotHits(e, d);
      // the clamps of a recessed spot as they lie on the sheet (the spot is turned clear of the profiles); red — no turn frees them
      const seat = spotClamps(e, d);
      if (seat) {
        ctx.strokeStyle = seat.clash ? '#ef5f5f' : hexA('#6f7883', 0.9);
        ctx.lineWidth = 2;
        for (const [ang, r0, r1] of seat.arms) {
          const a = ang + (d.rot || 0);
          pathPoly(
            [
              P(d.p.x + Math.cos(a) * r0, d.p.y + Math.sin(a) * r0),
              P(d.p.x + Math.cos(a) * r1, d.p.y + Math.sin(a) * r1)
            ],
            false
          );
          ctx.stroke();
        }
      }
      if (!hits.length && !(seat && seat.clash)) continue;
      const s = w2s(d.p);
      ctx.strokeStyle = '#ef5f5f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(5, (spotCut(d) / 2) * view.k + 3), 0, TAU);
      ctx.stroke();
    }
  } else if (e.kind === 'stretch') {
    ctx.strokeStyle = hexA('#c9a46a', 0.9);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    for (const d of lights) {
      const s = RECESSED.has(d.kind) || d.kind === 'lspotS' ? spotCut(d) / 2 + 35 : 180;
      pathPoly([P(d.p.x - s, d.p.y - s), P(d.p.x + s, d.p.y - s), P(d.p.x + s, d.p.y + s), P(d.p.x - s, d.p.y + s)]);
      ctx.stroke();
    }
    for (const t of ceilTracks(e))
      if (t.mount !== 'recessed') {
        for (const sd of [-20, 20]) {
          pathPoly(offsetPolyline(t.pts, sd), false);
          ctx.stroke();
        }
      }
    ctx.setLineDash([]);
  }
  ctx.restore();
}
const HIT_NAME = { base: 'основной', bear: 'несущий', lint: 'соседний (перемычка)' };
/** The buttons of the remark «the spot is on a profile»: the ways of the ceiling that really free this spot. */
function spotWays(c, d) {
  return [
    ['grid', 'Сдвинуть раскладку профилей', 'Профили этого потолка обойдут все споты, шаг не станет больше заданного'],
    ['frame', 'Сделать обрамление', 'Профиль вырезается у спота, концы держат перемычки на крабах']
  ]
    .filter(([k]) => !spotCutHits({ ...c, id: `${c.id}:${k}`, spf: k }, d, spotCut(d)).length)
    .map(([k, l, t]) => ({
      l,
      t,
      run: () => {
        pushUndo();
        c.spf = k;
        changed();
      }
    }));
}
/** The remarks about the lights in the ceilings: a hole on a profile, a clamp on a profile, a light without its ceiling, the tracks. */
export function lightCeilIssues(add_) {
  for (const c of query('ceil')) {
    for (const d of ceilLights(c)) {
      const h = spotHits(c, d);
      if (h.length)
        add_(
          d,
          'warn',
          `Спот попадает на ${h.map(x => HIT_NAME[x.kind]).join(' и ')} профиль ГКЛ-потолка — сдвиньте или сделайте обрамление (вырез профиля + перемычки).`,
          d.p,
          c.spf ? [] : spotWays(c, d)
        );
      const seat = spotClamps(c, d);
      if (seat && seat.clash)
        add_(
          d,
          'warn',
          `Пружинным лапкам спота мешает профиль ПП: лапка выходит на ${Math.round(seat.reach)} мм от оси спота и при любом повороте ложится на профиль${h.length ? ' или перемычку обрамления' : ''} — сдвиньте спот.`,
          d.p
        );
      if (c.kind === 'gkl' && d.kind === 'lspotH')
        add_(d, 'info', 'Скрытый спот предназначен для натяжного потолка; в ГКЛ — гипсовый или встраиваемый.', d.p);
      if (RECESSED.has(d.kind) && (c.gap || 0) < 80)
        add_(d, 'warn', `Над потолком ${c.gap || 0} мм — корпус спота ~70 мм + запас 10.`, d.p);
    }
  }
  for (const d of S.ents)
    if (d.type === 'dev' && RECESSED.has(d.kind) && !ceilKindAt(d.p))
      add_(d, 'warn', 'Встраиваемый светильник без подвесного/натяжного потолка — уточните тип (накладной?).', d.p);
  for (const t of S.ents)
    if (t.type === 'track') for (const [l, m] of trackChecks(t)) if (l !== 'info') add_(t, l, m, t.pts[0]);
}
