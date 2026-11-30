import { ceilSet } from '../blocks/building/doc-api.js';
import { defDoorCfg } from '../blocks/building/openings/doors.js';
import { opDefaults } from '../blocks/building/openings/openings.js';
import { defWinCfg } from '../blocks/building/openings/windows.js';
import { floorLayersOf, roomPolyAt } from '../blocks/building/slabs/floors.js';
import { computeType } from '../blocks/building/walls/wall-types.js';
import { wallInfo } from '../blocks/building/walls/walls.js';
import { placeOnWall } from '../blocks/commands/commands.js';
import { avApplyNet, avApplyRoomFlows, avSeparate } from '../blocks/hvac/air-calc.js';
import { ventSet, ventSystemsPush } from '../blocks/hvac/vent-api.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { DEVK, DUCT_MATS, FAMS, defaultVent, devAt, secParse } from '../blocks/routing/engineering-data.js';
import { S, documentState, ensureLayer } from '../core/document.js';
import { P, add, dist, dot, mul, sub } from '../core/geom.js';
import { changed, eraseIds, pushUndo } from '../core/history.js';
import { entsPush, newId } from '../core/model-api.js';
import { numSane } from '../core/sanity.js';

/**
 * agent/ops.js
 *
 * Operations layer of the AI agent: validates and applies a JSON list of operations in ONE undo step, marks every
 * created entity with e.ai (run, source, reason, confidence) and puts it on a proposal layer until it is accepted.
 */











const AG_LAYER = 'Предложение агента';
const AG_FIXMAP = { wc: 'wcinst', toilet: 'wcinst' };
const AG_WALLH = { gkl: 'Стены', gas: 'Стены', ext: 'Стены', load: 'Стены' };

const agPt = (p, what) => {
  if (!p || !Array.isArray(p) || p.length < 2 || !Number.isFinite(+p[0]) || !Number.isFinite(+p[1]))
    throw new Error(`${what || 'точка'}: нужен [x,y] в мм`);
  if (!numSane(+p[0]) || !numSane(+p[1])) throw new Error(`${what || 'точка'}: координаты не больше 10 км (1e7 мм)`);
  return P(+p[0], +p[1]);
};
const agNum = (v, what, def) => {
  if (v == null) {
    if (def != null) return def;
    throw new Error(`${what}: нужно число`);
  }
  if (!Number.isFinite(+v)) throw new Error(`${what}: нужно число`);
  if (!numSane(+v)) throw new Error(`${what}: значение вне допустимых пределов (не больше 1e7)`);
  return +v;
};

const agSys = v => {
  if (!S.vent) ventSet(defaultVent());
  const id = v != null && v !== '' ? String(v) : S.vent.cur || S.vent.systems[0].id;
  if (!S.vent.systems.some(x => x.id === id)) throw new Error(`нет системы «${id}» — сначала vsys`);
  return id;
};

/** Wall type for kind + thickness: the closest of the suitable types. */
function agPickWallType(kind, th) {
  const tot = t => computeType(t).total;
  const pool = (ids, fb) => {
    const L = S.wtypes.filter(t => ids.includes(t.id));
    return L.length ? L : S.wtypes.filter(t => fb(t));
  };
  let L;
  if (kind === 'gas') L = pool(['wt_gb100', 'wt_gb'], t => t.kind === 'layers');
  else if (kind === 'ext') L = pool(['wt_gb', 'wt_brick'], t => t.kind === 'layers');
  else if (kind === 'load') L = pool(['wt_rc', 'wt_brick', 'wt_gb'], t => t.kind === 'layers');
  else {
    L = S.wtypes.filter(t => t.kind === 'knauf' && tot(t) > 0 && tot(t) <= 160);
    const want = th == null ? 125 : th <= 120 ? 125 : th;
    th = want;
    // simple single-frame partitions first: С112 / С111 with the 75 profile
    const pref = L.filter(t => t.sys === 'С112' && t.prof === 75);
    if (pref.length && Math.abs(tot(pref[0]) - want) < 30) return pref[0];
  }
  if (!L.length) return S.wtypes[0] || null;
  if (th == null) return L[0];
  return L.reduce((b, t) => (Math.abs(tot(t) - th) < Math.abs(tot(b) - th) ? t : b));
}

function agHostPos(w, op) {
  const wi = wallInfo(w),
    len = dist(w.a, w.b);
  let t;
  if (op.at != null) t = agNum(op.at, 'at');
  else if (op.p) t = dot(sub(agPt(op.p), w.a), wi.u);
  else t = len / 2;
  const half = agNum(op.w, 'w') / 2;
  if (t - half < -1 || t + half > len + 1) throw new Error(`проём не помещается в стену (длина ${Math.round(len)})`);
  return Math.round(t);
}

/** Position of a wall-mounted element at point p on the nearest face of wall w. */
function agOnWall(w, p) {
  const wi = wallInfo(w),
    t = dot(sub(p, w.a), wi.u),
    side = dot(sub(p, w.a), wi.n) >= 0 ? 1 : -1;
  const q = add(add(w.a, mul(wi.u, t)), mul(wi.n, (side * w.th) / 2));
  const nOut = mul(wi.n, side);
  return { p: q, rot: Math.atan2(nOut.y, nOut.x) + Math.PI / 2, host: w.id, ht: t, hs: side };
}

const agWL = {
  wall: { th: 1, h: 1, wt: 1 },
  door: { w: 1, h: 1, sill: 1, t: 1, flip: 1, hand: 1 },
  window: { w: 1, h: 1, sill: 1, t: 1, flip: 1, hand: 1 },
  opening: { w: 1, h: 1, sill: 1, t: 1 },
  floorz: { name: 1, ppl: 1, airT: 1 },
  fix: { z: 1, rot: 1, kind: 1 },
  dev: { z: 1, rot: 1, kind: 1, group: 1, sys: 1, flow: 1, size: 1 },
  duct: { sys: 1, flow: 1, z: 1, ins: 1, d: 1, w: 1, hh: 1, shape: 1 },
  ac: { cap: 1, kind: 1, rot: 1, z: 1 }
};

export function agApply(ops, ctx) {
  ctx = ctx || {};
  const runId = ctx.runId || 'run_' + Date.now().toString(36);
  const layer = ctx.layer || AG_LAYER;
  const res = { created: [], changed: [], deleted: [], refs: {}, errors: [] };
  if (!Array.isArray(ops) || !ops.length) return res;
  pushUndo();
  ensureLayer(layer);
  const ref = v => {
    if (typeof v === 'string' && v in res.refs) return S.ents.find(e => e.id === res.refs[v]);
    const id = typeof v === 'string' && /^\d+$/.test(v) ? +v : v;
    if (typeof id === 'number') return S.ents.find(e => e.id === id);
    return null;
  };
  const host = (v, types) => {
    const e = ref(v);
    if (!e) throw new Error(`нет объекта «${v}»`);
    if (!types.includes(e.type)) throw new Error(`объект «${v}» — ${e.type}, нужен ${types.join('/')}`);
    return e;
  };
  const add_ = (op, e, lay) => {
    e.id = newId();
    e.ai = { run: runId, src: ['dwg', 'img', 'tz', 'text', 'assumed'].includes(op.src) ? op.src : 'assumed' };
    if (op.why) e.ai.why = String(op.why);
    if (op.conf) e.ai.conf = op.conf;
    e._aiLayer = ensureLayer(lay);
    e.layer = layer;
    entsPush(e);
    res.created.push(e.id);
    if (op.ref) res.refs[op.ref] = e.id;
    documentState.docVer++;
    return e;
  };
  const guard = e => {
    if (!e.ai && ctx.allowForeign !== true) throw new Error('чужой объект — нужно разрешение');
  };
  const note = id => {
    if (!res.created.includes(id) && !res.changed.includes(id)) res.changed.push(id);
  };

  const run = {
    wall(op) {
      const a = agPt(op.a, 'a'),
        b = agPt(op.b, 'b');
      if (dist(a, b) < 1) throw new Error('нулевая длина стены');
      const kind = op.kind;
      if (kind != null && !AG_WALLH[kind]) throw new Error(`неизвестный kind «${kind}»`);
      const t = agPickWallType(kind || 'gkl', op.th != null ? agNum(op.th, 'th') : null);
      if (!t) throw new Error('нет типов стен');
      add_(
        op,
        {
          type: 'wall',
          a,
          b,
          th: computeType(t).total,
          h: agNum(op.h, 'h', S.ceil),
          z: 0,
          wt: t.id,
          ro: 0,
          fa: { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' },
          fb: { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' }
        },
        'Стены'
      );
    },
    door(op) {
      const w = host(op.wall, ['wall']);
      const wd = agNum(op.w, 'w');
      const e = {
        type: 'door',
        host: w.id,
        t: agHostPos(w, { ...op, w: wd }),
        w: wd,
        h: agNum(op.h, 'h', 2100),
        sill: 0,
        flip: op.swing === 'out' || op.swing === 'right',
        hand: op.swing === 'left' || op.swing === 'right',
        cfg: defDoorCfg()
      };
      add_(op, e, 'Двери');
    },
    window(op) {
      const w = host(op.wall, ['wall']);
      const wd = agNum(op.w, 'w');
      add_(
        op,
        {
          type: 'window',
          host: w.id,
          t: agHostPos(w, { ...op, w: wd }),
          w: wd,
          h: agNum(op.h, 'h', 1700),
          sill: agNum(op.sill, 'sill', 950),
          flip: false,
          hand: false,
          cfg: defWinCfg(wd)
        },
        'Окна'
      );
    },
    opening(op) {
      const w = host(op.wall, ['wall']);
      const wd = agNum(op.w, 'w');
      add_(
        op,
        {
          type: 'opening',
          host: w.id,
          t: agHostPos(w, { ...op, w: wd }),
          ...opDefaults(),
          w: wd,
          h: agNum(op.h, 'h', 2100)
        },
        'Переходные элементы'
      );
    },
    room(op) {
      let pts = null;
      if (op.p) pts = roomPolyAt(agPt(op.p));
      if (!pts && Array.isArray(op.pts) && op.pts.length > 2) pts = op.pts.map(q => agPt(q));
      if (!pts) throw new Error('нет замкнутого помещения в этой точке');
      const pre = op.pre && typeof op.pre === 'string' ? op.pre : 'tile';
      let layers;
      try {
        layers = floorLayersOf(pre);
      } catch (err) {
        layers = floorLayersOf('tile');
      }
      add_(
        op,
        {
          type: 'floorz',
          pts: pts.map(q => P(q.x, q.y)),
          pre,
          name: op.name || '',
          ffl: 0,
          wet: false,
          layers,
          slope: { mode: 'none', i: 1.5 }
        },
        'Полы'
      );
    },
    ceil(op) {
      const h = agNum(op.h, 'h');
      if (h < 2000 || h > 6000) throw new Error('высота потолка вне 2000..6000');
      ceilSet(h);
    },
    fix(op) {
      const kind = AG_FIXMAP[op.kind] || op.kind;
      if (!FIXK[kind]) throw new Error(`неизвестная сантехника «${op.kind}»`);
      let p = agPt(op.p);
      let rot = op.rot != null ? agNum(op.rot, 'rot') : 0,
        h = null;
      if (op.wall != null) {
        const pl = agOnWall(host(op.wall, ['wall']), p);
        p = pl.p; // on the wall face, not on its axis
        if (op.rot == null) rot = pl.rot;
        h = pl.host;
      }
      add_(op, { type: 'fix', kind, p, rot, host: h, z: 0, cfg: FIXK[kind].cfg() }, 'Сантехника');
    },
    dev(op) {
      const d = DEVK[op.kind];
      if (!d) throw new Error(`неизвестное устройство «${op.kind}»`);
      let p = agPt(op.p),
        rot = op.rot != null ? agNum(op.rot, 'rot') : 0,
        h = null,
        pl = null;
      if (op.wall != null) pl = agOnWall(host(op.wall, ['wall']), p);
      else if (d.mount === 'wall') {
        pl = placeOnWall(p, 'wall');
        if (!pl.host) pl = null;
      }
      if (pl) {
        p = pl.p;
        if (op.rot == null) rot = pl.rot;
        h = pl.host;
      }
      add_(
        op,
        {
          type: 'dev',
          kind: op.kind,
          p,
          rot,
          host: h,
          ...(pl && pl.ht != null ? { ht: pl.ht, hs: pl.hs } : {}),
          z: op.z != null ? agNum(op.z, 'z') : d.mount === 'ceil' ? S.ceil : d.z,
          group: d.f === 'vterm' ? null : op.group != null ? agNum(op.group, 'group') : 1,
          sys: d.f === 'vterm' ? agSys(op.sys) : null,
          pw: d.pw || 0,
          flow: d.f === 'vterm' ? agNum(op.flow, 'flow', d.flow || 0) : 0,
          size: d.f === 'vterm' ? String(op.size || d.size || '') : ''
        },
        FAMS[d.f] ? FAMS[d.f].cat : 'Освещение'
      );
    },
    vsys(op) {
      // a ventilation system: id (П1, В1, К1…), name, kind Приток / Вытяжка / Кондиционирование
      if (!S.vent) ventSet(defaultVent());
      const id = String(op.id || '').trim();
      if (!id) throw new Error('vsys: нужен id');
      const kind = /выт|ex/i.test(op.kind || '')
        ? 'Вытяжка'
        : /конд|рец|ac/i.test(op.kind || '')
          ? 'Кондиционирование'
          : 'Приток';
      const ex = S.vent.systems.find(x => x.id === id);
      if (ex) Object.assign(ex, { name: op.name || ex.name, kind });
      else
        ventSystemsPush({
          id,
          name: String(op.name || id),
          kind,
          col: kind === 'Вытяжка' ? '#e0805a' : kind === 'Приток' ? '#5b8def' : '#38b2ac'
        });
      documentState.docVer++;
    },
    duct(op) {
      if (!Array.isArray(op.pts) || op.pts.length < 2) throw new Error('duct: нужно pts — не меньше двух точек');
      const pts = op.pts.map((q, i) => agPt(q, 'точка ' + (i + 1)));
      const sec = secParse(op.sec || '160');
      if (!sec) throw new Error(`duct: сечение «${op.sec}» — нужно 160 или 200x100`);
      const tl = (v, i) => {
        if (v == null) {
          const t = devAt(pts[i], 'vterm');
          return t ? t.id : null;
        }
        return host(v, ['dev']).id;
      };
      add_(
        op,
        {
          type: 'duct',
          pts,
          shape: sec.shape,
          d: sec.d || 160,
          w: sec.w || 200,
          hh: sec.hh || 100,
          z: op.z != null ? agNum(op.z, 'z') : (S.ceil || 2700) - 150,
          sys: agSys(op.sys),
          flow: agNum(op.flow, 'flow', 0),
          mat: DUCT_MATS[0],
          ins: agNum(op.ins, 'ins', 0),
          from: tl(op.from, 0),
          to: tl(op.to, pts.length - 1)
        },
        'Вентиляция'
      );
    },
    ac(op) {
      const kind = ['split', 'duct', 'cassette'].includes(op.kind) ? op.kind : 'split';
      let p = agPt(op.p),
        rot = op.rot != null ? agNum(op.rot, 'rot') : 0,
        h = null;
      if (kind === 'split') {
        const pl = placeOnWall(p, 'wall');
        if (pl.host && dist(pl.p, p) < 500) {
          p = pl.p;
          if (op.rot == null) rot = pl.rot;
          h = pl.host;
        }
      }
      add_(
        op,
        {
          type: 'ac',
          kind,
          cap: agNum(op.cap, 'cap', 3.5),
          p,
          rot,
          host: h,
          z: op.z != null ? agNum(op.z, 'z') : null,
          drain: kind === 'split' ? 'sewer' : 'pump',
          route: []
        },
        'Кондиционирование'
      );
    },
    airflows() {
      avApplyRoomFlows(true);
    },
    sizeducts() {
      avApplyNet(true, true);
    },
    unclash() {
      avSeparate(true);
    },
    set(op) {
      const e = ref(op.id);
      if (!e) throw new Error(`нет объекта «${op.id}»`);
      guard(e);
      const wl = agWL[e.type];
      if (!wl) throw new Error(`тип ${e.type} не редактируется`);
      if (!op.props || typeof op.props !== 'object') throw new Error('нужен props');
      const NUMK = ['th', 'h', 'w', 'sill', 't', 'z', 'rot', 'group'];
      for (const [k, v] of Object.entries(op.props)) {
        if (!wl[k]) throw new Error(`свойство «${k}» нельзя менять у ${e.type}`);
        if (NUMK.includes(k)) e[k] = agNum(v, k);
        else if (k === 'wt') {
          const t = S.wtypes.find(x => x.id === v || x.name === v);
          if (!t) throw new Error(`нет типа стены «${v}»`);
          e.wt = t.id;
          e.th = computeType(t).total;
        } else if (k === 'kind') {
          if (e.type === 'fix' ? !FIXK[v] : !DEVK[v]) throw new Error(`неизвестный kind «${v}»`);
          e.kind = v;
        } else if (k === 'flip' || k === 'hand') e[k] = !!v;
        else e[k] = String(v);
      }
      documentState.docVer++;
      note(e.id);
    },
    move(op) {
      const e = ref(op.id);
      if (!e) throw new Error(`нет объекта «${op.id}»`);
      guard(e);
      const dx = agNum(op.dx, 'dx'),
        dy = agNum(op.dy, 'dy');
      if (e.host != null) throw new Error('объект на стене: меняйте положение через set t');
      if (e.type === 'wall') {
        e.a = P(e.a.x + dx, e.a.y + dy);
        e.b = P(e.b.x + dx, e.b.y + dy);
      } else if (e.p) e.p = P(e.p.x + dx, e.p.y + dy);
      else if (e.pts) e.pts = e.pts.map(q => P(q.x + dx, q.y + dy));
      else throw new Error(`тип ${e.type} не перемещается`);
      documentState.docVer++;
      note(e.id);
    },
    delete(op) {
      const e = ref(op.id);
      if (!e) throw new Error(`нет объекта «${op.id}»`);
      guard(e);
      const before = new Set(S.ents.map(x => x.id));
      eraseIds([e.id]);
      const left = new Set(S.ents.map(x => x.id));
      for (const id of before) if (!left.has(id)) res.deleted.push(id);
      documentState.docVer++;
    }
  };

  ops.forEach((op, i) => {
    try {
      if (!op || typeof op !== 'object' || !run[op.op]) throw new Error(`неизвестная операция «${op && op.op}»`);
      run[op.op](op);
    } catch (err) {
      res.errors.push({ i, op, msg: err.message || String(err) });
    }
  });
  res.changed = res.changed.filter(id => !res.deleted.includes(id));
  changed();
  return res;
}

export const agRunEnts = runId => S.ents.filter(e => e.ai && e.ai.run === runId);

export function agAccept(runId) {
  const L = agRunEnts(runId);
  if (!L.length) return [];
  pushUndo();
  for (const e of L)
    if (e._aiLayer) {
      e.layer = e._aiLayer;
      delete e._aiLayer;
    }
  changed();
  return L.map(e => e.id);
}

export function agReject(runId) {
  const L = agRunEnts(runId);
  if (!L.length) return [];
  pushUndo();
  const ids = L.map(e => e.id);
  eraseIds(ids);
  changed();
  return ids;
}

