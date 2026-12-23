/**
 * blocks/hvac/clim-detail
 *
 * Details of the 3D models of the climate machines (to the catalogue sizes, few polygons; small parts are drawn only near the camera, `mb.lod('n')`):
 * an air conditioner — control board with terminals, drain spigot, revision hatch of the filter, service valves of the outdoor unit; a fan coil — heat
 * exchanger, air vent, drain pan and the piping of every circuit (ball valves, strainer, 2/3-way valve with an actuator, balancing valve);
 * an air handling unit — service panels with handles and locks, hinges, marked flows, board, supply-air sensor, condensate spigot with a trap.
 * The stubs of all pipes stand at the ports of `clim-ports`, so what is seen is what the pipes connect to.
 */
import { sysOf } from '../routing/index.js';
import { ACD, acCap, acDim, acExact, acOutF, acRec, acYRange } from './air-conditioners.js';
import { hvDim } from './air-units.js';
import { climCtl, climPorts, fcCircuits } from './clim-ports.js';

const CL_BRASS = '#c9a24a',
  CL_STEEL = '#aeb4bb',
  CL_DARK = '#3d4248',
  CL_GRAY = '#7d848c';
/** World point of a port, lifted by dz. */
const P3 = (q, dz = 0) => [q.p.x, q.p.y, q.z + dz];
/** Point k mm back from a port against its direction (inside the machine), lifted by dz. */
const OFF = (q, k, dz = 0) => [q.p.x - q.dir[0] * k, q.p.y - q.dir[1] * k, q.z - q.dir[2] * k + dz];
/** Colour of the stub of a kind of port. */
const STUB = {
  wsup: '#d36ac9',
  wret: '#8f6ad3',
  csup: '#2fb4d8',
  cret: '#2a7fa6',
  drain: '#e6e0b0',
  liq: CL_BRASS,
  gas: '#b87a3a',
  link: CL_DARK
};

/** Stubs of the pipes at the ports of a machine (a short pipe with a nut): the indoor ones, or with `outer` the service valves of the outdoor unit. */
function stubs(e, mb, outer) {
  const ps = climPorts(e);
  for (const q of ps) {
    if (!STUB[q.k] || !!q.out !== !!outer) continue;
    const r = Math.max(5, (q.d || 10) / 2);
    mb.tag(
      q.out
        ? `Сервисный клапан: ${q.n}`
        : q.k === 'drain'
          ? 'Слив конденсата (дренажный патрубок)'
          : q.k === 'link'
            ? 'Клеммы межблочного кабеля'
            : `Патрубок: ${q.n}`
    );
    const a = OFF(q, q.out ? 40 : 70),
      b = P3(q);
    mb.smooth(true);
    mb.tube(a, b, r, STUB[q.k], 14);
    mb.smooth(false);
    if (q.out || q.k === 'liq' || q.k === 'gas') {
      mb.lod('n');
      mb.tube(OFF(q, 30), OFF(q, 18), r + 5, q.out ? CL_BRASS : CL_STEEL, 8);
      if (q.out) mb.box(q.p.x - 16, q.p.y - 16, q.z + r, q.p.x + 16, q.p.y + 16, q.z + r + 22, CL_BRASS);
      mb.lod('');
    }
  }
}
/** Piping of a fan coil: for every circuit — ball valve, strainer on the supply, balancing valve and the 3-way valve with the actuator on the return, an air vent on top. */
function fcPiping(e, mb) {
  const ps = climPorts(e);
  mb.tag('Узел обвязки фанкойла');
  for (const c of fcCircuits(e)) {
    const sup = ps.find(q => q.k === (c === 'heat' ? 'wsup' : 'csup')),
      ret = ps.find(q => q.k === (c === 'heat' ? 'wret' : 'cret'));
    if (!sup || !ret) continue;
    const r = Math.max(8, sup.d / 2);
    const col = STUB[sup.k];
    for (const q of [sup, ret]) {
      mb.smooth(true);
      mb.tube(P3(q), OFF(q, -230), r, col, 12);
      mb.smooth(false);
    }
    // supply: ball valve (body + lever), strainer
    mb.tag('Кран шаровой');
    mb.tube(OFF(sup, -70), OFF(sup, -120), r + 6, CL_BRASS, 12);
    mb.lod('n');
    mb.box(
      sup.p.x - sup.dir[0] * -95 - 3,
      sup.p.y - sup.dir[1] * -95 - 36,
      sup.z + r + 6,
      sup.p.x - sup.dir[0] * -95 + 3,
      sup.p.y - sup.dir[1] * -95 + 36,
      sup.z + r + 12,
      '#d94a3d'
    );
    mb.lod('');
    mb.tag('Фильтр сетчатый');
    mb.tube(OFF(sup, -135), OFF(sup, -195), r + 7, CL_BRASS, 12);
    mb.tube(
      [sup.p.x - sup.dir[0] * -165, sup.p.y - sup.dir[1] * -165, sup.z],
      [sup.p.x - sup.dir[0] * -165, sup.p.y - sup.dir[1] * -165, sup.z - 45],
      r - 1,
      CL_STEEL,
      10
    );
    // return: balancing valve, 3-way valve with the actuator
    mb.tag('Клапан балансировочный');
    mb.tube(OFF(ret, -70), OFF(ret, -125), r + 6, '#3f7fb8', 12);
    mb.tag('Клапан 3-ходовой с сервоприводом');
    mb.tube(OFF(ret, -140), OFF(ret, -200), r + 6, CL_BRASS, 12);
    const A = OFF(ret, -170, r + 8),
      B = OFF(ret, -170, r + 80);
    mb.obox(A, B, 46, 46, '#e9ebed');
    mb.lod('n');
    mb.tag('Воздухоотводчик');
    const v = OFF(ret, -40);
    mb.tube([v[0], v[1], ret.z + r], [v[0], v[1], ret.z + r + 50], 8, CL_BRASS, 8);
    mb.lod('');
  }
}
/** Details of an indoor machine (air conditioner or fan coil) in the local frame helpers of acBuild: `box(x0,y0,z0,x1,y1,z1,col)`, `L_(x,y,z)`. */
export function acDetail(e, mb, box, L_, z) {
  const [w, d, h] = acDim(e);
  const fc = e.fc === 'water';
  const [y0, y1] = acYRange(e);
  const zb = e.kind === 'split' ? z + 40 : z;
  const yc = (y0 + y1) / 2;
  // a ducted unit by the drawing of its maker has the box, the panels and the unions in the model; one of an old project keeps the stubs where its pipes come
  if (acRec(e)) {
    if (!acExact(e)) stubs(e, mb, false);
    return;
  }
  mb.tag('Щиток управления (клеммник)');
  box(w / 2, yc - 55, zb + h * 0.3, w / 2 + 16, yc + 55, zb + h * 0.7, '#e1e4e8');
  mb.lod('n');
  mb.tag('Клеммник питания и управления');
  box(w / 2 + 16, yc - 40, zb + h * 0.38, w / 2 + 19, yc + 40, zb + h * 0.62, CL_DARK);
  for (let i = 0; i < 6; i++)
    box(w / 2 + 19, yc - 36 + i * 13, zb + h * 0.44, w / 2 + 22, yc - 28 + i * 13, zb + h * 0.56, CL_STEEL);
  mb.lod('');
  if (e.kind === 'duct' || e.kind === 'cassette') {
    mb.tag('Ревизионный люк фильтра');
    box(-w * 0.3, yc - d * 0.3, zb - 8, w * 0.3, yc + d * 0.3, zb, '#dfe2e6');
    mb.lod('n');
    mb.tag('Замки люка');
    for (const sx of [-1, 1]) box(sx * w * 0.3 - 14, yc - 10, zb - 14, sx * w * 0.3 + 14, yc + 10, zb - 8, CL_GRAY);
    mb.lod('');
  }
  if (e.kind === 'split' && e.mnt !== 'floor') {
    mb.tag('Выход трассы (проходка в стене)');
    box(-w / 2 + 40, -6, zb + 30, -w / 2 + 130, 0, zb + 100, CL_STEEL);
  }
  if (e.kind === 'split' && e.mnt === 'floor') {
    mb.tag('Напольно-потолочный блок: цоколь');
    box(-w / 2 + 20, 20, z - 40, w / 2 - 20, d - 20, z + 40, '#9aa1a9');
  }
  if (fc) {
    mb.tag('Теплообменник (змеевик с рёбрами)');
    box(-w / 2 + 20, y0 + 40, zb + 20, -w / 2 + 70, y1 - 40, zb + h - 20, '#b87a3a');
    mb.lod('n');
    for (let i = 0; i < 10; i++)
      box(
        -w / 2 + 20,
        y0 + 50 + i * ((y1 - y0 - 100) / 10),
        zb + 22,
        -w / 2 + 70,
        y0 + 52 + i * ((y1 - y0 - 100) / 10),
        zb + h - 22,
        '#d8dde2'
      );
    mb.lod('');
    mb.tag('Поддон конденсата (дренажный поддон)');
    box(-w / 2 + 10, y0 + 20, zb - 22, w / 2 - 10, y1 - 20, zb, '#e3e6ea');
    mb.tag('Слив конденсата (дренажный патрубок поддона)');
    box(-w / 2 - 28, y0 + (y1 - y0) * 0.85 - 10, zb - 20, -w / 2 + 10, y0 + (y1 - y0) * 0.85 + 10, zb - 4, CL_STEEL);
    fcPiping(e, mb);
  } else if (e.kind === 'duct' && (e.drain === 'pump' || !e.drain)) {
    // the pump of the drain is drawn by acBuild; here its spigot
    mb.tag('Слив конденсата (дренажный патрубок помпы)');
    box(w / 2 - 110, d - 80, z - 120, w / 2 - 90, d - 60, z - 88, '#e6e0b0');
  }
  stubs(e, mb, false);
}
/** Details of the outdoor unit: grille wires, service valves with caps, the terminal cover. Called with the local frame of the unit `ob(x0,y0,z0,x1,y1,z1,col)`. */
export function acOutDetail(e, mb, ob) {
  const cap = acCap(e);
  const [ow, od, oh] = ACD.out[cap];
  const OZ = acOutF(e).z;
  mb.lod('n');
  mb.tag('Решётка вентилятора: ребра');
  for (let i = 0; i < 6; i++)
    ob(
      -ow * 0.12 - 70 + i * 28,
      -od - 124,
      oh * 0.18 + OZ,
      -ow * 0.12 - 66 + i * 28,
      -od - 121,
      oh * 0.82 + OZ,
      CL_DARK
    );
  mb.lod('');
  mb.tag('Крышка клеммника (под ней межблочный кабель)');
  ob(ow / 2 - 12, -120 - od * 0.85, OZ + oh * 0.4, ow / 2, -120 - od * 0.55, OZ + oh * 0.7, '#d5d9de');
  stubs(e, mb, true);
}
/** Details of an air handling unit in its local frame (x along the length, the service side at y = −W/2): panels, handles, locks, hinges, marks of the flows, board, sensor, condensate. */
export function ahuDetail(e, mb, SP) {
  const [L, W, H] = hvDim(e);
  const sv = -W / 2;
  mb.tag('Панели обслуживания: ручки');
  mb.lod('n');
  for (const [x, zz] of [
    [-L / 2 + 70, H * 0.5],
    [L / 2 - 70, H * 0.5]
  ])
    mb.rbox(x - 7, sv - 26, zz - 70, x + 7, sv - 3, zz + 70, 3, CL_DARK);
  mb.tag('Панели обслуживания: замки');
  for (const x of [-L / 2 + 70, L / 2 - 70])
    mb.box(x + 14, sv - 10, H * 0.5 - 30, x + 34, sv - 3, H * 0.5 - 10, CL_STEEL);
  mb.tag('Панели обслуживания: петли');
  for (const zz of [60, H - 60])
    for (const x of [-L / 4 - 60, L / 4 + 60]) mb.box(x - 8, sv - 4, zz - 20, x + 8, sv, zz + 20, CL_GRAY);
  mb.lod('');
  mb.tag('Блок автоматики: дверца');
  mb.box(-L / 4 + 6, sv - 72, H / 2 - 82, L / 8 - 6, sv - 70, H / 2 + 82, '#4b5159');
  mb.lod('n');
  mb.tag('Блок автоматики: индикатор и замок');
  mb.box(-L / 4 + 30, sv - 74, H / 2 + 40, -L / 4 + 60, sv - 72, H / 2 + 56, '#3fbf6a');
  mb.box(L / 8 - 32, sv - 78, H / 2 - 6, L / 8 - 16, sv - 72, H / 2 + 6, CL_STEEL);
  mb.lod('');
  ahuMarks(e, mb, SP);
  mb.tag('Слив конденсата Ø32 (дренажный патрубок с сифоном, рекуператор)');
  const dx = -L / 2 + 160,
    dy = sv + 120;
  mb.smooth(true);
  mb.tube([dx, dy, 0], [dx, dy, -70], 16, '#e6e0b0', 12);
  mb.tube([dx, dy, -70], [dx + 50, dy, -110], 16, '#e6e0b0', 12);
  mb.tube([dx + 50, dy, -110], [dx + 100, dy, -70], 16, '#e6e0b0', 12);
  mb.smooth(false);
  mb.tag('Присоединительный клеммник питания и пульта');
  mb.lod('n');
  mb.box(L / 4 - 40, sv - 5, H * 0.2 - 30, L / 4 + 220, sv, H * 0.2 + 30, '#e1e4e8');
  mb.lod('');
  if (climCtl(e).wired) {
    mb.tag('Кабель пульта');
    mb.tube([L / 4 + 160, sv - 4, H * 0.2], [L / 4 + 160, sv - 120, H * 0.2], 4, CL_DARK, 6);
  }
}
/** Coloured bands with the names of the flows on the spigots of an air handling unit and the duct sensor of the supply air. */
export function ahuMarks(e, mb, SP) {
  mb.tag('Маркировка потоков');
  const NM = {
    oda: 'свежий воздух (улица)',
    eha: 'удаляемый воздух (улица)',
    sup: 'приток (в помещения)',
    eta: 'вытяжка (из помещений)'
  };
  for (const q of SP) {
    const col = q.role === 'sup' || q.role === 'oda' ? sysOf(e.sysS || '').col : sysOf(e.sysE || '').col;
    mb.tag(`Маркировка: ${NM[q.role] || q.role}`);
    // on the short spigot of a machine with its model the band is close to the end
    const k = q.ext != null ? [4, 14] : [30, 44];
    const a = [q.x - q.dir[0] * k[0], q.y - q.dir[1] * k[0], q.z - q.dir[2] * k[0]],
      b = [q.x - q.dir[0] * k[1], q.y - q.dir[1] * k[1], q.z - q.dir[2] * k[1]];
    mb.tube(
      a,
      b,
      q.ext != null ? (q.do || q.d) / 2 + 1.5 : q.d / 2 + 7,
      q.role === 'oda' || q.role === 'eha' ? '#8a9199' : col,
      24
    );
  }
  const ts = SP.find(q => q.role === 'sup');
  if (e.tsens !== false && ts) {
    mb.tag('Канальный датчик температуры притока');
    const bx = ts.x + ts.dir[0] * 140,
      by = ts.y + ts.dir[1] * 140,
      bz = ts.z + ts.dir[2] * 140;
    mb.lod('n');
    mb.box(bx - 14, by - 14, bz + ts.d / 2, bx + 14, by + 14, bz + ts.d / 2 + 30, '#e9ebed');
    mb.tube([bx, by, bz + ts.d / 2], [bx, by, bz - ts.d * 0.3], 3, CL_STEEL, 6);
    mb.lod('');
  }
}
