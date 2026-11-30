import { roomAt, wallsFootprint } from '../building/slabs/floors.js';
import { kw, startCmd } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { AP_COLS, BANDS, COVER, GOOD, SPEED, coverClass, speedClass } from './net-data.js';
import { netDefaults, netPlace, wallSnap } from './net-devices.js';
import { bestAt, sceneSig, wifiScene, wifiSources } from './wifi-model.js';
import { esc } from '../uikit/dom.js';
import { cR, xGroups } from '../uikit/forms.js';
import { log } from '../uikit/messages.js';
import { dirty, drawEnt, pathPoly } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { setView } from '../view3d/build.js';
import { sceneState } from '../view3d/scene.js';
import { ensureLayer, layerOn, view } from '../../core/document.js';
import { areaPickDist, closedSegs } from '../../core/entity-geometry.js';
import { C, TFONT, ctx } from '../../core/env.js';
import { P, dist, fmt, inPoly, polyArea, polyCentroid, segPt } from '../../core/geom.js';
import { tx } from '../../core/history.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';

/**
 * blocks/network/wifi-calc
 *
 * Wi-Fi coverage calculation (type 'wcalc', a zone over a room or the whole floor, like the lighting calculation): a grid of ~250 mm, for every cell the best signal of all the
 * radios on the chosen band at the chosen height (wifi-model.js), a semi-transparent heat map with a legend and the signal classes, the best access point per cell on request.
 * The result is cached by a signature of the inputs (walls, openings, devices, zone parameters), computed in slices (the plan shows what is ready) and never in every frame;
 * wcalcRun() gives the complete answer at once for the panel, the checks and the tests. Entity: { type:'wcalc', pts, band ('2.4'|'5'|'6'), h, step, mode ('rssi'|'ap'|'speed'), show }.
 */
















TN.wcalc = 'Покрытие Wi-Fi';
/** Defaults of a new zone. */
function wcalcDefaults() {
  return { band: '5', h: 1000, step: 250, mode: 'rssi', show: true };
}
/** Band id of a zone ('2.4' | '5' | '6'), 5 GHz when unknown. */
const bandOf = e => (BANDS[e.band] ? String(e.band) : '5');
/** Current time in milliseconds (for the slices of a job). */
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const WCC = new Map();
/** Cache key of a zone: signature of the scene + the zone's own parameters. */
function wcalcKey(e) {
  return sceneSig() + JSON.stringify([e.pts, e.band, e.h, e.step]);
}
/** Starts a calculation job: the cell centres inside the zone and the scene / sources frozen for it. */
function startJob(e, key) {
  const xs = e.pts.map(p => p.x),
    ys = e.pts.map(p => p.y);
  const bb = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const A = Math.abs(polyArea(e.pts)) / 1e6;
  let step = +e.step > 0 ? +e.step : 250;
  step = Math.max(step, Math.sqrt((A * 1e6) / 9000));
  const nx = Math.max(1, Math.round((bb.x1 - bb.x0) / step)),
    ny = Math.max(1, Math.round((bb.y1 - bb.y0) / step));
  const sx = (bb.x1 - bb.x0) / nx,
    sy = (bb.y1 - bb.y0) / ny;
  const cells = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = bb.x0 + (i + 0.5) * sx,
        y = bb.y0 + (j + 0.5) * sy;
      if (inPoly(P(x, y), e.pts)) cells.push([x, y]);
    }
  const band = bandOf(e);
  return {
    key,
    band,
    h: +e.h || 1000,
    step,
    sx,
    sy,
    A,
    cells,
    i: 0,
    pts: [],
    scene: wifiScene(),
    srcs: wifiSources(band).slice()
  };
}
/** Computes cells of a job for `ms` milliseconds (Infinity — all of them); true when the job is done. */
function stepJob(job, ms) {
  const t0 = now();
  while (job.i < job.cells.length) {
    const [x, y] = job.cells[job.i++];
    const r = bestAt(job.scene, job.srcs, job.band, x, y, job.h);
    job.pts.push({
      x,
      y,
      v: r.v,
      k: r.k,
      rep: !!(r.s && r.s.rep),
      sp: r.sp,
      spb: r.spb,
      kb: r.kb,
      repb: r.kb >= 0 && !!job.srcs[r.kb].rep
    });
    if ((job.i & 15) === 0 && now() - t0 > ms) return job.i >= job.cells.length;
  }
  return true;
}
/** The finished result of a job: cells, signal classes, average / worst / best level and the sources. */
function finishJob(job) {
  const n = job.pts.length || 1;
  const cls = [0, 0, 0, 0, 0],
    scls = [0, 0, 0, 0, 0];
  let sum = 0,
    spSum = 0,
    min = 0,
    max = -200,
    rep = 0;
  job.pts.forEach((q, i) => {
    cls[coverClass(q.v)]++;
    scls[speedClass(q.spb)]++;
    spSum += q.spb;
    sum += q.v;
    if (!i || q.v < min) min = q.v;
    if (q.v > max) max = q.v;
    if (q.rep) rep++;
  });
  return {
    pts: job.pts,
    sx: job.sx,
    sy: job.sy,
    step: job.step,
    band: job.band,
    h: job.h,
    A: job.A,
    srcs: job.srcs.map(s => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      rep: s.rep,
      other: s.other,
      cap: s.cap,
      hops: s.hops
    })),
    cls: cls.map(c => c / n),
    scls: scls.map(c => c / n),
    speed: spSum / n,
    avg: sum / n,
    min,
    max,
    good: (cls[0] + cls[1]) / n,
    rep: rep / n,
    rooms: null
  };
}
/** The complete result of a zone at once (cached by the key). */
export function wcalcRun(e) {
  const key = wcalcKey(e);
  const c = WCC.get(e.id);
  if (c && c.key === key && c.r) return c.r;
  const job = startJob(e, key);
  stepJob(job, Infinity);
  const r = finishJob(job);
  WCC.set(e.id, { key, r });
  return r;
}
/** For the plan: the cached result, or what is ready of the new one ({ partial, done }) while a job runs in slices. Never blocks a frame. */
function wcalcPeek(e) {
  const key = wcalcKey(e);
  const c = WCC.get(e.id);
  if (c && c.key === key && c.r) return c.r;
  let job = c && c.job && c.job.key === key ? c.job : null;
  if (!job) {
    job = startJob(e, key);
    WCC.set(e.id, { key, job, stale: c && (c.r || c.stale) });
    const id = e.id;
    const tick = () => {
      const cc = WCC.get(id);
      if (!cc || !cc.job || cc.job !== job) return;
      if (stepJob(job, 10)) {
        WCC.set(id, { key: job.key, r: finishJob(job) });
        dirty();
      } else {
        dirty();
        setTimeout(tick, 0);
      }
    };
    setTimeout(tick, 0);
  }
  return { partial: true, done: job.i / Math.max(1, job.cells.length), job, stale: (WCC.get(e.id) || {}).stale };
}
/** Rooms of a zone with the share of cells below «good»: [{ name, pts, n, bad, share, avg, cells }] (a zone without floor zones is one room). */
export function wcalcRooms(e, r) {
  if (r.rooms) return r.rooms;
  const zs = query('floorz', z => z.pts && z.pts.length > 2 && inPoly(polyCentroid(z.pts), e.pts));
  const rooms = (zs.length ? zs.map(z => ({ name: z.name || '', pts: z.pts })) : [{ name: '', pts: e.pts }]).map(o => ({
    ...o,
    n: 0,
    bad: 0,
    sum: 0,
    cells: []
  }));
  for (const q of r.pts) {
    const rm = rooms.find(o => inPoly(P(q.x, q.y), o.pts));
    if (!rm) continue;
    rm.n++;
    rm.sum += q.v;
    if (q.v < GOOD) rm.bad++;
    rm.cells.push(q);
  }
  for (const rm of rooms) {
    rm.share = rm.n ? rm.bad / rm.n : 0;
    rm.avg = rm.n ? rm.sum / rm.n : -120;
  }
  r.rooms = rooms.filter(o => o.n);
  return r.rooms;
}
/** Millimetres → metres text with a decimal comma (two digits at most): the form of every coordinate shown to the person. */
export const wcalcMeters = v => String(Math.round(v / 10) / 100).replace('.', ',');
/** The name of the room (floor zone) the point p stands in; '' when the room has no name or the point is in none. */
export function wcalcRoomName(p) {
  const f = query('floorz', z => z.pts && z.pts.length > 2 && inPoly(p, z.pts))[0];
  return (f && f.name) || '';
}
/**
 * A place for an access point / mesh node for a room with a dead zone: the nearest to the dead zone cell at a wall with a good signal ≥ −65 dBm.
 * Returns { p (the point inside the room, at the wall, mm), at (the point on the wall surface where the module is put), v, from } or null.
 */
export function wcalcSuggest(e, r, room) {
  const bad = room.cells.filter(q => q.v < GOOD);
  if (!bad.length) return null;
  const c = P(bad.reduce((a, q) => a + q.x, 0) / bad.length, bad.reduce((a, q) => a + q.y, 0) / bad.length);
  const walls = wifiScene().walls;
  const atWall = q => walls.some(w => dist(segPt(P(w.ax, w.ay), P(w.bx, w.by), q), q) - w.th / 2 < 450);
  const good = r.pts.filter(q => q.v >= -65);
  const near = good.filter(q => atWall(P(q.x, q.y)));
  const pool = near.length ? near : good;
  if (!pool.length) return null;
  let best = pool[0],
    bd = Infinity;
  for (const q of pool) {
    const d = dist(P(q.x, q.y), c);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  const sn = wallSnap(P(best.x, best.y), 600);
  return { p: P(best.x, best.y), at: sn ? sn.p : P(best.x, best.y), v: best.v, from: c };
}
/** Colour of a level with alpha a (the classes of the legend). */
function levelCol(v, a = 0.5) {
  const c = COVER[coverClass(v)].col;
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
/** Level text with a true minus sign, rounded to dBm. */
const dbm = v => String(Math.round(v)).replace('-', '−');
/** Draws the legend box of a zone at the top right of its bbox on screen. */
function drawLegend(e, R, speed) {
  const cl = speed ? SPEED : COVER,
    shares = speed ? R.scls : R.cls;
  const xs = e.pts.map(p => w2s(p).x),
    ys = e.pts.map(p => w2s(p).y);
  const x = Math.max(...xs) - 150,
    y = Math.min(...ys) + 6;
  ctx.fillStyle = 'rgba(15,17,20,.8)';
  ctx.fillRect(x, y, 146, 16 + cl.length * 14);
  ctx.font = `10px ${TFONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d9dde3';
  ctx.fillText(
    speed ? `Скорость ${BANDS[R.band].n} · ${R.h} мм` : `Wi-Fi ${BANDS[R.band].n}, дБм · ${R.h} мм`,
    x + 6,
    y + 9
  );
  cl.forEach((c, i) => {
    ctx.fillStyle = `rgb(${esc(c.col.join(','))})`;
    ctx.fillRect(x + 6, y + 18 + i * 14, 12, 10);
    ctx.fillStyle = '#d9dde3';
    ctx.fillText(`${c.d} · ${R.partial ? '' : Math.round(shares[i] * 100) + ' %'}`, x + 24, y + 23 + i * 14);
  });
}
XT.wcalc = {
  layer: 'Покрытие Wi-Fi',
  anno: true,
  net: 'low',
  prims: e => closedSegs(e.pts),
  dist: (e, p) => areaPickDist(e.pts, p),
  keys: e => e.pts.map(p => ({ p, k: 'end' })),
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw(e, color, o, ghost) {
    ctx.save();
    if (!ghost && e.show !== false) {
      const R0 = wcalcPeek(e);
      const R = R0.partial
        ? R0.stale || {
            pts: R0.job.pts,
            sx: R0.job.sx,
            sy: R0.job.sy,
            band: R0.job.band,
            h: R0.job.h,
            cls: [0, 0, 0, 0, 0],
            partial: true,
            srcs: R0.job.srcs
          }
        : R0;
      ctx.save();
      pathPoly(e.pts);
      ctx.clip();
      for (const q of R.pts) {
        const a = w2s(P(q.x - R.sx / 2, q.y + R.sy / 2)),
          b = w2s(P(q.x + R.sx / 2, q.y - R.sy / 2));
        if (e.mode === 'ap' && q.k >= 0) {
          const c = AP_COLS[q.k % AP_COLS.length];
          ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${q.v >= GOOD ? 0.5 : 0.22})`;
        } else if (e.mode === 'speed') {
          const c = SPEED[speedClass(q.spb)].col;
          ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${R0.partial ? 0.3 : 0.5})`;
        } else ctx.fillStyle = levelCol(q.v, R0.partial ? 0.3 : 0.5);
        ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x) + 0.6, Math.abs(b.y - a.y) + 0.6);
        if (e.mode === 'speed' ? q.repb : q.rep) {
          ctx.strokeStyle = 'rgba(20,20,20,.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.min(a.x, b.x), Math.max(a.y, b.y));
          ctx.lineTo(Math.max(a.x, b.x), Math.min(a.y, b.y));
          ctx.stroke();
        }
      }
      const cell = Math.min(R.sx, R.sy) * view.k;
      if (cell > 26 && !R0.partial) {
        ctx.fillStyle = 'rgba(10,12,14,.85)';
        ctx.font = `${Math.min(11, cell / 3)}px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const q of R.pts) {
          const s = w2s(P(q.x, q.y));
          ctx.fillText(e.mode === 'speed' ? String(Math.round(q.spb)) : dbm(q.v), s.x, s.y);
        }
      }
      ctx.restore();
      const g = w2s(polyCentroid(e.pts));
      ctx.font = `600 12px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const txt = R0.partial
        ? `Расчёт покрытия… ${Math.round(R0.done * 100)} %`
        : e.mode === 'speed'
          ? `${BANDS[R.band].n}: в среднем ≈ ${Math.round(R.speed)} Мбит/с (оценка) · ≥ 30 Мбит/с на ${Math.round((1 - R.scls[3] - R.scls[4]) * 100)} %`
          : `${BANDS[R.band].n}: хорошо и лучше ${Math.round(R.good * 100)} % · min ${dbm(R.min)} дБм`;
      const tw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(15,17,20,.75)';
      ctx.fillRect(g.x - tw / 2, g.y - 24, tw, 18);
      ctx.fillStyle = R0.partial ? '#d9dde3' : R.good >= 0.9 ? '#7be08f' : '#ff8a7a';
      ctx.fillText(txt, g.x, g.y - 11);
      if (!R0.partial) {
        const sw = view.k * Math.max(...e.pts.map(p => p.x)) - view.k * Math.min(...e.pts.map(p => p.x));
        if (sw > 220 || (o && o.sel)) drawLegend(e, R, e.mode === 'speed');
      }
    }
    ctx.strokeStyle = ghost ? C.ghost : o && o.sel ? C.sel : '#62c7f0';
    ctx.setLineDash([8, 4]);
    ctx.lineWidth = o && o.hover ? 2 : 1.2;
    pathPoly(e.pts);
    ctx.stroke();
    ctx.restore();
  },
  k3: () => null,
  group: e => `Покрытие Wi-Fi ${BANDS[bandOf(e)].n}`,
  name: () => 'Покрытие Wi-Fi',
  panel(e) {
    const R = wcalcRun(e);
    const rooms = wcalcRooms(e, R);
    const speed = e.mode === 'speed';
    const cls = (speed ? SPEED : COVER)
      .map((c, i) => {
        const sh = (speed ? R.scls : R.cls)[i];
        return cR(
          `<span style="display:inline-block;width:10px;height:10px;background:rgb(${esc(c.col.join(','))});margin-right:6px"></span>${esc(c.n)}`,
          `${c.d}${speed ? '' : ' дБм'} · ${Math.round(sh * 100)} % (${(sh * R.A).toFixed(1).replace('.', ',')} м²)`
        );
      })
      .join('');
    const res =
      cR(
        'Источники на диапазоне',
        R.srcs.length
          ? R.srcs
              .map(
                s =>
                  esc(s.name) +
                  (s.rep
                    ? ` (${s.kind === 'repeater' ? 'репитер' : 'mesh по Wi-Fi'}, звено ${s.hops}, ≈ ${Math.round(s.cap)} Мбит/с)`
                    : s.other
                      ? ' (другой этаж)'
                      : '')
              )
              .join('; ')
          : '<b class="bad">нет</b>'
      ) +
      cR('Средний / худший / лучший', `${dbm(R.avg)} / ${dbm(R.min)} / ${dbm(R.max)} дБм`) +
      cR('Скорость в среднем (оценка)', `≈ ${Math.round(R.speed)} Мбит/с`) +
      cR('Хорошо и лучше', `<b class="${R.good >= 0.9 ? 'ok' : 'bad'}">${Math.round(R.good * 100)} %</b> площади`) +
      (R.rep > 0
        ? cR(
            'Через репитер / mesh по Wi-Fi',
            `${Math.round(R.rep * 100)} % (штриховка): скорость ниже, чем у основного источника`
          )
        : '') +
      cls +
      cR('Сетка', `${fmt(Math.round(R.step))} мм · ${R.pts.length} точек`) +
      rooms
        .map(rm =>
          cR(
            esc(rm.name || 'Зона'),
            `<b class="${rm.share > 0.1 ? 'bad' : 'ok'}">${Math.round(rm.share * 100)} %</b> хуже «хорошо», среднее ${dbm(rm.avg)} дБм`
          )
        )
        .join('') +
      `<dt></dt><dd class="hint" style="text-align:left">Модель: потери по ITU-R P.1238 (жилые помещения) + затухание стен по материалам слоёв и толщине с учётом угла падения, двери и окна — в своих проёмах, перекрытие для точек другого этажа. Инженерная оценка для расстановки точек, не замер.</dd>`;
    const bad = rooms.find(rm => rm.share > 0.1);
    const sg = bad ? wcalcSuggest(e, R, bad) : null;
    return (
      xGroups(e, [
        [
          'Расчёт',
          BANDS[R.band].n,
          [
            ['Диапазон', 'band', 's', Object.entries(BANDS).map(([k, v]) => [k, v.n])],
            ['Высота расчёта, мм', 'h', 'n'],
            ['Шаг сетки, мм', 'step', 'n'],
            [
              'Карта',
              'mode',
              's',
              [
                ['rssi', 'уровень сигнала'],
                ['ap', 'лучший источник'],
                ['speed', 'скорость (оценка)']
              ]
            ],
            ['Показывать карту', 'show', 'b']
          ]
        ],
        ['Результат', `${Math.round(R.good * 100)} %`, res]
      ]) +
      (sg
        ? `<dt></dt><dd><button class="btn" data-xa="addmesh" title="Mesh-модуль на стене у границы хорошей зоны, ближайшей к мёртвой зоне">Поставить mesh-модуль в «${esc(wcalcRoomName(sg.p) || bad.name || 'зоне')}»: у стены, около ${esc(wcalcMeters(sg.p.x))}; ${esc(wcalcMeters(sg.p.y))} м</button></dd>`
        : '')
    );
  },
  fields: () => [],
  action(e, a) {
    if (a !== 'addmesh') return;
    const R = wcalcRun(e);
    const bad = wcalcRooms(e, R).find(rm => rm.share > 0.1);
    const sg = bad && wcalcSuggest(e, R, bad);
    if (!sg) return;
    const d = netDefaults('mesh');
    const el = { ...d, ...netPlace('mesh', sg.at, 'wall', d.model) };
    ensureLayer('Слаботочка');
    tx('Mesh-модуль в мёртвую зону', t => t.add(el));
  },
  onSet(e) {
    e.h = Math.max(0, +e.h || 1000);
    e.step = Math.max(0, +e.step || 0);
  }
};

/** Command ПОКРЫТИЕ: a click in a room — a zone over its outline; [Прямоугольник] — by two corners; [Этаж] — over the whole floor. */
function mkWcalc() {
  let a = null;
  const add = pts => {
    ensureLayer('Покрытие Wi-Fi');
    tx('Покрытие Wi-Fi', t => t.add({ type: 'wcalc', pts, ...wcalcDefaults(), layer: 'Покрытие Wi-Fi' }));
    return 'end';
  };
  return {
    name: 'wcalc',
    prompt: () =>
      a === 'rect'
        ? 'Первый угол зоны:'
        : a
          ? 'Второй угол зоны:'
          : 'Покрытие Wi-Fi: щёлкните внутри помещения или [Прямоугольник/Этаж]:',
    onInput(s) {
      if (kw(s, 'п', 'прямоугольник', 'r')) {
        a = 'rect';
        return true;
      }
      if (kw(s, 'э', 'этаж', 'floor')) {
        const f = wallsFootprint();
        if (!f) {
          log('Нет стен для контура этажа', true);
          return true;
        }
        return add(f.map(p => P(p.x, p.y)));
      }
      return false;
    },
    onPoint(p) {
      if (a && a !== 'rect') return add([a, P(p.x, a.y), p, P(a.x, p.y)]);
      if (a === 'rect') {
        a = p;
        return;
      }
      const R = roomAt(p);
      if (!R || !R.poly || R.poly.length < 3) {
        log('Помещение не найдено — задайте зону прямоугольником (П)', true);
        a = 'rect';
        return;
      }
      return add(R.poly.map(q => P(q.x, q.y)));
    },
    preview(cur) {
      if (a && a !== 'rect')
        drawEnt({ type: 'wcalc', pts: [a, P(cur.x, a.y), cur, P(a.x, cur.y)], show: false }, 'ghost');
    }
  };
}
/** Sets one property of all the zones in one undo step. */
function zonesSet(name, patch) {
  const zs = query('wcalc');
  if (zs.length) tx(name, t => zs.forEach(z => t.patch(z.id, patch(z))));
}
/** Starts the command, switching the plan to the electrical section. */
function runCmd(key) {
  if (sceneState.viewMode === '3d' || sceneState.viewMode === 'spec') setView('plan');
  layerOn('Покрытие Wi-Fi');
  const c = mkWcalc();
  startCmd('wcalc', c);
  if (key) c.onInput(key);
}
defineTools({
  wcalc: {
    command: { t: 'ПОКРЫТИЕ', m: mkWcalc, a: ['wcalc', 'wificalc', 'покрытие', 'покрытиеwifi'] },
    title: 'Покрытие Wi-Fi: карта сигнала с учётом стен и перекрытий · ПОКРЫТИЕ',
    icon: '<circle cx="10" cy="10" r="1.4"/><path d="M6.5 6.5a5 5 0 0 0 0 7M13.5 6.5a5 5 0 0 1 0 7M3.5 3.5a9 9 0 0 0 0 13M16.5 3.5a9 9 0 0 1 0 13"/>',
    help: 'Покрытие Wi-Fi: щелчок в помещении — зона расчёта; [Этаж] — на весь этаж, [Прямоугольник] — по углам. Диапазон (2,4/5/6 ГГц) и высота — в свойствах или в меню кнопки. Цвета: отлично ≥ −55, хорошо −55…−67, удовлетворительно −67…−75, слабо −75…−85, нет связи < −85 дБм.',
    fly: () => [
      ['＋ Зона: щёлкнуть внутри помещения', () => runCmd()],
      ['＋ Зона прямоугольником', () => runCmd('п')],
      ['＋ Зона на весь этаж', () => runCmd('э')],
      ...['2.4', '5', '6'].map(b => [
        `Диапазон ${BANDS[b].n} — во всех зонах`,
        () => zonesSet('Диапазон Wi-Fi', () => ({ band: b }))
      ]),
      [
        'Карта: уровень сигнала / лучший источник / скорость',
        () => zonesSet('Режим карты', z => ({ mode: z.mode === 'rssi' ? 'ap' : z.mode === 'ap' ? 'speed' : 'rssi' }))
      ],
      ['Карты: показать / скрыть', () => zonesSet('Карты Wi-Fi', z => ({ show: z.show === false }))]
    ]
  }
});

