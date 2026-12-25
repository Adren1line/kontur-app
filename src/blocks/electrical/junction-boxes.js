/**
 * blocks/electrical/junction-boxes
 *
 * Junction boxes of the wiring: the size from the number of cables coming in, what is joined to what inside, the load.
 * - Boxes are placed by hand only: the «Распаячная коробка» devices on a wall and in a ceiling. A joint of cables on a
 *   route without a box is an issue.
 * - Kinds: surface IP54 with membrane entries (on a wall, on the slab above a ceiling), flush round Ø80 (brick,
 *   concrete, monolithic slab), flush for hollow walls / plasterboard ceilings with clamping lugs.
 * - Size of a surface box: chosen by hand or the smallest of the series with enough entries for the cables (one
 *   conduit — one entry) wide enough for the conduits: 80×80×50 — 7 entries up to Ø20 (IEK КМ41238), 100×100×50 —
 *   6 entries up to Ø25 (IEK КМ41233, DKC 53800), 150×110×70 — 10 entries (ЭПП 210301).
 * - Cables come to the entries of the box (like the outlets of a manifold): a wire drawn to an entry keeps it
 *   (fromPort / toPort), the others take the free entry on their side.
 * - Inside: groups — one incoming (supply) cable and the outgoing cables joined to it. Several outgoing cables may hang on
 *   one incoming one: one clamp per core for the whole group (Wago 221-412 / 413 / 415 by the number of wires). In a box
 *   device the outgoing cables go to the incoming one of the same kind (lighting / sockets) and not thinner — or as set
 *   in its panel.
 * - Load: the power of everything behind each outgoing cable (along the wiring, away from the panel); the sum on the
 *   incoming cable is checked against its permissible current (ПУЭ 1.3.4, copper, in a conduit) and the clamp (32 А).
 */
import { S, documentState, visible } from '../../core/document.js';
import { P, fmtNum, plural } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { byId, isKnauf } from '../building/index.js';
import { DEVK, cableMm } from '../routing/index.js';
import { snapHooks } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { gofraFor } from './cables.js';
import { devZEff, jbMark } from './dev-height.js';
import { wireRoute } from './routing.js';
import { drawJunctionBox } from './wire-parts.js';
import { wireClass, wireTopo } from './wiring.js';

/** The series of junction boxes: entries per side [+u, +v, −u, −v]. */
const JB_SERIES = [
  { k: '100', n: '100×100×50', a: 100, b: 100, h: 50, ent: 6, dmax: 25, lay: [2, 1, 2, 1], art: 'IEK КМ41233' },
  { k: '80', n: '80×80×50', a: 80, b: 80, h: 50, ent: 7, dmax: 20, lay: [2, 2, 2, 1], art: 'IEK КМ41238' },
  { k: '100x55', n: '100×100×55', a: 100, b: 100, h: 55, ent: 8, dmax: 25, lay: [2, 2, 2, 2], art: 'TDM SQ1401-0923' },
  { k: '150', n: '150×110×70', a: 150, b: 110, h: 70, ent: 10, dmax: 32, lay: [3, 2, 3, 2], art: 'ЭПП 210301' },
  { k: '85x12', n: '85×85×38', a: 85, b: 85, h: 38, ent: 12, dmax: 20, lay: [3, 3, 3, 3], art: 'Gigant 44054GI' }
];
/** Kinds of boxes; a flush one has one size. */
const JB_T = {
  surf: { n: 'Открытого монтажа IP54, мембранные вводы', series: JB_SERIES },
  flushR: {
    n: 'Скрытого монтажа круглая (кирпич, бетон, монолитная плита)',
    flush: true,
    series: [
      {
        k: 'r80',
        n: 'Ø80×45',
        a: 80,
        b: 80,
        h: 45,
        ent: 4,
        dmax: 20,
        lay: [1, 1, 1, 1],
        round: true,
        art: 'скрытая Ø80'
      }
    ]
  },
  flushG: {
    n: 'Для полых стен и потолков ГКЛ, с прижимными лапками',
    flush: true,
    series: [
      {
        k: 'g100',
        n: '100×100×45',
        a: 100,
        b: 100,
        h: 45,
        ent: 6,
        dmax: 25,
        lay: [2, 1, 2, 1],
        lugs: true,
        art: 'для ГКЛ 100×100'
      }
    ]
  }
};
/** The kind of a box device: set by hand, else by the place (plasterboard wall — for hollow walls). */
function jbType(e) {
  if (e.jt && JB_T[e.jt]) return e.jt;
  if (e.kind === 'jboxc') return 'surf';
  const w = e.host != null ? byId(e.host) : null;
  return w && w.type === 'wall' && isKnauf(w) ? 'flushG' : 'flushR';
}
/** Cables fixed to a box device (no routes needed). */
const wiresAt = e =>
  S.ents.filter(w => w.type === 'wire' && visible(w) && (w.from === e.id || w.to === e.id) && !/UTP|RG/.test(w.cable));
/** The size of a box device: by hand, else the smallest with enough entries. */
export function jbSeries(e) {
  const T = JB_T[jbType(e)];
  if (T.series.length === 1) return T.series[0];
  if (e.jsz && e.jsz !== 'auto') return T.series.find(x => x.k === e.jsz) || T.series[0];
  const ws = wiresAt(e);
  const g = Math.max(16, ...ws.map(w => gofraFor(w.cable)));
  return jbPick(ws.length, g, T.series) || T.series[T.series.length - 1];
}
/** The size of a wall box that is sunk into the wall; null — a surface one. */
export const jbFlush = e => (JB_T[jbType(e)].flush ? jbSeries(e) : null);
/** Permissible current of a copper cable in a conduit, А (ПУЭ табл. 1.3.4, три жилы в трубе). */
const IDOP = { 1: 14, 1.5: 17, 2.5: 25, 4: 35, 6: 42, 10: 60, 16: 80 };
const idop = mm => IDOP[mm] || (mm ? Math.round(17 * Math.pow(mm / 1.5, 0.62)) : 17);
const CLAMP_I = 32;
const coresOf = c => {
  const m = String(c || '').match(/(\d)\s*[×x]/);
  return m ? +m[1] : 3;
};
/** Power of a device, W: its own value, else the default of its kind; 0 for anything that is not a device. */
export const devPw = d =>
  d && d.type === 'dev' ? (d.pw != null && d.pw !== '' && isFinite(+d.pw) ? +d.pw : (DEVK[d.kind] || {}).pw || 0) : 0;
/** True for a junction box device (it owns no group of its own). */
export const isBoxDev = d => !!d && d.type === 'dev' && (d.kind === 'jbox' || d.kind === 'jboxc');
const wn = d => (d && d.type === 'dev' ? (DEVK[d.kind] || {}).n || d.kind : 'узел');

/** The smallest box of the series for n cables with conduits up to gmax. */
function jbPick(n, gmax, list = JB_SERIES) {
  return list.find(s => s.ent >= n && s.dmax >= gmax) || null;
}

const JB = { v: -1, list: [], byDev: new Map(), byKey: new Map() };
/** All boxes with their contents and checks (cached by the document version). */
export function jbAll() {
  if (JB.v === documentState.docVer) return JB.list;
  JB.v = documentState.docVer;
  JB.list = [];
  JB.byDev = new Map();
  JB.byKey = new Map();
  try {
    build();
  } catch (err) {
    console.error(err);
  }
  return JB.list;
}
export const jbOfDev = e => (jbAll(), JB.byDev.get(e.id) || null);
/** The box at a free end of a wire (a joint on the route), if any. */
export function jbAtPoint(p) {
  jbAll();
  return JB.byKey.get(pk(p)) || null;
}
const pk = p => 'p' + Math.round(p.x / 20) + ':' + Math.round(p.y / 20);

function build() {
  const ws = S.ents.filter(
    e => e.type === 'wire' && visible(e) && e.pts && e.pts.length >= 2 && !/UTP|RG/.test(e.cable)
  );
  // no cables at all: the boxes placed by hand are still listed (empty, without entries), so they can be drawn
  const T = ws.length ? wireTopo() : { br: [] };
  // graph: nodes — devices and points; edges — cables (a cable with a branch on it is split there)
  const nodeOf = (w, i) => {
    const id = i ? w.to : w.from;
    const d = id != null ? byId(id) : null;
    if (d && d.type === 'dev') return 'd' + d.id;
    return pk(i ? w.pts[w.pts.length - 1] : w.pts[0]);
  };
  const splits = new Map();
  for (const b of T.br || []) {
    if (!splits.has(b.o.id)) splits.set(b.o.id, []);
    splits.get(b.o.id).push(b);
  }
  const edges = [];
  for (const w of ws) {
    const A = nodeOf(w, 0),
      B = nodeOf(w, 1);
    const sp = (splits.get(w.id) || []).slice().sort((a, b) => a.s - b.s);
    let prev = A,
      part = 0;
    for (const b of sp) {
      const k = pk(b.p);
      edges.push({ w, a: prev, b: k, part: part++ });
      prev = k;
    }
    edges.push({ w, a: prev, b: B, part: sp.length ? part : -1 });
  }
  const adj = new Map();
  const link = (n, e) => {
    if (!adj.has(n)) adj.set(n, []);
    adj.get(n).push(e);
  };
  for (const e of edges) {
    link(e.a, e);
    link(e.b, e);
  }
  const other = (e, n) => (e.a === n ? e.b : e.a);
  // distance from the panel (in cables)
  const panel = S.ents.find(d => d.type === 'dev' && d.kind === 'panel' && visible(d));
  const dist = new Map();
  if (panel) {
    const q = ['d' + panel.id];
    dist.set(q[0], 0);
    while (q.length) {
      const n = q.shift();
      for (const e of adj.get(n) || []) {
        const m = other(e, n);
        if (!dist.has(m)) {
          dist.set(m, dist.get(n) + 1);
          q.push(m);
        }
      }
    }
  }
  const nodeDev = n => (n[0] === 'd' ? byId(+n.slice(1)) : null);
  // load behind an edge, going away from node X
  const loadBehind = (e, X) => {
    const seen = new Set([X]);
    const st = [other(e, X)];
    const devs = [];
    let P = 0;
    while (st.length) {
      const n = st.pop();
      if (seen.has(n)) continue;
      seen.add(n);
      const d = nodeDev(n);
      if (d && d.kind === 'panel') continue;
      if (d && !isBoxDev(d)) {
        P += devPw(d);
        devs.push(d);
      }
      for (const f of adj.get(n) || []) st.push(other(f, n));
    }
    return { P, devs };
  };
  // the boxes: only those placed by hand
  const boxes = [];
  for (const d of S.ents) if (isBoxDev(d) && visible(d)) boxes.push({ n: 'd' + d.id, ent: d, p: d.p });
  for (const B of boxes) {
    const inc = (adj.get(B.n) || []).map(e => {
      const w = e.w,
        mm = cableMm(w.cable) || 1.5;
      const port = B.ent
        ? w.from === B.ent.id && e.a === B.n
          ? w.fromPort
          : w.to === B.ent.id && e.b === B.n
            ? w.toPort
            : null
        : null;
      return { e, w, mm, gof: gofraFor(w.cable), cls: wireClass(w), cores: coresOf(w.cable), far: other(e, B.n), port };
    });
    if (!inc.length) {
      if (B.ent) {
        const box = {
          key: B.n,
          ent: B.ent,
          p: B.p,
          inc: [],
          groups: [],
          series: jbSeries(B.ent),
          type: jbType(B.ent),
          over: false,
          issues: [],
          owner: 0
        };
        JB.list.push(box);
        JB.byDev.set(B.ent.id, box);
      }
      continue;
    }
    const dB = dist.has(B.n) ? dist.get(B.n) : null;
    let ins = dB != null ? inc.filter(x => dist.has(x.far) && dist.get(x.far) < dB) : [];
    if (!ins.length) ins = [inc.slice().sort((a, b) => b.mm - a.mm || a.w.id - b.w.id)[0]];
    // a joint on a route is one circuit: one incoming cable
    if (!B.ent) ins = ins.slice(0, 1);
    const outs = inc.filter(x => !ins.includes(x));
    const map = (B.ent && B.ent.jmap) || {};
    const groups = ins.map(x => ({ inp: x, outs: [] }));
    for (const o of outs) {
      const set = map[o.w.id] != null ? groups.find(g => g.inp.w.id === +map[o.w.id]) : null;
      const g =
        set ||
        groups.find(g => g.inp.cls === o.cls && g.inp.mm >= o.mm) ||
        groups.find(g => g.inp.cls === o.cls) ||
        groups.find(g => g.inp.mm >= o.mm) ||
        groups[0];
      g.outs.push(o);
    }
    const issues = [];
    for (const g of groups) {
      for (const o of g.outs) Object.assign(o, loadBehind(o.e, B.n));
      // the outgoing cables may lead to the same consumers (a loop) — each consumer counted once
      const all = new Set(g.outs.flatMap(o => o.devs));
      g.P = [...all].reduce((a, d) => a + devPw(d), 0);
      g.n = all.size;
      g.I = g.P / 230;
      g.Idop = idop(g.inp.mm);
      const wires = 1 + g.outs.length;
      g.clamp = wires <= 2 ? '221-412' : wires <= 3 ? '221-413' : wires <= 5 ? '221-415' : '221-415 ×2 (перемычка)';
      g.wires = wires;
      const nm = `кабель №${g.inp.w.id} (${g.inp.w.cable})`;
      if (g.I > g.Idop)
        issues.push({
          lvl: 'bad',
          msg: `Коробка: за вводом ${nm} нагрузка ${fmtNum(g.P / 1000, 2)} кВт ≈ ${fmtNum(g.I, 1)} А — больше допустимого тока ${g.Idop} А для ${g.inp.mm} мм². Разделите линии или возьмите ввод толще.`
        });
      else if (g.I > 0.8 * g.Idop)
        issues.push({
          lvl: 'warn',
          msg: `Коробка: за вводом ${nm} нагрузка ${fmtNum(g.I, 1)} А — больше 80 % допустимого (${g.Idop} А). Запаса почти нет.`
        });
      if (g.I > CLAMP_I)
        issues.push({
          lvl: 'bad',
          msg: `Коробка: ток ${fmtNum(g.I, 1)} А больше допустимого для клеммы Wago 221 (${CLAMP_I} А).`
        });
      if (wires > 5)
        issues.push({
          lvl: 'warn',
          msg: `Коробка: на вводе №${g.inp.w.id} сращиваются ${wires} ${plural(wires, 'кабель', 'кабеля', 'кабелей')} — в одну клемму Wago входит до 5 проводов, нужны две клеммы с перемычкой.`
        });
      const gset = [...new Set([g.inp.w, ...g.outs.map(o => o.w)].map(w => w.group).filter(n => n != null))];
      if (gset.length > 1)
        issues.push({
          lvl: 'warn',
          msg: `Коробка: в одном соединении сходятся кабели разных групп (${gset.join(', ')}) — группы не сливаются, разделите соединения: на каждую группу своё.`
        });
      for (const o of g.outs)
        if (o.mm > g.inp.mm)
          issues.push({
            lvl: 'warn',
            msg: `Коробка: отходящий кабель №${o.w.id} (${o.mm} мм²) толще ввода №${g.inp.w.id} (${g.inp.mm} мм²) — ввод защищает только автомат линии, отходящий кабель не нагрузить на своё сечение.`
          });
    }
    const ser = jbSeries(B.ent),
      over = inc.length > ser.ent || inc.some(x => x.gof > ser.dmax);
    if (inc.length > ser.ent)
      issues.push({
        lvl: 'bad',
        msg: `В коробку ${ser.n} входит ${inc.length} ${plural(inc.length, 'кабель', 'кабеля', 'кабелей')}, а вводов у неё ${ser.ent}. Возьмите коробку с большим числом вводов (открытого монтажа — до 12) или разнесите соединения на две.`
      });
    else if (inc.some(x => x.gof > ser.dmax))
      issues.push({
        lvl: 'warn',
        msg: `Гофра шире ввода коробки ${ser.n} (до Ø${ser.dmax}) — возьмите коробку больше.`
      });
    const box = {
      key: B.n,
      ent: B.ent,
      p: B.p,
      inc,
      groups,
      series: ser,
      type: jbType(B.ent),
      over,
      issues,
      owner: Math.min(...inc.map(x => x.w.id))
    };
    // direction of each cable from the box (for the entries)
    for (const x of inc) {
      x.dir = [0, 0, 0];
      try {
        const R = wireRoute(x.w);
        const P3 = R && R.pts3;
        if (P3 && P3.length > 1) {
          const atA =
            Math.hypot(P3[0][0] - B.p.x, P3[0][1] - B.p.y) <
            Math.hypot(P3[P3.length - 1][0] - B.p.x, P3[P3.length - 1][1] - B.p.y);
          const s = atA ? P3 : P3.slice().reverse();
          let k = 1;
          while (k < s.length - 1 && Math.hypot(s[k][0] - s[0][0], s[k][1] - s[0][1], s[k][2] - s[0][2]) < 30) k++;
          const v = [s[k][0] - s[0][0], s[k][1] - s[0][1], s[k][2] - s[0][2]];
          const L = Math.hypot(...v) || 1;
          x.dir = v.map(c => c / L);
        }
      } catch (err) {}
    }
    JB.list.push(box);
    if (B.ent) JB.byDev.set(B.ent.id, box);
    else JB.byKey.set(B.n, box);
  }
}
/** Signature of a box for the 3D cache. */
export function jbSig(box) {
  if (!box) return '';
  return (
    box.series.k +
    '|' +
    box.groups.map(g => g.inp.w.id + ':' + g.outs.map(o => o.w.id).join(',')).join(';') +
    '|' +
    box.inc.map(x => x.dir.map(c => Math.round(c * 10)).join(',')).join(';')
  );
}
/** The connection table of a box for its panel. */
function jbPanelHTML(e) {
  const B = jbOfDev(e);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const tk = jbType(e),
    T = JB_T[tk];
  const sel = (attr, opts, v) =>
    `<select data-${attr} style="width:100%;background:var(--canvas);border:1px solid var(--line);border-radius:4px;padding:4px 6px;color:var(--fg)">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  let h = '<div class="sech">Вид коробки</div>';
  h += `<label class="fl">Вид${sel(
    'jt',
    Object.entries(JB_T).map(([k, t]) => [k, t.n]),
    tk
  )}</label>`;
  if (T.series.length > 1)
    h += `<label class="fl">Вводов${sel('jsz', [['auto', `по числу кабелей (сейчас ${jbSeries(e).ent})`], ...T.series.map(x => [x.k, `${x.ent} — ${x.n} мм, гофра до Ø${x.dmax} (${x.art})`])], e.jsz || 'auto')}</label>`;
  else
    h += `<div class="hint">${T.series[0].ent} ${plural(T.series[0].ent, 'ввод', 'ввода', 'вводов')}, ${T.series[0].n} мм — одна модель этого вида.</div>`;
  if (!B || !B.inc.length)
    return (
      h +
      '<div class="hint">К коробке не подключены кабели. Ведите провод к вводу коробки — точка привязки на её стороне.</div>'
    );
  h += `<div class="sech">Коробка ${B.series.n}, ${B.series.ent} ${plural(B.series.ent, 'ввод', 'ввода', 'вводов')}${B.over ? ' — <b style="color:var(--bad,#c0392b)">не хватает вводов</b>' : ''}</div>`;
  h += `<div class="hint">Занято вводов: ${B.inc.length} из ${B.series.ent} (${esc(B.series.art)}). Провод, приведённый к вводу, держит его; остальные занимают свободный ввод со своей стороны.</div>`;
  B.groups.forEach((g, gi) => {
    h += `<div class="jbg" style="border:1px solid var(--line);border-radius:6px;padding:6px 8px;margin:6px 0">`;
    h += `<div><b>Группа ${gi + 1}</b> · клемма Wago ${esc(g.clamp)} на каждую жилу (${esc(g.inp.cores)})</div>`;
    const fd = g.inp.far[0] === 'd' ? byId(+g.inp.far.slice(1)) : null;
    h += `<div>Ввод: кабель №${esc(g.inp.w.id)} ${esc(g.inp.w.cable)} — от «${esc(fd ? wn(fd) : 'узла на трассе')}»</div>`;
    h += '<div style="margin-left:10px">';
    for (const o of g.outs) {
      const sel =
        B.groups.length > 1
          ? ` <select data-jmap="${esc(o.w.id)}">${B.groups.map(q => `<option value="${q.inp.w.id}" ${q === g ? 'selected' : ''}>к вводу №${q.inp.w.id}</option>`).join('')}</select>`
          : '';
      h += `<div>→ №${esc(o.w.id)} ${esc(o.w.cable)}: ${o.devs.length} потреб., ${fmtNum(o.P / 1000, 2)} кВт${sel}</div>`;
    }
    if (!g.outs.length) h += '<div class="hint">отходящих кабелей нет</div>';
    h += '</div>';
    const pc = Math.round((100 * g.I) / g.Idop);
    const col = g.I > g.Idop ? '#c0392b' : g.I > 0.8 * g.Idop ? '#d68910' : 'inherit';
    h += `<div style="color:${col}">Нагрузка: ${fmtNum(g.P / 1000, 2)} кВт ≈ ${fmtNum(g.I, 1)} А из ${esc(g.Idop)} А (${pc} %)</div>`;
    h += '</div>';
  });
  for (const it of B.issues)
    h += `<div class="hint" style="color:${it.lvl === 'bad' ? '#c0392b' : '#d68910'}">${esc(it.msg)}</div>`;
  return h;
}
/** Panel bindings: reassigning an outgoing cable to another incoming one. */
function jbBind(el, e, changed) {
  const st = (k, v) => {
    e[k] = v;
    changed();
  };
  const t = el.querySelector('[data-jt]'),
    z = el.querySelector('[data-jsz]');
  if (t) t.onchange = () => st('jt', t.value);
  if (z) z.onchange = () => st('jsz', z.value);
  el.querySelectorAll('[data-jmap]').forEach(s => {
    s.onchange = () => {
      e.jmap = Object.assign({}, e.jmap || {}, { [s.dataset.jmap]: +s.value });
      changed();
    };
  });
}
/** Issues of all boxes. */
export function jbIssues(add_) {
  for (const B of jbAll()) for (const it of B.issues) add_(B.ent, it.lvl, it.msg, B.p);
  // joints of cables on the routes: they need a box placed by hand
  try {
    for (const nd of wireTopo().nodes || []) {
      if (S.ents.some(d => isBoxDev(d) && Math.hypot(d.p.x - nd.p.x, d.p.y - nd.p.y) < 200)) continue;
      const w = S.ents.find(
        x =>
          x.type === 'wire' &&
          [x.pts[0], x.pts[x.pts.length - 1]].some(q => Math.hypot(q.x - nd.p.x, q.y - nd.p.y) < 30)
      );
      if (w)
        add_(
          w,
          'warn',
          'Соединение кабелей на трассе без распаячной коробки: поставьте коробку (Щит, распаячная коробка) — к соединению нужен доступ.',
          nd.p
        );
    }
  } catch (err) {}
}
/** Specification rows: boxes by size and the clamps. */
export function jbSpec(put) {
  const L = jbAll();
  if (!L.length) return;
  const S_ = 'Электромонтаж: распаячные коробки';
  for (const B of L) {
    const T = JB_T[B.type] || JB_T.surf;
    const where = B.ent.kind === 'jbox' ? 'на стене' : T.flush ? 'в потолке' : 'на плите над потолком';
    put(
      S_,
      'jb' + B.series.k + where,
      {
        name: `Коробка распаячная ${T.n.toLowerCase()} ${B.series.n}, ${B.series.ent} ${plural(B.series.ent, 'ввод', 'ввода', 'вводов')} (${B.series.art}) — ${where}`,
        u: 'шт'
      },
      r => {
        r.q++;
        if (B.ent) r.ids.push(B.ent.id);
      }
    );
    for (const g of B.groups) {
      const n = g.wires > 5 ? 2 : 1;
      const t = g.wires > 5 ? '221-415' : g.clamp;
      put(S_, 'wg' + t, { name: `Клемма Wago ${t}`, u: 'шт' }, r => {
        r.q += n * g.inp.cores;
      });
    }
  }
}
/**
 * The frame of a box in plan coordinates: c — the centre of the lid face, u / v — along the sides, w — the lid normal
 * (outwards); the body goes from d = 0 to d = −h. d0 — the depth of the entries.
 */
export function jbFrame(box) {
  const s = box.series,
    e = box.ent,
    T = JB_T[box.type || jbType(e)] || JB_T.surf;
  const r = e.rot || 0;
  const u = [Math.cos(r), Math.sin(r), 0];
  let c, w, d0;
  if (e.kind === 'jbox') {
    // on the wall: flush — the lid in the plane of the finish; surface — the body on the finish, the lid out
    w = [Math.sin(r), -Math.cos(r), 0];
    const out = T.flush ? 0 : s.h;
    c = [e.p.x + w[0] * out, e.p.y + w[1] * out, devZEff(e) || 0];
    d0 = -s.h / 2;
  } else if (T.flush) {
    // in the ceiling: the lid in the plane of the ceiling (the slab or the plasterboard), the body goes up
    c = [e.p.x, e.p.y, jbMark(e)];
    w = [0, 0, -1];
    d0 = -s.h / 2;
  } else {
    // on the slab above the ceiling, the lid down; the entries at the height of the routes
    const g = Math.max(16, ...wiresAt(e).map(x => gofraFor(x.cable)));
    c = [e.p.x, e.p.y, jbMark(e) - 2 - s.h];
    w = [0, 0, -1];
    d0 = -s.h + g / 2 + 3;
  }
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const at = (a, b, d) => [
    c[0] + u[0] * a + v[0] * b + w[0] * d,
    c[1] + u[1] * a + v[1] * b + w[1] * d,
    c[2] + u[2] * a + v[2] * b + w[2] * d
  ];
  return { c, u, v, w, d0, flush: !!T.flush, at, A: s.a / 2, B: s.b / 2, H: s.h };
}
/**
 * The entries of a box: all the slots of the series ({a, b, sa, sb} — position and outward direction) and the slot of
 * each cable (by the side it comes from).
 */
export function jbEntries(box, F) {
  const s = box.series;
  const sides = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];
  const slots = [];
  sides.forEach(([sa, sb], i) => {
    const m = s.lay[i],
      L = sa ? 2 * F.B : 2 * F.A;
    for (let k = 0; k < m; k++) {
      const t = -L / 2 + (L * (k + 1)) / (m + 1);
      slots.push({ side: i, sa, sb, a: sa ? sa * F.A : t, b: sb ? sb * F.B : t, used: null });
    }
  });
  const dotv = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const order = box.inc
    .map(x => {
      const du = dotv(x.dir, F.u),
        dv = dotv(x.dir, F.v);
      return { x, du, dv, m: Math.max(Math.abs(du), Math.abs(dv)) };
    })
    .sort((p, q) => q.m - p.m);
  const of = new Map();
  // a cable drawn to an entry keeps it
  for (const o of order) {
    const z = o.x.port != null ? slots[o.x.port] : null;
    if (z && !z.used) {
      z.used = o.x;
      of.set(o.x, z);
    }
  }
  for (const o of order) {
    if (of.has(o.x)) continue;
    const pref = sides
      .map((sd, i) => ({ i, sc: sd[0] * o.du + sd[1] * o.dv }))
      .sort((p, q) => q.sc - p.sc)
      .map(z => z.i);
    let pick = null;
    for (const si of pref) {
      // the free slot of that side closest to the cable's line
      const fr = slots.filter(z => z.side === si && !z.used);
      if (fr.length) {
        pick = fr.sort((p, q) => Math.abs(p.a * o.dv - p.b * o.du) - Math.abs(q.a * o.dv - q.b * o.du))[0];
        break;
      }
    }
    if (!pick) continue;
    pick.used = o.x;
    of.set(o.x, pick);
  }
  return { slots, of };
}
/** The point of the entry of a cable (outside the cone), plan coordinates. */
export function jbEntryPt(box, x) {
  const F = jbFrame(box);
  const E = jbEntries(box, F).of.get(x);
  if (!E) return null;
  return F.at(E.a + E.sa * 9, E.b + E.sb * 9, F.d0);
}
/** The entries of a box device for snapping and routing: [{k, p (plan), z}] — the point outside each entry. */
export function jbPorts(e) {
  const box = { ent: e, p: e.p, series: jbSeries(e), type: jbType(e), inc: [] };
  const F = jbFrame(box);
  return jbEntries(box, F).slots.map((z, k) => {
    const q = F.at(z.a + z.sa * 9, z.b + z.sb * 9, F.d0);
    // outward in plan (none for the top / bottom entries of a wall box)
    const o = [F.u[0] * z.sa + F.v[0] * z.sb, F.u[1] * z.sa + F.v[1] * z.sb];
    const ol = Math.hypot(o[0], o[1]);
    return { k, p: { x: q[0], y: q[1] }, z: q[2], side: z.side, out: ol > 0.5 ? { x: o[0] / ol, y: o[1] / ol } : null };
  });
}
/** The entry of a box under the point p (plan), if any: {dev, k, p, z}. */
export function jbPortAt(p, tol = 30) {
  let best = null;
  for (const e of S.ents) {
    if (!isBoxDev(e) || !visible(e) || Math.hypot(e.p.x - p.x, e.p.y - p.y) > 400) continue;
    for (const q of jbPorts(e)) {
      const d = Math.hypot(q.p.x - p.x, q.p.y - p.y);
      if (d < tol && (!best || d < best.d)) best = { dev: e, k: q.k, p: q.p, z: q.z, d };
    }
  }
  return best;
}
/** 3D cache key part of a wire: the boxes it comes into (their contents change its conduit ends and the boxes it draws). */
export function jbWireKey(e) {
  try {
    return (
      '|jb' +
      jbAll()
        .filter(B => B.inc.some(x => x.w === e))
        .map(jbSig)
        .join('/')
    );
  } catch (err) {
    return '';
  }
}
/** The box devices get the model with their contents and the connection table. Called once by app/boot.js. */
export function initJunctionBoxes() {
  // the entries of the boxes are snap points (as the outlets of a manifold)
  const prev = snapHooks.ports;
  snapHooks.ports = (w, R) => {
    const out = prev ? prev(w, R) : [];
    for (const e of S.ents)
      if (isBoxDev(e) && visible(e) && Math.hypot(e.p.x - w.x, e.p.y - w.y) < R + 400)
        for (const q of jbPorts(e))
          if (Math.hypot(q.p.x - w.x, q.p.y - w.y) <= R)
            out.push({ p: P(q.p.x, q.p.y), z: q.z, n: 'ввод ' + (q.k + 1) });
    return out;
  };
  for (const k of ['jbox', 'jboxc'])
    if (DEVK[k]) {
      DEVK[k].mesh = e => {
        const B = jbOfDev(e);
        const c = Math.cos(-(e.rot || 0)),
          sn = Math.sin(-(e.rot || 0));
        // the device group stands at e.p turned by e.rot: plan coordinates back to its own
        const mb = MB((x, y, z) => {
          const dx = x - e.p.x,
            dy = y - e.p.y;
          return [dx * c - dy * sn, dx * sn + dy * c, z];
        });
        drawJunctionBox(mb, B);
        return meshGroup(mb.meshes(), { edges: false });
      };
      DEVK[k].panel = jbPanelHTML;
      if (k === 'jboxc') DEVK[k].k3 = e => jbMark(e);
      DEVK[k].bind = jbBind;
    }
}
