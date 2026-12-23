/**
 * blocks/hvac/clim-ports
 *
 * Connection points of the climate machines and their control: ports (water supply / return of a fan coil — heating T1/T2 and
 * cooling T11/T21, freon liquid / gas, condensate drain, power, control cable, inter-unit cable, supply-air sensor of an air handling unit), the
 * status «connected / not» of each one, plan marks, the «Управление» group (wired panel, IR remote, phone, BMS), the wired panel as a
 * device of kind `acrc`, the specification rows (piping of a fan coil, breaker and cable, remotes, Wi-Fi module, control cable) and the checks.
 *
 * The pipe command and the plan snaps see the ports through `portHooks.ext` of the routing block (as the ports of catalogue
 * instances), so the pipes of the plumbing block connect to them without this block importing it; the Wi-Fi coverage comes
 * through `climHooks.wifiAt`, set by the network block.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { TFONT, ctx } from '../../core/env.js';
import { P, dist } from '../../core/geom.js';
import { addEnt, eraseIds } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { libModel, libModelDef, libModelPut, libModelReady } from '../catalog/index.js';
import { placeOnWall } from '../commands/index.js';
import { CABLE_MAXA, DEVK, FAMS, LP, climHooks, portHooks } from '../routing/index.js';
import { cR, esc, xRows } from '../uikit/index.js';
import { pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { acPorts } from './ac-lines.js';
import { ACD, acCap, acDim, acExact, acOutF, acPipes, acPortW, acYRange, acZ } from './air-conditioners.js';
import { ahuGeo, hvDim, hvZ, powerNear, unitPower } from './air-units.js';

/** Pipe system → group of the system (a pipe connects to a port of its own group). */
const PIPE_G = { ot: 'ot', otr: 'ot', chs: 'ch', chr: 'ch', k: 'k' };
/** Colour and short name of a kind of port. */
const CL_PK = {
  wsup: { c: '#d36ac9' },
  wret: { c: '#8f6ad3' },
  csup: { c: '#2fb4d8' },
  cret: { c: '#2a7fa6' },
  drain: { c: '#58b88f', n: 'Др' },
  liq: { c: '#e6b800', n: 'Ж' },
  gas: { c: '#c9843a', n: 'Г' },
  link: { c: '#5d646c', n: 'МБ' },
  pwr: { c: '#c97cf0', n: '230 В' },
  ctl: { c: '#62c7f0', n: 'Упр' },
  sens: { c: '#9aa1a9', n: 'Д°' }
};
/** The catalogue of wired control panels: name, size of the face, whether it is a fan coil thermostat. */
const CTL_CAT = {
  w86: { n: 'Проводной пульт 86×86 (ЖК, 4 кнопки)', w: 86 },
  w120: { n: 'Проводной пульт 120×120 (сенсорный, таймер)', w: 120 },
  t86: { n: 'Термостат фанкойла 86×86 (3 скорости, лето/зима)', w: 86, fc: true }
};
/** Flags of the control of a machine: { wired, ir, wifi, bms, model } (empty object — nothing chosen). */
export const climCtl = e => e.ctl || {};
/** Whether the air conditioner entity is a fan coil (water). */
const isFc = e => e.type === 'ac' && e.fc === 'water';
/** Number of water circuits of a fan coil: 4-pipe — heating and cooling, otherwise one. */
export const fcCircuits = e =>
  isFc(e) ? (e.fcp === '4' ? ['heat', 'cool'] : [e.fcc === 'cool' ? 'cool' : 'heat']) : [];
/** Nominal pipe Ø of the water connections of a fan coil by its cooling power. */
const fcD = e => (acCap(e) >= 5 ? 20 : 16);
/** Breaker and cable of a unit by its power: { A, brk: 'C10', cab: 'ВВГнг(А)-LS 3×1,5' } (breaker ≥ 1,25 × current, cable holds the breaker). */
function climSupply(e) {
  const I = unitPower(e) / (230 * 0.9);
  // a compressor starts with a surge: an air conditioner takes C16 at least (as the check of the power point says)
  const A =
    [6, 10, 16, 20, 25, 32].find(a => a >= I * 1.25 && (a >= 16 || !(e.type === 'ac' && e.fc !== 'water'))) || 32;
  const mm =
    Object.keys(CABLE_MAXA)
      .sort((x, y) => x - y)
      .find(m => CABLE_MAXA[m] >= A) || '6';
  return { A, brk: 'C' + A, cab: `ВВГнг(А)-LS 3×${String(mm).replace('.', ',')}` };
}

/** Box of an indoor machine in its local frame with a helper to take the point at fractions along y and z. */
function acBox(e) {
  const D = acDim(e),
    z = acZ(e),
    [w, d, h] = D;
  const [y0, y1] = acYRange(e);
  let z0 = z;
  if (e.kind === 'split') z0 = z + 40;
  const z1 = z + h;
  return { w, d, h, y0, y1, z0, z1, at: (fy, fz) => [y0 + (y1 - y0) * fy, z0 + (z1 - z0) * fz] };
}
/** World direction of a local direction (dx, dy) of a unit, with the vertical part dz. */
function dirW(e, dx, dy, dz) {
  const o = LP(e, 0, 0),
    q = LP(e, dx, dy);
  return [q.x - o.x, q.y - o.y, dz];
}
/** One port: kind, system of pipe, Ø, point, height, direction, label. */
function mkPort(e, k, o) {
  const K = CL_PK[k] || {};
  const p = o.p || LP(e, o.x, o.y);
  const n = o.n || K.n || k;
  return {
    k,
    n,
    s: o.s || null,
    d: o.d || 0,
    p: P(p.x, p.y),
    z: o.z,
    dir: o.dir || [0, 0, 0],
    req: !!o.req,
    out: !!o.out,
    inst: e,
    port: true
  };
}
/** Water, drain, power and control ports of a fan coil, in the world. */
function fcPorts(e) {
  const B = acBox(e),
    out = [],
    d = fcD(e),
    circ = fcCircuits(e);
  const xL = -B.w / 2 - 40,
    xR = B.w / 2 + 10;
  const sys4 = { heat: ['ot', 'otr', 'wsup', 'wret'], cool: ['chs', 'chr', 'csup', 'cret'] };
  circ.forEach((c, i) => {
    const [s1, s2] = sys4[c];
    const fy = e.fcp === '4' ? (c === 'heat' ? 0.22 : 0.55) : 0.3;
    const k1 = e.fcp === '4' ? sys4[c][2] : 'wsup',
      k2 = e.fcp === '4' ? sys4[c][3] : 'wret';
    const [y, zl] = B.at(fy, 0.22),
      [, zh] = B.at(fy, 0.72);
    const yr = y + 50; // the return stands 50 mm aside of the supply: different points on the plan
    const nm = (s, t) => `${{ ot: 'Т1', otr: 'Т2', chs: 'Т11', chr: 'Т21' }[s]} ${t} Ø${d}`;
    out.push(
      mkPort(e, k1, { x: xL, y, z: zl, s: s1, d, n: nm(s1, 'подача'), dir: dirW(e, -1, 0, 0), req: true }),
      mkPort(e, k2, { x: xL, y: yr, z: zh, s: s2, d, n: nm(s2, 'обратка'), dir: dirW(e, -1, 0, 0), req: true })
    );
  });
  const [yd, zd] = B.at(0.85, 0.06);
  out.push(
    mkPort(e, 'drain', {
      x: xL,
      y: yd,
      z: zd,
      s: 'k',
      d: 20,
      n: 'Др Ø20 (поддон)',
      dir: dirW(e, -1, 0, 0),
      req: e.drain !== 'pump'
    })
  );
  const [yp, zp] = B.at(0.5, 0.5),
    [, zc] = B.at(0.5, 0.25);
  out.push(mkPort(e, 'pwr', { x: xR, y: yp, z: zp, n: '230 В (клеммник)', dir: dirW(e, 1, 0, 0), req: true }));
  out.push(
    mkPort(e, 'ctl', {
      x: xR,
      y: yp + 90,
      z: zc,
      n: 'Кабель управления',
      dir: dirW(e, 1, 0, 0),
      req: !!climCtl(e).wired
    })
  );
  return out;
}
/** Freon, drain, inter-unit cable, power and control ports of an indoor air conditioner and the valves of the outdoor unit. */
function acIndoorPorts(e) {
  const B = acBox(e),
    out = [],
    AP = acPorts(e),
    pp = acPipes(e),
    exact = !!acExact(e);
  const f = AP.freon;
  const at = (dy, dz) => {
    const o = LP(e, 0, 0),
      q = LP(e, 0, dy);
    return { p: P(f.p.x + (q.x - o.x), f.p.y + (q.y - o.y)), z: f.z + dz };
  };
  const dr = dirW(e, -1, 0, 0);
  if (exact) {
    // by the drawing: the tips of the unions, the outlet of the condensate, the cable entries of the electrical box
    const on = (k, id, o) => {
      const q = acPortW(e, id);
      out.push(mkPort(e, k, { p: q.p, z: q.z, dir: q.dir, ...o }));
    };
    const dd = acPortW(e, 'cond').d;
    on('liq', 'liq', { d: pp[2], n: `Ж ${pp[0]}`, req: true });
    on('gas', 'gas', { d: pp[3], n: `Г ${pp[1]}`, req: true });
    on('link', 'pwr', { n: 'МБ кабель', req: true });
    on('drain', 'cond', { s: 'k', d: dd, n: `Др Ø${dd}`, req: e.drain !== 'pump' });
    on('pwr', 'pwr', { n: '230 В (клеммник)', req: true });
    on('ctl', 'ctl', { n: 'Кабель управления', req: !!climCtl(e).wired });
  } else
    out.push(
      mkPort(e, 'liq', { ...at(-22, 0), d: pp[2], n: `Ж ${pp[0]}`, dir: dr, req: true }),
      mkPort(e, 'gas', { ...at(22, 0), d: pp[3], n: `Г ${pp[1]}`, dir: dr, req: true }),
      mkPort(e, 'link', { ...at(48, -18), n: 'МБ кабель', dir: dr, req: true }),
      mkPort(e, 'drain', {
        p: AP.drain.p,
        z: AP.drain.z,
        s: 'k',
        d: 16,
        n: 'Др Ø16',
        dir: [0, 0, -1],
        req: e.drain !== 'pump'
      })
    );
  if (!exact) {
    const [yp, zp] = B.at(0.5, 0.5),
      [, zc] = B.at(0.5, 0.25);
    out.push(
      mkPort(e, 'pwr', { x: B.w / 2 + 10, y: yp, z: zp, n: '230 В (клеммник)', dir: dirW(e, 1, 0, 0), req: true })
    );
    out.push(
      mkPort(e, 'ctl', {
        x: B.w / 2 + 10,
        y: yp + 90,
        z: zc,
        n: 'Кабель управления',
        dir: dirW(e, 1, 0, 0),
        req: !!climCtl(e).wired
      })
    );
  }
  const O = acOutF(e);
  if (O) {
    const [ow, od, oh] = ACD.out[acCap(e)];
    const w = (x, y, z) => ({ p: P(O.p.x + O.s.x * x + O.f.x * y, O.p.y + O.s.y * x + O.f.y * y), z: O.z + z });
    const dirO = [O.s.x, O.s.y, 0];
    out.push(
      mkPort(e, 'liq', {
        ...w(ow / 2 + 10, -120 - od * 0.25, 140),
        d: pp[2],
        n: `Ж ${pp[0]} (клапан)`,
        dir: dirO,
        out: true
      }),
      mkPort(e, 'gas', {
        ...w(ow / 2 + 10, -120 - od * 0.25, 195),
        d: pp[3],
        n: `Г ${pp[1]} (клапан)`,
        dir: dirO,
        out: true
      }),
      mkPort(e, 'link', { ...w(ow / 2 + 10, -120 - od * 0.7, oh * 0.55), n: 'МБ клеммник', dir: dirO, out: true })
    );
  }
  return out;
}
/** Power, control, sensor and condensate ports of an air handling unit (service side of the body). */
function ahuPorts(e) {
  const [L, W, H] = hvDim(e),
    z = hvZ(e),
    out = [];
  const g = ahuGeo(e);
  if (g) return ahuModelPorts(e, g, z);
  const sv = dirW(e, 0, -1, 0);
  out.push(
    mkPort(e, 'pwr', { x: L / 4, y: -W / 2 - 4, z: z + H * 0.2, n: '230 В (автоматика)', dir: sv, req: true }),
    mkPort(e, 'ctl', {
      x: L / 4 + 160,
      y: -W / 2 - 4,
      z: z + H * 0.2,
      n: 'Кабель пульта',
      dir: sv,
      req: !!climCtl(e).wired
    }),
    mkPort(e, 'sens', { x: -L / 4, y: -W / 2 - 4, z: z + H * 0.2, n: 'Датчик Т притока', dir: sv, req: false }),
    mkPort(e, 'drain', {
      x: -L / 2 + 160,
      y: -W / 2 + 120,
      z,
      s: 'k',
      d: 32,
      n: 'Др Ø32 (рекуператор)',
      dir: [0, 0, -1],
      req: true
    })
  );
  return out;
}
/** Ports of an air handling unit with the model of the maker (g — ahuGeo): the cable entries and the drain at their places on the drawing. */
function ahuModelPorts(e, g, z) {
  const at = (q, o) => mkPort(e, o.k, { x: q.x, y: q.y, z: z + q.z, dir: dirW(e, ...q.dir), ...o });
  const out = [
    at(g.pwr, { k: 'pwr', n: '230 В (кабельный ввод)', req: true }),
    at(g.ctl, { k: 'ctl', n: 'Кабель пульта', req: !!climCtl(e).wired })
  ];
  const sup = g.sp.find(q => q.role === 'sup');
  out.push(
    mkPort(e, 'sens', {
      x: sup.x + sup.dir[0] * 140,
      y: sup.y,
      z: z + sup.z + sup.d / 2,
      n: 'Датчик Т притока',
      dir: [0, 0, 1],
      req: false
    })
  );
  if (g.drain)
    out.push(at(g.drain, { k: 'drain', s: 'k', d: g.drain.d, n: `Др Ø${g.drain.d} (рекуператор)`, req: true }));
  return out;
}
/** The ports of a climate machine (a fan coil, an air conditioner with its outdoor unit, an air handling unit): [{ k, n, s, d, p, z, dir, req, out, inst, port }]; [] for anything else. */
export function climPorts(e) {
  try {
    if (e.type === 'ac') return isFc(e) ? fcPorts(e) : acIndoorPorts(e);
    if (e.type === 'hvu' && e.kind === 'ahu') return ahuPorts(e);
  } catch (err) {
    console.warn('climPorts', err);
  }
  return [];
}
/** Whether a point is at an end of a pipe of the group: returns { pipe } for an exact system, { wrong } for a pipe of another system of the same group of use. */
function pipeAt(q) {
  const g = PIPE_G[q.s];
  let wrong = null;
  for (const p of S.ents.filter(x => x.pts && PIPE_G[x.sys] === g)) {
    const a = p.pts[0],
      b = p.pts[p.pts.length - 1];
    if (!((a && dist(a, q.p) < 35) || (b && dist(b, q.p) < 35))) continue;
    if (p.sys === q.s) return { pipe: p };
    wrong = p;
  }
  return { wrong };
}
/** Whether a line (freon, drain) of the air conditioner `acl` type ends at the port. */
function aclAt(e, kind, q) {
  return query('acl', l => l.ac === e.id && l.kind === kind).some(l => {
    const a = l.pts[0],
      b = l.pts[l.pts.length - 1];
    return (a && dist(a, q.p) < 160) || (b && dist(b, q.p) < 160);
  });
}
/** The wired panel of a machine (a device of kind acrc), or undefined. */
const climPanelOf = e => S.ents.find(d => d.kind === 'acrc' && d.acu === e.id);
/**
 * Status of every port: [{ port, ok, why }] — ok where something is connected (a pipe of its system, a line of the machine, a built-in line
 * set, the power point, the panel), why — the text of what is wrong for a required port.
 */
function climPortStatus(e) {
  const out = [];
  const sepF = query('acl', l => l.ac === e.id && l.kind === 'freon').length > 0;
  for (const q of climPorts(e)) {
    let ok = true,
      why = '';
    if (q.k === 'wsup' || q.k === 'wret' || q.k === 'csup' || q.k === 'cret') {
      const r = pipeAt(q);
      ok = !!r.pipe;
      if (!ok) why = r.wrong ? `${q.n}: подключена труба другой системы` : `Не подключено: ${q.n}`;
    } else if (q.k === 'drain') {
      ok = !!pipeAt(q).pipe || aclAt(e, 'drain', q) || (!isFc(e) && e.type === 'ac');
      if (!ok) why = `Не подключено: ${q.n}`;
    } else if (q.k === 'liq' || q.k === 'gas' || q.k === 'link') {
      ok = !sepF || aclAt(e, 'freon', q) || !!q.out;
      if (!ok) why = `Не подключено: ${q.n} (линия фреона не доходит до патрубка)`;
    } else if (q.k === 'pwr') {
      ok = !!powerNear(e);
      if (!ok) why = `Не подключено: ${q.n}`;
    } else if (q.k === 'ctl') {
      ok = !climCtl(e).wired || !!climPanelOf(e);
      if (!ok) why = `Не подключено: ${q.n} (нет пульта)`;
    }
    out.push({ port: q, ok, why });
  }
  return out;
}
/** Ports of every visible climate machine for the routing block (snaps, pipe command). */
function allClimPorts() {
  const out = [];
  for (const e of S.ents)
    if ((e.type === 'ac' || (e.type === 'hvu' && e.kind === 'ahu')) && !e.hidden) out.push(...climPorts(e));
  return out;
}
portHooks.ext.push(allClimPorts);

/* ---------- plan ---------- */
/** Marks of the ports on the plan: a dot of the colour of the port (red ring where a required one is not connected) and the label when close. */
export function climDrawPorts(e, ghost) {
  if (ghost || view.k < 0.03) return;
  const st = climPortStatus(e);
  ctx.save();
  ctx.font = `9px ${TFONT}`;
  ctx.textAlign = 'left';
  // ports one over another on the plan: the captions go in a column
  const used = [];
  for (const { port: q, ok } of st) {
    const K = CL_PK[q.k] || { c: '#999' };
    const s = w2s(q.p),
      over = used.filter(u => Math.hypot(u.x - s.x, u.y - s.y) < 6).length;
    used.push(s);
    ctx.fillStyle = K.c;
    ctx.strokeStyle = !ok && q.req ? '#e8584f' : '#fff';
    ctx.lineWidth = !ok && q.req ? 2 : 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (view.k > 0.09) ctx.fillText(q.n, s.x + 5, s.y - 4 + over * 11);
  }
  ctx.restore();
}

/* ---------- checks ---------- */
/** Wi-Fi level at the machine for the phone module: { v } or null when the network block is not asked. */
function wifiLevel(e) {
  if (!climHooks.wifiAt) return null;
  const v = climHooks.wifiAt(e.p.x, e.p.y, (e.type === 'ac' ? acZ(e) : hvZ(e)) || 2000);
  return { v };
}
/** Checks of the ports and of the control of a machine: [[level, text]] — not connected water / drain / freon / control ports and the Wi-Fi coverage. */
export function climChecks(e) {
  const out = [];
  for (const s of climPortStatus(e))
    if (!s.ok && s.why && s.port.req && s.port.k !== 'pwr')
      out.push([isFc(e) && s.port.s && s.port.k !== 'drain' ? 'warn' : 'info', s.why]);
  const c = climCtl(e);
  if (c.wifi) {
    const w = wifiLevel(e);
    if (w && (w.v == null || w.v < -75))
      out.push([
        'warn',
        'Управление с телефона: в месте блока нет уверенного Wi-Fi (< −75 дБм) — поставьте точку доступа (блок «Сеть»).'
      ]);
    else if (!w) out.push(['info', 'Управление с телефона: проверьте покрытие Wi-Fi в месте блока (блок «Сеть»).']);
  }
  return out;
}

/* ---------- control: group of the properties and the wired panel ---------- */
/** Short text of the chosen ways of control for the head of the group. */
export function climCtlSummary(e) {
  const c = climCtl(e),
    t = [c.wired && 'пульт', c.ir && 'ИК', c.wifi && 'телефон', c.bms && 'BMS'].filter(Boolean);
  return t.length ? t.join(', ') : 'нет';
}
/** Rows of the «Управление» group: wired panel, IR remote, phone, BMS, the model of the panel, the state of the panel and the cable. */
export function climCtlRows(e) {
  const c = climCtl(e),
    pa = climPanelOf(e);
  const mods = Object.entries(CTL_CAT)
    .filter(([, m]) => !m.fc || isFc(e))
    .map(([k, m]) => [k, m.n]);
  const hint = t => `<dt></dt><dd class="hint">${esc(t)}</dd>`;
  return (
    xRows(e, [
      ['Проводной пульт (настенный)', 'ctl.wired', 'b'],
      ...(c.wired ? [['· модель пульта', 'ctl.model', 's', mods]] : []),
      ['ИК-пульт (дистанционный)', 'ctl.ir', 'b'],
      ['Управление с телефона (Wi‑Fi модуль)', 'ctl.wifi', 'b'],
      ['Центральный пульт / BMS (шлюз)', 'ctl.bms', 'b']
    ]) +
    (c.wired
      ? pa
        ? cR('Пульт', `на стене, кабель ${climCtlCable(e, pa).toFixed(1).replace('.', ',')} м`)
        : hint('Пульт не найден — снимите и поставьте галочку заново.')
      : '') +
    (c.wifi ? hint('Wi‑Fi модуль: строка спецификации; покрытие проверяется по блоку «Сеть».') : '')
  );
}
/** Length of the control cable between the machine and its wired panel, m (with 15 % and 1 m for the ends). */
function climCtlCable(e, pa) {
  const z0 = e.type === 'ac' ? acZ(e) : hvZ(e);
  const L = Math.hypot(dist(e.p, pa.p), (pa.z || 1500) - z0) * 1.15 + 1000;
  return Math.round(L / 100) / 10;
}
/** After the «Управление» flags changed: puts the wired panel on the nearest wall (a device `acrc` bound to the machine) or removes it; returns the panel or null. */
export function climSync(e) {
  const want = !!climCtl(e).wired;
  const have = S.ents.filter(d => d.kind === 'acrc' && d.acu === e.id);
  if (!want) {
    if (have.length) eraseIds(have.map(d => d.id));
    return null;
  }
  const mdl = CTL_CAT[climCtl(e).model] ? climCtl(e).model : isFc(e) ? 't86' : 'w86';
  if (have.length) {
    have[0].mdl = mdl;
    return have[0];
  }
  const pl = placeOnWall(P(e.p.x + 700, e.p.y), 'wall');
  return addEnt({
    type: 'dev',
    kind: 'acrc',
    p: pl.p,
    rot: pl.rot,
    z: 1500,
    host: pl.host,
    acu: e.id,
    mdl,
    layer: ensureLayer('Кондиционирование'),
    meta: { note: 'Пульт управления: ' + (e.name || (e.type === 'ac' ? 'кондиционер' : 'установка')) }
  });
}

/* ---------- specification ---------- */
/** Rows of the climate machine's specification that come from its ports and control (the piping of a fan coil, breaker and cable, remotes, modules, control cable). */
export function climSpec(e, put) {
  const S_ = e.type === 'hvu' ? 'Вентиляция' : 'Кондиционирование';
  const one = (k, name, u = 'шт', q = 1) =>
    put(S_, k, { name, u }, r => {
      r.q = Math.round((r.q + q) * 10) / 10;
      r.ids.push(e.id);
    });
  if (isFc(e)) {
    const d = fcD(e),
      n = fcCircuits(e).length;
    one('fcball' + d, `Узел обвязки фанкойла: кран шаровой Ø${d} (отсечной, на подаче и обратке)`, 'шт', 2 * n);
    one('fcstr' + d, `Узел обвязки фанкойла: фильтр сетчатый Ø${d} (на подаче)`, 'шт', n);
    one('fc3w' + d, `Узел обвязки фанкойла: клапан 3-ходовой Ø${d} с сервоприводом 230 В`, 'шт', n);
    one('fcbal' + d, `Узел обвязки фанкойла: клапан балансировочный Ø${d} (на обратке)`, 'шт', n);
    one('fchose' + d, `Узел обвязки фанкойла: подводка гибкая Ø${d} (нержавеющая, 0,5 м)`, 'шт', 2 * n);
    one('fcvent', 'Узел обвязки фанкойла: воздухоотводчик автоматический ½″', 'шт', n);
  }
  const sp = climSupply(e);
  one(
    'clsup' + sp.brk + sp.cab,
    `Автомат ${sp.brk} (1P) и кабель питания ${sp.cab} — на блок ≈ ${unitPower(e)} Вт`,
    'компл'
  );
  const c = climCtl(e);
  if (c.ir) one('clir', 'Пульт ИК (дистанционный)');
  if (c.wifi)
    one(
      'clwifi',
      isFc(e) ? 'Wi‑Fi модуль / шлюз управления фанкойлом с телефона' : 'Wi‑Fi модуль управления с телефона'
    );
  if (c.bms) one('clbms', 'Шлюз BMS (Modbus / KNX) для центрального управления');
  const pa = c.wired ? climPanelOf(e) : null;
  if (pa) one('clctlcab', 'Кабель управления пульта, экранированный 2×0,75, м', 'м', climCtlCable(e, pa));
}

/* ---------- the wired panel: a device kind ---------- */
/** Name of a wired panel by its model. */
const panelName = e => (CTL_CAT[e.mdl] || CTL_CAT.w86).n;
/** 3D model of the wired panel in the local frame of a wall device (the wall at y = 0, the face towards −y). */
function climPanelMesh(e) {
  const m = CTL_CAT[e.mdl] || CTL_CAT.w86,
    w = m.w,
    z = +e.z || 1500;
  const mb = MB();
  const rec = e.mdl === 'w120' ? libModelDef('hvac', 'acpanel') : null,
    pm = rec ? libModel(rec.id) : null;
  if (e.mdl === 'w120') {
    // the 120×120 panel is the model (Midea wall controller): the wall at y = 0, the face 20 mm into the room; the display
    // and the button field of its decal (not carried by the baker) are drawn flat on the face, proportions from the texture of the model
    if (pm) {
      mb.tag(`Пульт: ${m.n}`);
      libModelPut(mb, pm, ['body'], (x, y, zz) => [x, y, z + zz]);
      mb.tag('Пульт: дисплей');
      mb.box(-w * 0.47, -20.6, z - w * 0.13, w * 0.47, -20, z + w * 0.47, '#15181b');
      mb.box(-w * 0.4, -20.9, z - w * 0.065, w * 0.39, -20.6, z + w * 0.385, '#c9cdc6');
    }
    return meshGroup(mb.meshes(), { edges: true });
  }
  mb.tag('Пульт: монтажная рамка');
  mb.rbox(-w / 2 - 4, -8, z - w / 2 - 4, w / 2 + 4, 0, z + w / 2 + 4, 3, '#e9ebed');
  mb.tag(`Пульт: ${m.n}`);
  mb.rbox(-w / 2, -17, z - w / 2, w / 2, -8, z + w / 2, 4, '#f4f5f6');
  mb.tag('Пульт: дисплей');
  mb.box(-w * 0.34, -17.6, z + w * 0.02, w * 0.34, -17, z + w * 0.38, '#1f3a5c');
  mb.lod('n');
  mb.tag('Пульт: кнопки');
  for (let i = 0; i < 4; i++)
    mb.box(
      -w * 0.34 + i * w * 0.18,
      -17.5,
      z - w * 0.38,
      -w * 0.34 + i * w * 0.18 + w * 0.14,
      -17,
      z - w * 0.2,
      '#b9bec4'
    );
  mb.lod('');
  return meshGroup(mb.meshes(), { edges: true });
}
/** Plan symbol of the wired panel: a small square with «ПУ». */
function panelDraw(e, G) {
  const { r, L, col } = G;
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  pathPoly([L(-0.55 * r, 0), L(0.55 * r, 0), L(0.55 * r, 1.1 * r), L(-0.55 * r, 1.1 * r)]);
  ctx.stroke();
  const s = w2s(L(0, 0.55 * r));
  ctx.font = `${Math.max(7, Math.min(10, r * view.k * 0.8))}px ${TFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ПУ', s.x, s.y);
}
FAMS.cctl = { n: 'Пульт климата', cat: 'Кондиционирование' };
DEVK.acrc = {
  f: 'cctl',
  n: 'Пульт управления климатом (проводной)',
  kw: 'Пульт',
  mount: 'wall',
  z: 1500,
  pw: 0,
  box: 1,
  weak: true,
  specName: e => `${panelName(e)}, подрозетник`,
  mesh: climPanelMesh,
  draw: panelDraw,
  k3: e => [e.mdl, e.z, e.mdl === 'w120' ? libModelReady((libModelDef('hvac', 'acpanel') || {}).id) : null]
};
