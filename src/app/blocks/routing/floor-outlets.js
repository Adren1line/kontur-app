import { floorAt } from '../building/slabs/floors.js';
import { CUTK } from '../building/slabs/plan-cutters.js';
import { mkDevice } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { coverCfg } from '../finishes/floor-cover.js';
import { FIXK } from '../plumbing/fixtures.js';
import { DEVK, FAMS, LP } from './engineering-data.js';
import { esc } from '../uikit/dom.js';
import { cGrp, cR, xRows } from '../uikit/forms.js';
import { pathPoly } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { meshGroup } from '../view3d/scene.js';
import { view } from '../../core/document.js';
import { TAU, TFONT, ctx } from '../../core/env.js';
import { fmt } from '../../core/geom.js';
import { pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';

/**
 * mep/floor-outlets.js
 *
 * Floor outlets:
 *   - electrical (devices, family 'fout', mount 'floor'): floor boxes for 2…4 posts with any inserts
 *     (230 V sockets, RJ45, USB, TV, HDMI), pop-up socket blocks, round brass/steel floor sockets IP44, cable outlets
 *     from the floor (island, floor lamp, TV, appliances);
 *   - plumbing (fixture 'floorout'): cold / hot water and drain stubs coming out of the floor (kitchen island, a
 *     freestanding bath or basin), with ports for the pipes.
 * Boxes are flush with the finished floor (the lid can take the floor covering), the depth is checked against the
 * floor build-up; wet rooms need IP44+.
 */














/** inserts of floor boxes; m — modules (a post = 2 modules 22,5×45) */
const FLM = {
  sock: { n: 'Розетка 2К+З 230 В', m: 2, pw: 500, col: '#e9e9e6' },
  sockR: { n: 'Розетка 2К+З красная (выделенная линия)', m: 2, pw: 500, col: '#c94a3f' },
  rj45: { n: 'RJ45 cat.6', m: 1, weak: true, col: '#e9e9e6' },
  usb: { n: 'Зарядка USB A + C', m: 1, pw: 20, col: '#e9e9e6' },
  tv: { n: 'Розетка ТВ', m: 1, weak: true, col: '#e9e9e6' },
  hdmi: { n: 'HDMI', m: 1, weak: true, col: '#2d3136' },
  blank: { n: 'Заглушка', m: 1, col: '#d6d6d2' }
};
const FL_FIN = {
  steel: { n: 'Нержавеющая сталь', col: '#b8bdc2' },
  brass: { n: 'Латунь', col: '#c9a65a' },
  tray: { n: 'Под покрытие (лоток со вставкой пола)', col: null },
  plastic: { n: 'Пластик (серый)', col: '#8c9196' }
};
const FL_USE = {
  island: 'Кухонный остров',
  table: 'Стол / рабочее место',
  lamp: 'Торшер',
  tv: 'ТВ / медиа',
  appl: 'Техника',
  other: 'Прочее'
};
const FL_BOX = {
  2: { W: 240, D: 200, dep: 70 },
  3: { W: 300, D: 260, dep: 75 },
  4: { W: 320, D: 320, dep: 80 },
  6: { W: 380, D: 380, dep: 90 }
};
Object.assign(FAMS, { fout: { n: 'Напольная розетка / вывод', cat: 'Электрика' } });

function foOf(e) {
  if (!e.fo) {
    const k = e.kind;
    e.fo =
      k === 'flbox'
        ? { posts: 3, mods: [['sock'], ['sock'], ['rj45', 'usb']], fin: 'steel', ip: 'IP40' }
        : k === 'flpop'
          ? { n: 3, shape: 'rect', usb: true, fin: 'steel', ip: 'IP40' }
          : k === 'flround'
            ? { fin: 'brass', ip: 'IP44' }
            : { use: 'island', cable: 'ВВГнг(А)-LS 3×2,5', len: 1000 };
  }
  return e.fo;
}
/** Size of the device on the plan and its depth in the floor. */
function foDims(e) {
  const f = foOf(e);
  if (e.kind === 'flbox') return { ...(FL_BOX[f.posts] || FL_BOX[3]), round: false };
  if (e.kind === 'flpop')
    return f.shape === 'round'
      ? { W: 130, D: 130, dep: 110, round: true }
      : { W: 150 + (+f.n || 3) * 80, D: 150, dep: 110, round: false };
  if (e.kind === 'flround') return { W: 110, D: 110, dep: 65, round: true };
  return { W: 60, D: 60, dep: 0, round: true };
}
function foMods(e) {
  const f = foOf(e);
  if (e.kind === 'flbox') {
    const n = +f.posts || 3;
    const mods = (f.mods || []).slice(0, n);
    while (mods.length < n) mods.push(['sock']);
    return mods;
  }
  if (e.kind === 'flpop') {
    const r = [];
    for (let i = 0; i < (+f.n || 3); i++) r.push(['sock']);
    if (f.usb) r.push(['usb']);
    return r;
  }
  if (e.kind === 'flround') return [['sock']];
  return [];
}
const foCount = (e, k) => foMods(e).reduce((a, p) => a + p.filter(m => m === k).length, 0);
function foPw(e) {
  if (e.kind === 'flcab') return +e.pw || 0;
  return foMods(e).reduce((a, p) => a + p.reduce((b, m) => b + ((FLM[m] || {}).pw || 0), 0), 0);
}
function foChecks(e) {
  const out = [];
  const F = floorAt(e.p);
  const D = foDims(e);
  const build = F.ffl - (F.slabTop ?? 0);
  if (D.dep && F.zone && build + 0.5 < D.dep)
    out.push([
      'bad',
      `Глубина ${fmt(D.dep)} мм больше пирога пола ${fmt(build)} мм — нужна бетонируемая коробка в плите или выше стяжка.`
    ]);
  if (D.dep && !F.zone) out.push(['info', 'Нет зоны пола под устройством — глубину проверить нельзя.']);
  if (F.zone && F.zone.wet && foOf(e).ip !== 'IP44' && foOf(e).ip !== 'IP66' && e.kind !== 'flcab')
    out.push(['bad', 'Мокрая зона: нужен лючок IP44 и выше (уплотнение крышки).']);
  const fo = foOf(e);
  if (e.kind === 'flbox') {
    foMods(e).forEach((p, i) => {
      const m = p.reduce((a, k) => a + ((FLM[k] || {}).m || 1), 0);
      if (m > 2)
        out.push(['bad', `Пост ${i + 1}: ${m} модуля — в пост помещается 2 модуля (одна розетка или две вставки).`]);
    });
    if (foCount(e, 'sock') + foCount(e, 'sockR') && foMods(e).some(p => p.some(k => FLM[k] && FLM[k].weak)))
      out.push([
        'info',
        'Силовые и слаботочные вставки в одном лючке — нужна перегородка между отсеками (есть у Legrand, Simon, OBO).'
      ]);
  }
  if (fo.fin === 'tray' && F.zone) {
    const c = coverCfg(F.zone);
    if (c && (+c.th || 0) > 0 && (+c.th || 0) > 25)
      out.push(['warn', `Покрытие ${c.th} мм толще лотка крышки (до 25 мм).`]);
  }
  if (e.kind !== 'flcab' && e.group == null) out.push(['warn', 'Не задана группа щита.']);
  return out;
}

/* ---------- plan ---------- */
function foDraw(e, G) {
  const { r, L, col } = G;
  const D = foDims(e),
    p = e.p;
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  const sc = Math.max(1, (1.4 * r) / Math.max(D.W, D.D));
  const w = (D.W / 2) * sc,
    h = (D.D / 2) * sc;
  if (D.round) {
    const s = w2s(p);
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(5, w * view.k), 0, TAU);
    ctx.stroke();
  } else {
    pathPoly([L(-w, -h), L(w, -h), L(w, h), L(-w, h)]);
    ctx.stroke();
    pathPoly([L(-w * 0.8, -h * 0.8), L(w * 0.8, -h * 0.8), L(w * 0.8, h * 0.8), L(-w * 0.8, h * 0.8)]);
    ctx.stroke();
  }
  const s = w2s(p);
  ctx.font = `${Math.max(8, Math.min(11, r * view.k * 0.8))}px ${TFONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const t =
    e.kind === 'flcab'
      ? '⊙'
      : e.kind === 'flpop'
        ? '▲' + foCount(e, 'sock')
        : `${foCount(e, 'sock') + foCount(e, 'sockR') || ''}${foMods(e).some(p => p.some(k => FLM[k] && FLM[k].weak)) ? '+С' : ''}`;
  ctx.fillText(t, s.x, s.y);
  if (e.kind === 'flcab') {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 7, 0, TAU);
    ctx.stroke();
  }
}

/* ---------- 3D (local: x — along, y — across, origin at the centre, z absolute) ---------- */
function foMesh(e) {
  const mb = MB();
  const F = floorAt(e.p);
  const z = F.ffl;
  const D = foDims(e),
    fo = foOf(e);
  const finC = (FL_FIN[fo.fin] || {}).col || (F.zone ? coverCfg(F.zone).col || '#b39770' : '#b39770');
  mb.smooth(true);
  if (e.kind === 'flcab') {
    mb.tag('Вывод кабеля из пола (заглушка)');
    mb.cyl(0, 0, z, z + 4, 30, '#b8bdc2', 24);
    mb.tag(`Кабель ${fo.cable || ''}`);
    mb.tube([0, 0, z], [0, 0, z + (+fo.len || 1000) * 0.15], 6, '#f2f2f0', 10);
    mb.smooth(false);
    return meshGroup(mb.meshes(), { edges: false });
  }
  if (D.round) {
    mb.tag(`Корпус в полу (глубина ${D.dep} мм)`);
    mb.cyl(0, 0, z - D.dep, z - 2, D.W / 2 - 5, '#6d7278', 28);
    mb.tag(`Крышка: ${FL_FIN[fo.fin] ? FL_FIN[fo.fin].n : ''}`);
    mb.cyl(0, 0, z - 2, z + 3, D.W / 2, finC, 32);
    if (e.kind === 'flpop') {
      mb.tag('Выдвижной блок (поднят)');
      mb.cyl(0, 0, z + 3, z + 260, D.W / 2 - 15, '#cfd3d7', 28);
    }
    mb.smooth(false);
    return meshGroup(mb.meshes(), { edges: true });
  }
  const w = D.W / 2,
    h = D.D / 2;
  mb.tag(`Монтажная коробка в полу (глубина ${D.dep} мм)`);
  mb.box(-w + 10, -h + 10, z - D.dep, w - 10, h - 10, z - 6, '#6d7278');
  mb.tag(`Рамка лючка: ${FL_FIN[fo.fin] ? FL_FIN[fo.fin].n : ''}`);
  mb.box(-w, -h, z - 6, w, -h + 14, z + 2, '#b8bdc2');
  mb.box(-w, h - 14, z - 6, w, h, z + 2, '#b8bdc2');
  mb.box(-w, -h + 14, z - 6, -w + 14, h - 14, z + 2, '#b8bdc2');
  mb.box(w - 14, -h + 14, z - 6, w, h - 14, z + 2, '#b8bdc2');
  mb.tag(fo.fin === 'tray' ? 'Крышка-лоток со вставкой покрытия' : 'Крышка');
  mb.box(-w + 14, -h + 14, z - 6, w - 14, h - 14, z + (fo.fin === 'tray' ? 0 : 1), finC);
  if (e.kind === 'flpop') {
    mb.tag('Выдвижной блок розеток (поднят)');
    mb.box(-w + 20, -20, z, w - 20, 20, z + 140, '#cfd3d7');
    const mods = foMods(e);
    const step = (2 * w - 60) / Math.max(1, mods.length);
    mods.forEach((p, i) => {
      mb.tag(`Вставка: ${(FLM[p[0]] || FLM.sock).n}`);
      const x = -w + 30 + step * (i + 0.5);
      mb.box(x - 26, -22, z + 44, x + 26, -20, z + 96, (FLM[p[0]] || FLM.sock).col);
    });
  } else {
    // open lid view: the inserts sit in posts below the lid
    const mods = foMods(e);
    const n = mods.length,
      cols = n === 4 ? 2 : n === 6 ? 3 : n,
      rows = Math.ceil(n / cols);
    const cw = (2 * w - 40) / cols,
      ch = (2 * h - 40) / rows;
    mods.forEach((p, i) => {
      const cx = -w + 20 + cw * ((i % cols) + 0.5),
        cy = -h + 20 + ch * (Math.floor(i / cols) + 0.5);
      p.forEach((k, j) => {
        const M = FLM[k] || FLM.blank;
        const mw = M.m >= 2 ? 45 : 22.5;
        const off = p.length > 1 ? (j - (p.length - 1) / 2) * 23 : 0;
        mb.tag(`Вставка: ${M.n}`);
        mb.box(cx + off - mw / 2 + 1, cy - 22, z - 30, cx + off + mw / 2 - 1, cy + 22, z - 8, M.col);
      });
    });
  }
  mb.smooth(false);
  return meshGroup(mb.meshes(), { edges: true });
}

function foPanel(e) {
  const fo = foOf(e);
  const D = foDims(e);
  const F = floorAt(e.p);
  let rows = [];
  if (e.kind === 'flbox') {
    rows = [
      [
        'Постов',
        'fo.posts',
        's',
        [
          [2, '2'],
          [3, '3'],
          [4, '4'],
          [6, '6']
        ]
      ],
      ['Крышка', 'fo.fin', 's', Object.entries(FL_FIN).map(([k, v]) => [k, v.n])],
      [
        'Защита',
        'fo.ip',
        's',
        [
          ['IP40', 'IP40 (сухие помещения)'],
          ['IP44', 'IP44 (влажная уборка)'],
          ['IP66', 'IP66 (мокрая зона)']
        ]
      ]
    ];
  } else if (e.kind === 'flpop') {
    rows = [
      [
        'Розеток',
        'fo.n',
        's',
        [
          [2, '2'],
          [3, '3'],
          [4, '4']
        ]
      ],
      ['USB-зарядка', 'fo.usb', 'b'],
      [
        'Форма',
        'fo.shape',
        's',
        [
          ['rect', 'прямоугольный'],
          ['round', 'круглый']
        ]
      ],
      ['Крышка', 'fo.fin', 's', Object.entries(FL_FIN).map(([k, v]) => [k, v.n])],
      [
        'Защита',
        'fo.ip',
        's',
        [
          ['IP40', 'IP40'],
          ['IP44', 'IP44']
        ]
      ]
    ];
  } else if (e.kind === 'flround') {
    rows = [
      [
        'Отделка',
        'fo.fin',
        's',
        [
          ['brass', 'латунь'],
          ['steel', 'нержавеющая сталь']
        ]
      ],
      [
        'Защита',
        'fo.ip',
        's',
        [
          ['IP44', 'IP44'],
          ['IP66', 'IP66']
        ]
      ]
    ];
  } else {
    rows = [
      ['Назначение', 'fo.use', 's', Object.entries(FL_USE)],
      ['Кабель', 'fo.cable', 't'],
      ['Запас кабеля над полом, мм', 'fo.len', 'n'],
      ['Мощность потребителя, Вт', 'pw', 'n']
    ];
  }
  let posts = '';
  if (e.kind === 'flbox') {
    const opts = [
      ['sock', FLM.sock.n],
      ['sockR', FLM.sockR.n],
      ['rj45', 'RJ45'],
      ['rj45,rj45', '2 × RJ45'],
      ['rj45,usb', 'RJ45 + USB'],
      ['usb,usb', '2 × USB'],
      ['tv,rj45', 'ТВ + RJ45'],
      ['hdmi,rj45', 'HDMI + RJ45'],
      ['hdmi,usb', 'HDMI + USB'],
      ['blank', 'Заглушка']
    ];
    posts = foMods(e)
      .map((p, i) =>
        cR(
          `Пост ${i + 1}`,
          `<select data-fopost="${i}" aria-label="Пост ${i + 1}">${opts.map(([k, n]) => `<option value="${k}" ${p.join(',') === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
        )
      )
      .join('');
  }
  const ch = foChecks(e)
    .map(([l, m]) => `<dt></dt><dd class="${l}" style="text-align:left">${esc(m)}</dd>`)
    .join('');
  return cGrp(
    DEVK[e.kind].n,
    `${foCount(e, 'sock') + foCount(e, 'sockR') ? foCount(e, 'sock') + foCount(e, 'sockR') + ' роз.' : ''}`,
    xRows(e, rows) +
      posts +
      cR('Размер', `${fmt(D.W)}×${fmt(D.D)} мм, глубина ${fmt(D.dep)} мм`) +
      cR('Пирог пола', F.zone ? `${fmt(F.ffl - (F.slabTop ?? 0))} мм` : '—') +
      cR('Мощность', `${foPw(e)} Вт`) +
      (ch || cR('Проверки', '✓'))
  );
}
function foSpec(e, put) {
  const fo = foOf(e),
    D = foDims(e);
  const one = (k, name, q = 1, u = 'шт') =>
    put(k, { name, u }, r => {
      r.q += q;
      r.ids.push(e.id);
    });
  if (e.kind === 'flbox') {
    one('flbb' + fo.posts, `Коробка монтажная для лючка на ${fo.posts} поста, глубина ${D.dep} мм`);
    for (const [k, m] of Object.entries(FLM)) {
      const n = foCount(e, k);
      if (n && k !== 'blank') one('flm' + k, `Вставка в лючок: ${m.n}`, n);
    }
  }
  if (e.kind === 'flpop') one('flpb', `Коробка монтажная для выдвижного блока, глубина ${D.dep} мм`);
  if (e.kind === 'flround') one('flrb', 'Коробка монтажная напольной розетки Ø100');
  if (e.kind === 'flcab') {
    one('flcc', `Заглушка вывода кабеля из пола Ø60 (${FL_USE[fo.use] || ''})`);
    one('flcg', 'Гофра ПНД Ø20 для вывода из стяжки', 1, 'м');
  }
}
const foKind = (n, kw, extra) => ({
  f: 'fout',
  n,
  kw,
  mount: 'floor',
  z: 0,
  pw: 1500,
  box: 0,
  specName: e =>
    e.kind === 'flbox'
      ? `${n} на ${foOf(e).posts} поста, ${(FL_FIN[foOf(e).fin] || {}).n || ''}, ${foOf(e).ip}`
      : e.kind === 'flpop'
        ? `${n}: ${foOf(e).n} роз.${foOf(e).usb ? ' + USB' : ''}, ${foOf(e).shape === 'round' ? 'круглый' : 'прямоугольный'}`
        : e.kind === 'flround'
          ? `${n}, ${(FL_FIN[foOf(e).fin] || {}).n || ''}, ${foOf(e).ip}`
          : `${n} — ${FL_USE[foOf(e).use] || ''}, ${foOf(e).cable || ''}`,
  panel: e => foPanel(e),
  onSet: (e, p) => {
    if (p === 'fo.posts' || p === 'fo.n') e.pw = foPw(e);
  },
  draw: (e, G) => foDraw(e, G),
  mesh: e => foMesh(e),
  k3: e => [e.fo, floorAt(e.p).ffl, e.pw],
  spec: foSpec,
  checks: foChecks,
  bind: (root, e, after) => foBind(root, e, after),
  ...extra
});
Object.assign(DEVK, {
  flbox: foKind('Лючок напольный', 'Лючок'),
  flpop: foKind('Блок розеток выдвижной (pop-up)', 'Выдвижной'),
  flround: foKind('Розетка напольная круглая', 'Круглая', { pw: 500 }),
  flcab: foKind('Вывод кабеля из пола', 'Вывод', { pw: 2000 })
});
/** Binds the per-post selects of the floor box (called from the properties binder). */
function foBind(root, e, after) {
  root.querySelectorAll('[data-fopost]').forEach(
    s =>
      (s.onchange = () => {
        pushUndo();
        const fo = foOf(e);
        fo.mods = foMods(e).map(p => p.slice());
        fo.mods[+s.dataset.fopost] = s.value.split(',');
        e.pw = foPw(e);
        after();
      })
  );
}

/* ---------- plumbing: water / drain out of the floor ---------- */
function flOf(e) {
  const c = e.cfg || (e.cfg = {});
  return {
    hvs: c.hvs !== false,
    gvs: c.gvs !== false,
    k: c.k !== false,
    dw: +c.dw || 16,
    dk: +c.dk || 50,
    h: +c.h || 200,
    top: c.top || 'f',
    ins: c.ins !== false
  };
}
FIXK.floorout = {
  n: 'Выводы воды и канализации из пола',
  cat: 1,
  cfg: () => ({ hvs: true, gvs: true, k: true, dw: 16, dk: 50, h: 200, ins: true, top: 'f' }),
  ports: e => {
    const c = flOf(e);
    const r = [];
    if (c.hvs) r.push({ s: 'hvs', d: c.dw, x: -70, y: 0, z: -40, n: `В1 Ø${c.dw} из пола` });
    if (c.gvs) r.push({ s: 'gvs', d: c.dw, x: 70, y: 0, z: -40, n: `Т3 Ø${c.dw} из пола` });
    if (c.k) r.push({ s: 'k', d: c.dk, x: 0, y: 120, z: -60, n: `К1 Ø${c.dk} из пола` });
    return r;
  },
  plan: e => {
    const c = flOf(e);
    const r = [];
    if (c.hvs) r.push({ circ: [-70, 0, 14] });
    if (c.gvs) r.push({ circ: [70, 0, 14] });
    if (c.k) r.push({ circ: [0, 120, c.dk / 2 + 4] });
    return r;
  },
  build: (mb, e) => {
    const c = flOf(e);
    mb.smooth(true);
    for (const [s, x, col] of [
      ['hvs', -70, '#4a8ef0'],
      ['gvs', 70, '#e8584f']
    ]) {
      if (!c[s]) continue;
      mb.tag(`Вывод ${s === 'hvs' ? 'ХВС' : 'ГВС'} Ø${c.dw} из пола${c.ins ? ' в изоляции' : ''}`);
      mb.tube([x, 0, -40], [x, 0, c.h - 30], c.dw / 2 + (c.ins ? 6 : 0), col, 14);
      // a library connector (mb.fixTop of the fixture builder) or the factory rosette while it loads
      if (!(mb.fixTop && mb.fixTop(mb, x, c.h, c.dw, c.top))) {
        mb.tag('Водорозетка / кран шаровой ½″');
        mb.box(x - 16, -16, c.h - 30, x + 16, 16, c.h, '#c9a65a');
      }
    }
    if (c.k) {
      mb.tag(`Вывод канализации Ø${c.dk} из пола`);
      mb.tube([0, 120, -60], [0, 120, Math.min(c.h, 120)], c.dk / 2, '#a8adb2', 18);
      mb.tag('Заглушка канализации');
      mb.tube([0, 120, Math.min(c.h, 120)], [0, 120, Math.min(c.h, 120) + 12], c.dk / 2 + 3, '#d0d3d6', 18);
    }
    mb.smooth(false);
  },
  panel: () => [
    ['ХВС', 'cfg.hvs', 'b'],
    ['ГВС', 'cfg.gvs', 'b'],
    ['Канализация', 'cfg.k', 'b'],
    [
      'Диаметр воды',
      'cfg.dw',
      's',
      [
        [16, '16'],
        [20, '20']
      ]
    ],
    [
      'Диаметр канализации',
      'cfg.dk',
      's',
      [
        [40, '40'],
        [50, '50']
      ]
    ],
    ['Высота выводов над полом, мм', 'cfg.h', 'n'],
    [
      'Окончание вывода',
      'cfg.top',
      's',
      [
        ['f', 'внутренняя резьба ½″'],
        ['m', 'ниппель (наружная резьба) ½″'],
        ['n', 'накидная гайка']
      ]
    ],
    ['Изоляция труб', 'cfg.ins', 'b']
  ],
  info: e => {
    const c = flOf(e);
    return [
      'Выводы из пола',
      '',
      `${cR('Состав', [c.hvs && 'В1', c.gvs && 'Т3', c.k && 'К1'].filter(Boolean).join(' + ') || '—')}<dt></dt><dd class="hint" style="text-align:left">Трубы ведутся в стяжке (вода — в гофре/изоляции, канализация — с уклоном ≥ 3 % к стояку). Подключите трассы к точкам выводов.</dd>`
    ];
  },
  spec: e => {
    const c = flOf(e);
    const r = [];
    if (c.hvs || c.gvs)
      r.push([
        'flw' + c.dw,
        `Водорозетка (угольник настенный) ½″ под Ø${c.dw}`,
        (c.hvs ? 1 : 0) + (c.gvs ? 1 : 0),
        'шт'
      ]);
    if (c.hvs || c.gvs) r.push(['flv', 'Кран шаровой ½″ на вывод', (c.hvs ? 1 : 0) + (c.gvs ? 1 : 0), 'шт']);
    if (c.k) r.push(['flk' + c.dk, `Отвод 87° Ø${c.dk} + заглушка (вывод из пола)`, 1, 'компл']);
    return r;
  }
};

defineTools({
  fout: {
    command: { t: 'НАПОЛЬНАЯ', m: () => mkDevice('fout'), a: ['напольная', 'лючок', 'floorbox', 'вывод из пола'] },
    title: 'Напольная розетка / лючок / вывод · НАПОЛЬНАЯ',
    icon: '<rect x="3" y="6" width="14" height="10" rx="1"/><rect x="5.5" y="8.5" width="9" height="5"/><path d="M8 11h.01M12 11h.01"/>',
    help: 'Напольные устройства: лючок на 2–6 постов (розетки, RJ45, USB, ТВ, HDMI), выдвижной блок, круглая розетка, вывод кабеля. Ключевые слова: Лючок/Выдвижной/Круглая/Вывод/Группа.'
  }
});

/* floor boxes and pop-up outlets cut the screed and the covering */
for (const k of ['flbox', 'flpop', 'flround'])
  CUTK['dev:' + k] = (e, where) => {
    if (where !== 'floor' || !e.p) return null;
    const D = foDims(e);
    if (D.round) {
      const r = D.W / 2,
        q = [];
      for (let i = 0; i < 16; i++) q.push(LP(e, Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r));
      return q;
    }
    return [LP(e, -D.W / 2, -D.D / 2), LP(e, D.W / 2, -D.D / 2), LP(e, D.W / 2, D.D / 2), LP(e, -D.W / 2, D.D / 2)];
  };

