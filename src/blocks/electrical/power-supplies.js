/**
 * blocks/electrical/power-supplies
 *
 * Electrical outlets (электровыводы) on 230 / 24 / 48 V and the low-voltage power supply system: consumers on
 * 24/48 V are fed from power supplies placed in the apartment panel (DIN, Mean Well HDR), in a separate PSU box
 * (DIN enclosure or open shelf with IP67 units) or locally next to the consumer. psuPlan() packs consumers into
 * power supplies (≤ 80 % load), chooses the models and the cable cross-sections by voltage drop.
 */
import { S, documentState, view, visible } from '../../core/document.js';
import { TFONT, ctx } from '../../core/env.js';
import { fmtNum, plural } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { defineTools, mkDevice } from '../commands/index.js';
import { DEVK, FAMS } from '../routing/index.js';
import { cGrp, cR, esc, xRows } from '../uikit/index.js';
import { pathPoly, seg, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { dinArt } from './din-kinds.js';
import { ceilAt } from './lights.js';
import { TMK, TRK, trackMods, trackZ } from './tracks.js';

const EO_USE = {
  led: 'Светодиодная лента',
  lamp: 'Светильник',
  mirror: 'Зеркало с подсветкой',
  appl: 'Техника / прибор',
  heat: 'Подогрев (зеркало, полотенцесушитель)',
  other: 'Прочее'
};
const EO_VOLT = { 230: '230 В (сеть)', 24: '24 В DC', 48: '48 В DC' };
/** Where the power supply of a low-voltage consumer is: in the panel, in a PSU box (its id) or next to it. */
const PSU_PLACE = { panel: 'В квартирном щите (DIN)', local: 'Рядом с потребителем (в потолке / нише)' };
const PB_MOUNT = { wall: 'На стене', niche: 'В нише', ceiling: 'За потолком (нужен люк)', cabinet: 'В шкафу / мебели' };
const PB_TYPE = { din: 'Щиток с DIN-рейкой (БП на DIN)', open: 'Открытая полка (БП IP67)' };

/** Mean Well series used for the selection (rated power at 24 V; 48 V versions exist for these sizes). */
const PSU_DIN = [
  { m: 'Mean Well HDR-15', P: 15, mod: 1 },
  { m: 'Mean Well HDR-30', P: 30, mod: 2 },
  { m: 'Mean Well HDR-60', P: 60, mod: 3 },
  { m: 'Mean Well HDR-100', P: 92, mod: 4 },
  { m: 'Mean Well HDR-150', P: 150, mod: 6 },
  { m: 'Mean Well SDR-240', P: 240, mod: 4 },
  { m: 'Mean Well SDR-480', P: 480, mod: 6 }
];
const PSU_IP = [
  { m: 'Mean Well LPV-35', P: 35, L: 148 },
  { m: 'Mean Well LPV-60', P: 60, L: 162 },
  { m: 'Mean Well LPV-100', P: 100, L: 190 },
  { m: 'Mean Well LPV-150', P: 150, L: 210 },
  { m: 'Mean Well HLG-240H', P: 240, L: 244 },
  { m: 'Mean Well HLG-320H', P: 320, L: 252 }
];
const LOADMAX = 0.8; // power supplies are loaded to ≤ 80 %
const RHO = 0.0175; // copper, Ω·mm²/m
const SECT = [0.75, 1, 1.5, 2.5, 4, 6];
const AMP = { 0.75: 10, 1: 12, 1.5: 16, 2.5: 21, 4: 27, 6: 34 }; // two-core cable, open / in a conduit, А

Object.assign(FAMS, { eout: { n: 'Электровывод', cat: 'Электрика' } });

function eoOf(e) {
  if (!e.eo) e.eo = { volt: 24, use: 'led', psu: 'panel', du: 5 };
  return e.eo;
}
export const isLV = e => !!(e && e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].lv && DEVK[e.kind].lv(e));

/* ---------- device kinds ---------- */
const eoutKind = (n, kw, mount, z) => ({
  f: 'eout',
  n,
  kw,
  mount,
  z,
  pw: 20,
  box: mount === 'wall' ? 1 : 0,
  lv: e => +eoOf(e).volt < 230,
  specName: e => `${n}, ${EO_VOLT[eoOf(e).volt] || ''} — ${EO_USE[eoOf(e).use] || ''}`,
  panel: e => eoutPanel(e),
  onSet: (e, p) => {
    if (p === 'eo.volt' && +e.eo.volt >= 230 && e.group == null) e.group = S.elec.cur || 1;
  },
  draw: (e, G) => drawEout(e, G),
  mesh: e => eoutMesh(e),
  k3: e => [e.eo, e.pw]
});
Object.assign(DEVK, {
  eoutW: eoutKind('Электровывод настенный', 'Настенный', 'wall', 2000),
  eoutC: eoutKind('Электровывод потолочный', 'Потолочный', 'ceil'),
  eoutN: eoutKind('Электровывод в нишу / мебель', 'Ниша', 'wall', 900),
  psubox: {
    f: 'eq',
    n: 'Щиток блоков питания 24/48 В',
    kw: 'БП',
    mount: 'wall',
    z: 2100,
    pw: 0,
    panel: e => psuboxPanel(e),
    draw: (e, G) => drawPsuBox(e, G),
    mesh: e => psuboxMesh(e),
    k3: e => [e.pb, psuPlan().byTarget.get(e.id)],
    access: e =>
      pbOf(e).mount === 'ceiling'
        ? 'Блоки питания за потолком — нужен люк ≥ 400×400 к щитку БП (обслуживание, замена)'
        : null,
    specName: e => `Щиток блоков питания (${PB_TYPE[pbOf(e).type]})`
  }
});
function pbOf(e) {
  if (!e.pb) e.pb = { mount: 'wall', type: 'din' };
  return e.pb;
}

/* ---------- consumers and the plan ---------- */
/** Efficiency of a power supply (input power = load / PSU_EFF): the one number of the plan of power supplies and of the group load of a LED strip. */
export const PSU_EFF = 0.9;
const PC = { v: -1, plan: null };
function consumers() {
  const out = [];
  for (const e of S.ents) {
    if (e.type === 'dev' && isLV(e) && visible(e)) {
      const eo = eoOf(e);
      out.push({
        id: e.id,
        e,
        P: +e.pw || 0,
        U: +eo.volt,
        target: eo.psu || 'panel',
        p: e.p,
        z: devZ(e),
        du: +eo.du || 5
      });
    }
    // any element with its own low-voltage load (LED lines of shelves and niches)
    const X = XT[e.type];
    if (X && X.lvLoad && visible(e)) {
      let L = null;
      try {
        L = X.lvLoad(e);
      } catch (err) {
        L = null;
      }
      if (L && L.P > 0) out.push({ id: e.id, e, ...L });
    }
    if (e.type === 'track' && e.psu && e.psu !== 'own' && visible(e)) {
      const K = TRK[e.kind] || TRK.mag48;
      if (K.volt >= 230) continue;
      const pw = trackMods(e).reduce((a, m) => a + (+m.pw || (TMK[m.kind] || {}).pw || 0), 0);
      out.push({ id: e.id, e, P: pw, U: K.volt, target: e.psu, p: e.pts[0], z: trackZ(e), du: 5, track: true });
    }
  }
  return out;
}
const devZ = e => (DEVK[e.kind].mount === 'ceil' ? ceilAt(e.p) : e.z || DEVK[e.kind].z || 0);
function targetPos(t, c) {
  if (t === 'panel') {
    const pd = S.ents.find(x => x.type === 'dev' && x.kind === 'panel');
    return pd ? { p: pd.p, z: pd.z || 1700, ok: true } : { p: c.p, z: c.z, ok: false };
  }
  if (t === 'local') return { p: c.p, z: c.z, ok: true, local: true };
  const b = byId(+t);
  return b ? { p: b.p, z: b.z || 2100, ok: true } : { p: c.p, z: c.z, ok: false };
}
const seriesFor = t =>
  t === 'local' ? PSU_IP : t === 'panel' ? PSU_DIN : pbOf(byId(+t) || {}).type === 'open' ? PSU_IP : PSU_DIN;
/** Cross-section for a two-core low-voltage line: voltage drop ≤ du % and current ≤ ampacity. */
function lvCable(P, U, Lm, du = 5) {
  const I = P / U;
  for (const S_ of SECT) {
    const dU = (200 * Lm * I * RHO) / (S_ * U);
    if (dU <= du && I <= AMP[S_]) return { S: S_, I, dU, ok: true };
  }
  const S_ = SECT[SECT.length - 1];
  return { S: S_, I, dU: (200 * Lm * I * RHO) / (S_ * U), ok: false };
}
export function psuPlan() {
  if (PC.v === documentState.docVer && PC.plan) return PC.plan;
  const groups = new Map();
  for (const c of consumers()) {
    const k = c.target + '|' + c.U;
    (groups.get(k) || groups.set(k, []).get(k)).push(c);
  }
  const psus = [],
    lines = [],
    issues = [];
  for (const [k, L] of groups) {
    const [target, U] = [k.split('|')[0], +k.split('|')[1]];
    const series = seriesFor(target);
    const maxP = series[series.length - 1].P * LOADMAX;
    // first-fit decreasing; local supplies are one per consumer
    const bins = [];
    for (const c of L.slice().sort((a, b) => b.P - a.P)) {
      if (c.P > maxP) {
        // too big for one supply: feed the consumer in sections, one power supply per section
        const n = target === 'local' ? 1 : Math.ceil(c.P / maxP);
        c.n = n;
        for (let i = 0; i < n; i++) bins.push({ load: Math.round((c.P / n) * 10) / 10, cs: [c], full: true });
        issues.push({
          id: c.id,
          lvl: n > 1 ? 'warn' : 'bad',
          msg:
            n > 1
              ? `Мощность ${c.P} Вт больше, чем у одного БП серии (${series[series.length - 1].m}) с запасом 20 % — потребитель разделён на ${n} ${plural(n, 'участок', 'участка', 'участков')}, каждый со своим БП и линией.`
              : `Мощность ${c.P} Вт больше, чем у самого мощного БП (${series[series.length - 1].m}) с запасом 20 % — разделите нагрузку или питайте из щитка БП.`
        });
        continue;
      }
      let b = target === 'local' ? null : bins.find(b => !b.full && b.load + c.P <= maxP);
      if (!b) bins.push((b = { load: 0, cs: [] }));
      b.load += c.P;
      b.cs.push(c);
    }
    for (const b of bins) {
      const model = series.find(m => m.P * LOADMAX >= b.load) || series[series.length - 1];
      psus.push({
        target,
        U,
        model,
        load: b.load,
        cs: b.cs.map(c => c.id),
        Pin: Math.round((b.load / PSU_EFF) * 10) / 10
      });
    }
    for (const c of L) {
      const T = targetPos(target, c);
      if (!T.ok)
        issues.push({
          id: c.id,
          lvl: 'bad',
          msg:
            target === 'panel'
              ? 'Потребитель 24/48 В: в проекте нет щита — поставьте щит или щиток блоков питания.'
              : 'Указанный щиток блоков питания не найден.'
        });
      const ceil = S.ceil || 2700;
      const Lm = T.local
        ? 0.5
        : (Math.abs(T.p.x - c.p.x) + Math.abs(T.p.y - c.p.y) + Math.abs(ceil - T.z) + Math.abs(ceil - c.z)) / 1000 +
          0.5;
      const n = c.n || 1,
        Pl = c.P / n; // a consumer split into sections has one line per section
      const cab = lvCable(Pl, c.U, Lm, c.du);
      for (let i = 0; i < n; i++)
        lines.push({ id: c.id, target, U: c.U, P: Math.round(Pl * 10) / 10, L: Lm, sec: n > 1 ? i + 1 : 0, ...cab });
      if (!cab.ok)
        issues.push({
          id: c.id,
          lvl: 'bad',
          msg: `Линия ${c.U} В ${Math.round(Pl)} Вт, ${fmtNum(Lm, 1)} м: падение напряжения ${fmtNum(cab.dU, 1)} % даже при сечении ${cab.S} мм² — перенесите БП ближе (щиток БП / рядом с потребителем) или поднимите напряжение до 48 В.`
        });
      if (T.local)
        issues.push({
          id: c.id,
          lvl: 'info',
          msg: 'Блок питания рядом с потребителем: оставьте к нему доступ (люк в потолке / съёмная панель).'
        });
    }
  }
  const byTarget = new Map(); // 'panel' | 'local' | psu box id → power supplies
  for (const p of psus) {
    const key = p.target === 'panel' || p.target === 'local' ? p.target : +p.target;
    if (!byTarget.has(key)) byTarget.set(key, []);
    byTarget.get(key).push(p);
  }
  PC.plan = { psus, lines, issues, byTarget };
  PC.v = documentState.docVer;
  return PC.plan;
}
/** DIN modules of power supplies that go into the apartment panel (used by buildPanel). */
export function panelPsuModules() {
  return (psuPlan().byTarget.get('panel') || []).map(p => ({
    k: 'psu' + p.model.mod,
    r: `${p.U} В ${p.model.P} Вт`,
    label: p.cs.map(id => '№' + id).join(', ')
  }));
}

/* ---------- PSU box: assembly like the panel ---------- */
const PB_BOXES = [4, 6, 8, 12, 18, 24, 36];
function psuboxLayout(e) {
  const pb = pbOf(e),
    ps = psuPlan().byTarget.get(e.id) || [];
  const nOut = ps.reduce((a, p) => a + p.cs.length, 0);
  if (pb.type === 'open') {
    const W = Math.max(
        300,
        ps.reduce((a, p) => a + (p.model.L || 160) + 30, 30)
      ),
      H = 200;
    return {
      open: true,
      ps,
      nOut,
      W,
      H,
      D: 60,
      items: ps.map(p => ({ n: `${p.model.m}-${p.U}`, w: p.model.L || 160 }))
    };
  }
  const items = [
    { k: 'in', n: 'Клеммы ввода L / N / PE', w: 2 },
    { k: 'mcb', n: 'Автомат 1P C6 (питание БП)', w: 1 },
    ...ps.map(p => ({ k: 'psu', n: `${p.model.m}-${p.U}`, w: p.model.mod, p })),
    { k: 'out', n: `Клеммы выхода (${nOut} лин.)`, w: Math.max(1, Math.ceil((nOut * 2 * 5.2) / 17.5)) }
  ];
  const used = items.reduce((a, i) => a + i.w, 0);
  const box = PB_BOXES.find(b => b >= used) || 36;
  const per = box <= 12 ? box : box === 18 ? 18 : box === 24 ? 12 : 18;
  const rows = Math.ceil(box / per);
  const W = per * 17.5 + 70,
    H = rows * 125 + 70,
    D = 100;
  let r = 0,
    x = 0;
  const placed = items.map(it => {
    if (x + it.w > per) {
      r++;
      x = 0;
    }
    const q = { ...it, row: r, x };
    x += it.w;
    return q;
  });
  return { open: false, ps, nOut, box, per, rows, W, H, D, items: placed, used };
}
function psuboxSvg(e) {
  const L = psuboxLayout(e);
  const k = 280 / Math.max(L.W, 1);
  let s = `<svg viewBox="0 0 ${L.W * k + 2} ${L.H * k + 2}" style="width:100%;max-width:300px;background:#f4f2ee;border:1px solid var(--line)">`;
  s += `<rect x="1" y="1" width="${L.W * k}" height="${L.H * k}" rx="4" fill="#e8e6e1" stroke="#8a8f96"/>`;
  if (L.open) {
    let x = 15;
    for (const it of L.items) {
      s += `<rect x="${x * k}" y="${60 * k}" width="${it.w * k}" height="${60 * k}" fill="#9aa3ad" stroke="#555"/><text x="${(x + it.w / 2) * k}" y="${95 * k}" font-size="8" text-anchor="middle">${esc(it.n.replace('Mean Well ', ''))}</text>`;
      x += it.w + 30;
    }
  } else
    for (const it of L.items) {
      const x = (35 + it.x * 17.5) * k,
        y = (35 + it.row * 125 + 17) * k,
        w = it.w * 17.5 * k,
        h = 90 * k;
      const col = it.k === 'psu' ? '#8d949c' : it.k === 'mcb' ? '#2b2f35' : it.k === 'in' ? '#c8a24a' : '#5d8fd6';
      s += `<rect x="${x}" y="${y}" width="${w - 1}" height="${h}" fill="${col}" stroke="#333" stroke-width=".6"/><text x="${x + w / 2}" y="${y + h + 9}" font-size="7" text-anchor="middle">${esc(it.k === 'psu' ? it.n.replace('Mean Well ', '') : it.k === 'mcb' ? 'C6' : it.k === 'in' ? 'ввод' : 'выход')}</text>`;
    }
  return s + '</svg>';
}

/* ---------- properties ---------- */
export function targetOptions(e) {
  const boxes = S.ents.filter(x => x.type === 'dev' && x.kind === 'psubox');
  return [...Object.entries(PSU_PLACE), ...boxes.map(b => [String(b.id), `Щиток БП №${b.id}`])];
}
function eoutPanel(e) {
  const eo = eoOf(e),
    lv = +eo.volt < 230;
  const rows = [
    ['Напряжение', 'eo.volt', 's', Object.entries(EO_VOLT)],
    ['Назначение', 'eo.use', 's', Object.entries(EO_USE)],
    ['Мощность, Вт', 'pw', 'n']
  ];
  let info = '';
  if (lv) {
    rows.push(['Блок питания', 'eo.psu', 's', targetOptions(e)], ['Допустимое падение напряжения, %', 'eo.du', 'n']);
    const P = psuPlan();
    const ln = P.lines.find(l => l.id === e.id),
      ps = P.psus.find(p => p.cs.includes(e.id));
    if (ln)
      info += cR(
        'Линия',
        `ПВС 2×${String(ln.S).replace('.', ',')} · ${fmtNum(ln.L, 1)} м · ${fmtNum(ln.I, 2)} А · ΔU ${fmtNum(ln.dU, 1)} %`
      );
    if (ps)
      info += cR(
        'Блок питания',
        `${ps.target === 'panel' ? 'в щите, ' + ps.U + ' В' : ps.model.m + '-' + ps.U} (${ps.model.P} Вт), нагрузка ${Math.round((ps.load / ps.model.P) * 100)} %`
      );
    for (const i of P.issues.filter(i => i.id === e.id)) info += `<dt></dt><dd class="${i.lvl}">${esc(i.msg)}</dd>`;
  } else info += cR('Питание', `от группы ${e.group ?? '—'} (кабель 230 В как у розеточной линии)`);
  return cGrp('Электровывод', `${EO_VOLT[eo.volt] || ''}`, xRows(e, rows) + info);
}
function psuboxPanel(e) {
  const L = psuboxLayout(e);
  const rows = xRows(e, [
    ['Размещение', 'pb.mount', 's', Object.entries(PB_MOUNT)],
    ['Исполнение', 'pb.type', 's', Object.entries(PB_TYPE)]
  ]);
  const list =
    L.ps
      .map(p => cR(`${p.model.m}-${p.U}`, `${p.load} / ${p.model.P} Вт · ${p.cs.map(id => '№' + id).join(', ')}`))
      .join('') || cR('Блоков питания', 'нет — назначьте этот щиток потребителям 24/48 В');
  const size = L.open
    ? `открытая полка ≈ ${Math.round(L.W)}×${L.H} мм`
    : `корпус на ${L.box} мод. · ${Math.round(L.W)}×${L.H}×${L.D} мм`;
  return cGrp('Щиток блоков питания', size, rows + list + `<dt></dt><dd>${psuboxSvg(e)}</dd>`);
}

/* ---------- plan symbols ---------- */
function drawEout(e, G) {
  const { p, r, L, col } = G;
  const eo = eoOf(e);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  pathPoly([L(-0.55 * r, 0), L(0.55 * r, 0), L(0.55 * r, 1.1 * r), L(-0.55 * r, 1.1 * r)]);
  ctx.stroke();
  seg(L(0, 1.1 * r), L(0, 1.9 * r));
  pathPoly([L(-0.25 * r, 1.6 * r), L(0, 1.95 * r), L(0.25 * r, 1.6 * r)], false);
  ctx.stroke();
  const s = w2s(L(0, 0.55 * r));
  ctx.font = `${Math.max(8, Math.min(11, r * view.k * 0.9))}px ${TFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(+eo.volt >= 230 ? '~' : String(eo.volt), s.x, s.y);
}
function drawPsuBox(e, G) {
  const { r, L, col } = G;
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  pathPoly([L(-1.1 * r, 0), L(1.1 * r, 0), L(1.1 * r, 0.9 * r), L(-1.1 * r, 0.9 * r)]);
  ctx.stroke();
  const s = w2s(L(0, 0.45 * r));
  ctx.font = `${Math.max(8, Math.min(11, r * view.k * 0.8))}px ${TFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('БП', s.x, s.y);
}

/* ---------- 3D ---------- */
function eoutMesh(e) {
  const mb = MB();
  const eo = eoOf(e),
    z = e.z || 0;
  const cable = +eo.volt >= 230 ? '#f2f2f0' : '#c0392b';
  mb.smooth(true);
  if (DEVK[e.kind].mount === 'ceil') {
    mb.tag('Вывод кабеля из потолка');
    mb.cyl(0, 0, z - 8, z, 40, '#f4f4f2', 24);
    mb.tag(`Кабель ${EO_VOLT[eo.volt]}`);
    mb.tube([0, 0, z - 8], [0, 0, z - 160], 4, cable, 10);
  } else {
    mb.tag('Рамка с выводом кабеля');
    mb.box(-42, -10, z - 42, 42, 0, z + 42, '#f4f4f2');
    mb.tag(`Кабель ${EO_VOLT[eo.volt]}`);
    mb.tube([0, -10, z], [0, -120, z], 4, cable, 10);
  }
  mb.smooth(false);
  return meshGroup(mb.meshes(), { edges: false });
}
function psuboxMesh(e) {
  const L = psuboxLayout(e),
    z = e.z || 2100,
    mb = MB();
  if (L.open) {
    mb.tag('Полка под блоки питания');
    mb.box(-L.W / 2, -L.D, z - 10, L.W / 2, 0, z, '#d8d0c2');
    let x = -L.W / 2 + 30;
    for (const it of L.items) {
      mb.tag(`Блок питания ${it.n}`);
      mb.box(x, -50, z, x + it.w, -10, z + 40, '#9aa3ad');
      x += it.w + 30;
    }
  } else {
    mb.tag(`Щиток DIN на ${L.box} ${plural(L.box, 'модуль', 'модуля', 'модулей')}`);
    mb.box(-L.W / 2, -L.D, z - L.H / 2, L.W / 2, 0, z + L.H / 2, '#eceae6');
    mb.tag('Дверца (прозрачная)');
    mb.box(-L.W / 2 + 5, -L.D - 3, z - L.H / 2 + 5, L.W / 2 - 5, -L.D, z + L.H / 2 - 5, '#cfe0ee', 0.35);
    for (const it of L.items) {
      const x0 = -L.W / 2 + 35 + it.x * 17.5,
        zt = z + L.H / 2 - 35 - it.row * 125 - 17;
      mb.tag(it.n);
      mb.box(
        x0,
        -L.D + 5,
        zt - 90,
        x0 + it.w * 17.5 - 0.6,
        -L.D + 70,
        zt,
        it.k === 'psu' ? '#8d949c' : it.k === 'mcb' ? '#2b2f35' : it.k === 'in' ? '#c8a24a' : '#5d8fd6'
      );
    }
  }
  return meshGroup(mb.meshes(), { edges: true });
}

/* ---------- specification and checks ---------- */
export function psuSpec(put) {
  const P = psuPlan();
  if (!P.psus.length) return;
  const S_ = 'Электрика: блоки питания 24/48 В';
  for (const p of P.psus)
    put(
      S_,
      'psu' + p.model.m + p.U,
      {
        // the devices of the panel carry no maker (the rule of the owner of 2026-12-24): the internal article
        name:
          p.target === 'panel'
            ? `Блок питания на DIN ${p.U} В ${p.model.P} Вт, ${dinArt({ k: 'psu' + p.model.mod, r: `${p.U} В ${p.model.P} Вт` })} — в щите`
            : `Блок питания ${p.model.m}-${p.U} (${p.U} В, ${p.model.P} Вт)${p.target === 'local' ? ' — у потребителя' : ' — в щитке БП'}`,
        u: 'шт'
      },
      r => {
        r.q++;
        r.ids.push(...p.cs);
      }
    );
  for (const b of S.ents.filter(x => x.type === 'dev' && x.kind === 'psubox')) {
    const L = psuboxLayout(b);
    if (!L.ps.length) continue;
    if (!L.open) {
      put(S_, 'pbox' + L.box, { name: `Щиток пластиковый на DIN, ${L.box} мод.`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(b.id);
      });
      put(S_, 'pbmcb', { name: 'Автомат 1P C6 (питание БП в щитке)', u: 'шт' }, r => r.q++);
      put(
        S_,
        'pbterm',
        { name: 'Клемма на DIN WAGO 2002 (выход НН, 2 на линию)', u: 'шт' },
        r => (r.q += L.nOut * 2 + 3)
      );
    }
  }
  const panelPs = P.byTarget.get('panel') || [];
  if (panelPs.length)
    put(S_, 'pmcb', { name: 'Автомат 1P C6 в щите (питание блоков питания)', u: 'шт' }, r => (r.q = 1));
  const byS = new Map();
  for (const l of P.lines) byS.set(l.S, (byS.get(l.S) || 0) + l.L);
  for (const [s, L] of byS)
    put(S_, 'lvc' + s, { name: `Кабель ПВС 2×${String(s).replace('.', ',')} (линии НН, +10 %)`, u: 'м' }, r => {
      r.q += Math.round(L * 1.1 * 10) / 10;
    });
}
export function psuIssues(add_) {
  const P = psuPlan();
  for (const i of P.issues) {
    const e = byId(i.id);
    if (e) add_(e, i.lvl, i.msg, e.p || (e.pts && e.pts[0]));
  }
  const pd = S.ents.find(x => x.type === 'dev' && x.kind === 'panel');
  if (pd && S.x.panel && S.x.panel.mods) {
    const want = panelPsuModules().length,
      have = S.x.panel.mods.filter(m => /^psu/.test(m.k)).length;
    if (want !== have)
      add_(
        pd,
        'warn',
        `Блоков питания в щите по расчёту ${want}, в составе щита ${have} — пересоберите щит (вкладка «Щит» → «Собрать автоматически»).`,
        pd.p
      );
  }
}

/* ---------- tools ---------- */
defineTools({
  eout: {
    command: { t: 'ЭЛЕКТРОВЫВОД', m: () => mkDevice('eout'), a: ['eout', 'вывод', 'электровывод'] },
    title: 'Электровывод 230 / 24 / 48 В · ВЫВОД',
    icon: '<rect x="6" y="3" width="8" height="8"/><path d="M10 11v6M7.5 14.5L10 17l2.5-2.5"/>',
    help: 'Электровывод: точка у стены или на потолке. Напряжение 230 / 24 / 48 В, мощность и назначение — в свойствах; блок питания 24/48 В подбирается сам.'
  }
});
