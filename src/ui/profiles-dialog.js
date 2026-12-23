/**
 * ui/profiles-dialog.js
 *
 * Profiles dialog.
 */
import { PK, profLibGet, profReady } from '../blocks/building/index.js';
import {
  EVR_PROFILES,
  FG_PROFILES,
  evrFind,
  evrInfoHtml,
  evrThumb,
  fgFind,
  fgInfoHtml,
  fgThumb,
  profilesPush,
  profilesSet
} from '../blocks/finishes/index.js';
import { parseDXF, readFile } from '../blocks/io/index.js';
import { esc, log, openWindow } from '../blocks/uikit/index.js';
import { hexA } from '../blocks/view2d/index.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S, uiHooks } from '../core/document.js';
import { $, TAU } from '../core/env.js';
import { fmt, plural } from '../core/geom.js';
import { changed, pushUndo } from '../core/history.js';
import { query } from '../core/query.js';

/* profiles dialog */
let prSel = null,
  prFind = '',
  prPick = null,
  prView = null,
  prHover = null;
/* ---------- snaps on the section: the DXF is just a set of lines — points are taken only from its geometry ---------- */
const PRSN = {
  end: 'Конец',
  pt: 'Точка DXF',
  cen: 'Центр дуги',
  int: 'Пересечение',
  mid: 'Середина',
  near: 'На линии'
};
/** Applies a point transform to the drawing lines and arc centers of a profile. */
function prMapGeo(p, f) {
  if (p.lines)
    p.lines = p.lines.map(l => {
      const o = { ...l, p: l.p.map(f) };
      if (l.v) o.v = l.v.map(f);
      return o;
    });
  if (p.centers) p.centers = p.centers.map(f);
  delete p._snapC;
}
/** The lines of a section: those of the DXF, or the outline when the profile has none. */
function prLines(p) {
  return p.lines && p.lines.length ? p.lines : [{ p: p.pts.concat([p.pts[0]]), v: p.pts.concat([p.pts[0]]) }];
}
/** Snap candidates of a profile (cached by its geometry): [{k, q}] and the straight pieces for «on the line». */
function prSnapSet(p) {
  const key = JSON.stringify([
    p.pts.length,
    p.pts[0],
    (p.lines || []).length,
    p.lines && p.lines[0] && p.lines[0].p[0]
  ]);
  if (p._snapC && p._snapC.key === key) return p._snapC;
  const pts = [],
    segs = [];
  const add = (k, q) => {
    if (!pts.some(o => o.k === k && Math.abs(o.q[0] - q[0]) < 0.01 && Math.abs(o.q[1] - q[1]) < 0.01))
      pts.push({ k, q });
  };
  for (const l of prLines(p)) {
    const P_ = l.p;
    for (let i = 0; i + 1 < P_.length; i++) segs.push([P_[i], P_[i + 1]]);
    if (l.arc) {
      if (!l.circ) {
        add('end', P_[0]);
        add('end', P_[P_.length - 1]);
        add('mid', P_[Math.floor(P_.length / 2)]);
      }
    } else {
      const V = l.v || P_;
      V.forEach(q => add('end', q));
      // the middle of every straight piece between true vertices
      let j = 0;
      for (let i = 0; i + 1 < V.length; i++) {
        while (j < P_.length && (Math.abs(P_[j][0] - V[i][0]) > 0.01 || Math.abs(P_[j][1] - V[i][1]) > 0.01)) j++;
        const n = P_[j + 1];
        if (n && Math.abs(n[0] - V[i + 1][0]) < 0.01 && Math.abs(n[1] - V[i + 1][1]) < 0.01)
          add('mid', [(V[i][0] + n[0]) / 2, (V[i][1] + n[1]) / 2]);
      }
    }
  }
  for (const q of p.extra || []) add('pt', q);
  for (const q of p.centers || []) add('cen', q);
  // intersections of the pieces (ends that only touch are already ends)
  const S_ = segs.length > 900 ? segs.slice(0, 900) : segs;
  for (let i = 0; i < S_.length; i++)
    for (let j = i + 1; j < S_.length; j++) {
      const [a, b] = S_[i],
        [c, d] = S_[j];
      const r = [b[0] - a[0], b[1] - a[1]],
        s2 = [d[0] - c[0], d[1] - c[1]],
        den = r[0] * s2[1] - r[1] * s2[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - a[0]) * s2[1] - (c[1] - a[1]) * s2[0]) / den,
        u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) continue;
      const q = [a[0] + r[0] * t, a[1] + r[1] * t];
      if (pts.some(o => o.k === 'end' && Math.abs(o.q[0] - q[0]) < 0.05 && Math.abs(o.q[1] - q[1]) < 0.05)) continue;
      add('int', q);
    }
  Object.defineProperty(p, '_snapC', {
    enumerable: false,
    writable: true,
    configurable: true,
    value: { key, pts, segs }
  });
  return p._snapC;
}
/** The snap under the cursor (screen px): points first, then the nearest point on a line. */
function prSnap(p, sx, sy) {
  if (!prView) return null;
  const C = prSnapSet(p),
    V = prView,
    R = 12;
  const pri = { end: 0, pt: 0, cen: 1, int: 1, mid: 2 };
  let best = null,
    bs = Infinity;
  for (const o of C.pts) {
    const s = V.to(o.q),
      d = Math.hypot(s[0] - sx, s[1] - sy);
    if (d > R) continue;
    const sc = d + pri[o.k] * 3;
    if (sc < bs) {
      bs = sc;
      best = o;
    }
  }
  if (best) return best;
  let nd = 8;
  for (const [a, b] of C.segs) {
    const A = V.to(a),
      B = V.to(b),
      dx = B[0] - A[0],
      dy = B[1] - A[1],
      L2 = dx * dx + dy * dy;
    if (!L2) continue;
    const t = Math.max(0, Math.min(1, ((sx - A[0]) * dx + (sy - A[1]) * dy) / L2));
    const d = Math.hypot(A[0] + dx * t - sx, A[1] + dy * t - sy);
    if (d < nd) {
      nd = d;
      best = { k: 'near', q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
    }
  }
  return best;
}
/** Snap marker in the usual CAD shapes. */
function prMark(g, k, x, y) {
  const r = 6;
  g.save();
  g.strokeStyle = '#ffd34d';
  g.lineWidth = 2;
  g.beginPath();
  if (k === 'end') g.rect(x - r, y - r, 2 * r, 2 * r);
  else if (k === 'mid') {
    g.moveTo(x, y - r - 1);
    g.lineTo(x + r + 1, y + r);
    g.lineTo(x - r - 1, y + r);
    g.closePath();
  } else if (k === 'int') {
    g.moveTo(x - r, y - r);
    g.lineTo(x + r, y + r);
    g.moveTo(x + r, y - r);
    g.lineTo(x - r, y + r);
  } else if (k === 'cen') {
    g.arc(x, y, r, 0, TAU);
    g.moveTo(x - 3, y);
    g.lineTo(x + 3, y);
    g.moveTo(x, y - 3);
    g.lineTo(x, y + 3);
  } else if (k === 'pt') {
    g.moveTo(x, y - r - 1);
    g.lineTo(x + r + 1, y);
    g.lineTo(x, y + r + 1);
    g.lineTo(x - r - 1, y);
    g.closePath();
  } else {
    g.moveTo(x - r, y - r);
    g.lineTo(x + r, y - r);
    g.lineTo(x - r, y + r);
    g.lineTo(x + r, y + r);
    g.closePath();
  }
  g.stroke();
  g.restore();
}
const prUsage = id =>
  query('door', e => e.cfg && (e.cfg.frame.prof === id || e.cfg.ext.prof === id || e.cfg.casing.prof === id)).length;
/** Opens the section profiles window (built on the first call, not at start) and selects the profile `id`. */
export function openProfiles(id) {
  prSel = id || prSel || S.profiles[0].id;
  prWindow();
  $('#prdlg').hidden = false;
  renderProfiles();
}
/** Builds the profiles window once: the DXF import button in the header, the list of profiles on the left, the editor of the chosen one in the main pane. */
function prWindow() {
  if ($('#prdlg')) return;
  const w = openWindow({
    id: 'prdlg',
    title: 'Профили сечений',
    size: 'xl',
    cls: 'prwin',
    closeId: 'prClose',
    actions: [
      {
        n: 'Импорт DXF…',
        id: 'prImp',
        a: () => {
          $('#dxfIn').value = '';
          $('#dxfIn').click();
        }
      }
    ],
    left: '<div id="prlist"></div>',
    body: '<div id="preditor"></div>'
  });
  w.el.querySelector('#prlist').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]');
    if (b) {
      prSel = b.dataset.id;
      prPick = null;
      renderProfiles();
    }
  });
}
/** The buttons of the library sections that fit the search text, with a miniature of the section. */
function prLibList() {
  let g = '';
  return [...evrFind(prFind), ...fgFind(prFind)]
    .map(p => {
      const h = p.group !== g ? `<div class="grp">${esc((g = p.group))}</div>` : '';
      return (
        h +
        `<button class="${p.id === prSel ? 'on' : ''}" data-id="${esc(p.id)}" title="${esc(p.name)}">` +
        (p.lib === 'fergipps' ? fgThumb(p, 44, 32) : evrThumb(p, 44, 32)) +
        `<span>${esc(p.lib === 'fergipps' ? p.name : p.art)}</span><span class="cnt">${p.h == null ? '' : `${Number(p.h)}×${Number(p.d)}`}</span></button>`
      );
    })
    .join('');
}
function renderProfiles() {
  $('#prlist').innerHTML = Object.entries(PK)
    .map(
      ([k, v]) =>
        `<div class="grp">${{ frame: 'Коробки', ext: 'Доборы', casing: 'Наличники', trim: 'Переходные элементы' }[k]}</div>` +
        S.profiles
          .filter(p => p.kind === k)
          .map(
            p =>
              `<button class="${p.id === prSel ? 'on' : ''}" data-id="${esc(p.id)}" title="${esc(p.name)}"><span>${esc(p.name)}</span><span class="cnt">${profReady(p) ? '' : '⚠ '}${prUsage(p.id) || ''}</span></button>`
          )
          .join('')
    )
    .join('');
  $('#prlist').insertAdjacentHTML(
    'beforeend',
    `<div class="grp">Европласт · ${EVR_PROFILES.length} ${plural(EVR_PROFILES.length, 'сечение', 'сечения', 'сечений')} · Fergipps · ${FG_PROFILES.length}</div><input type="search" id="prFind" placeholder="Поиск по артикулу…" aria-label="Поиск по артикулу" value="${esc(prFind)}" style="width:calc(100% - 12px);margin:2px 6px"><div id="prLib">` +
      prLibList() +
      `</div>`
  );
  $('#prFind').oninput = ev => {
    prFind = ev.target.value;
    $('#prLib').innerHTML = prLibList();
  };
  const p = S.profiles.find(x => x.id === prSel) || profLibGet(prSel);
  const el = $('#preditor');
  if (p && p.lib) {
    // a section of a manufacturer library: read-only, a copy goes to the project to edit
    el.innerHTML =
      `<div class="form"><b>${esc(p.name)}</b></div>` +
      (p.lib === 'fergipps' ? fgInfoHtml(p) : evrInfoHtml(p)) +
      `<canvas id="prc" aria-label="Сечение профиля"></canvas><div class="hint">Начало координат — угол стены и потолка (у плинтуса — стены и пола): стена слева, потолок сверху (пол снизу). У молдинга — плоскость стены: спинка на стене слева (x = 0), тело в комнату, y — вдоль стены вверх. Сечение библиотеки не редактируется и не хранится в проекте (в проекте — только артикул); выбрать его можно в свойствах плинтуса, карниза и молдинга. «Копия в проект» делает такое же сечение, которое можно править.</div><div class="btnrow"><button class="btn" id="prCopy">Копия в проект</button></div>`;
    drawProfile({ ...p, pts: p.pts.map(q => [q[0], p.zone === 'ceil' ? -q[1] : q[1]]), an: {} });
    $('#prCopy').onclick = () => {
      pushUndo();
      const c = {
        id: 'pr_' + Date.now().toString(36),
        kind: 'trim',
        name: p.name + ' (копия)',
        color: p.color,
        pts: p.pts.map(q => q.slice()),
        an: { W: [0, 0] }
      };
      profilesPush(c);
      prSel = c.id;
      changed();
      renderProfiles();
    };
    return;
  }
  if (!p) {
    el.innerHTML = '<div class="empty">Выберите профиль или импортируйте DXF.</div>';
    return;
  }
  const k = PK[p.kind];
  const xs = p.pts.map(q => q[0]),
    ys = p.pts.map(q => q[1]);
  el.innerHTML = `<div class="form"><label style="grid-column:1/-1">Название<input id="prName" value="${esc(p.name)}"></label><label>Назначение<select id="prKind">${Object.entries(
    PK
  )
    .map(([kk, v]) => `<option value="${kk}" ${kk === p.kind ? 'selected' : ''}>${esc(v.n)}</option>`)
    .join(
      ''
    )}</select></label><label>Цвет по умолчанию<input type="color" id="prCol" value="${safeCol(p.color, '#e8e2d6')}"></label></div>
  <div class="hint">Сечение левой стойки в плане: <b style="color:var(--fg)">+X — к проёму</b>, <b style="color:var(--fg)">+Y — к лицевой стороне</b> (сторона А, где закрывается полотно). Габарит ${fmt(Math.max(...xs) - Math.min(...xs))} × ${fmt(Math.max(...ys) - Math.min(...ys))} мм, вершин ${p.pts.length}.</div>
  <canvas id="prc" aria-label="Сечение профиля"></canvas>
  ${prPick ? `<div class="hint prsnap" id="prSnapInfo">Точка ${prPick}: подведите курсор — ■ конец, ▲ середина, ✕ пересечение, ◯ центр дуги, ◆ точка DXF, ⌛ на линии</div>` : ''}
  <div class="btnrow"><button class="btn" data-tf="mx">Отразить по X</button><button class="btn" data-tf="my">Отразить по Y</button><button class="btn" data-tf="r90">Повернуть на 90°</button><button class="btn" data-tf="org">Начало координат в точку ${p.kind === 'frame' ? 'B' : p.kind === 'ext' ? 'F' : 'W'}</button></div>
  <div class="sech">Точки стыковки</div>
  <div style="display:flex;flex-direction:column;gap:6px">${k.an
    .map(([a, n, d]) => {
      const v = p.an && p.an[a];
      return `<div class="anl"><b>${a}</b><span>${n}<small>${d}</small></span><input data-ax="${a}" value="${v ? fmt(v[0]) : ''}" placeholder="X" aria-label="${a} X"><input data-ay="${a}" value="${v ? fmt(v[1]) : ''}" placeholder="Y" aria-label="${a} Y"><button class="btn ${prPick === a ? 'on' : ''}" data-pick="${a}">${prPick === a ? 'Щёлкните на сечении' : 'Указать'}</button></div>`;
    })
    .join('')}</div>
  <div class="hint">${profReady(p) ? '<span class="ok">Все точки стыковки заданы.</span>' : '<span class="warn">Задайте все точки — иначе элемент встанет по точке (0,0).</span>'} Точки ставятся только по привязкам: концы и середины линий, пересечения, центры дуг, точки DXF, ближайшая точка на линии. В DXF их можно подписать текстом рядом с точкой (POINT): B, L, E, C для коробки, F и C для добора, W для наличника — тогда они назначатся сами.</div>
  <div class="btnrow"><button class="btn" id="prDup">Дублировать</button><button class="btn" id="prDel" ${prUsage(p.id) || S.profiles.filter(x => x.kind === p.kind).length < 2 ? 'disabled' : ''}>Удалить</button></div>`;
  drawProfile(p);
  const c = $('#prc');
  const at = ev => {
    const r = c.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  c.onpointermove = ev => {
    if (!prPick || !prView) return;
    const [sx, sy] = at(ev);
    prHover = prSnap(p, sx, sy);
    drawProfile(p);
    const inf = $('#prSnapInfo');
    if (inf)
      inf.textContent = prHover
        ? `${PRSN[prHover.k]}: X ${fmt(prHover.q[0])}, Y ${fmt(prHover.q[1])}`
        : 'Нет привязки рядом — подведите курсор к линии, концу, середине, пересечению или центру дуги';
  };
  c.onpointerleave = () => {
    prHover = null;
    drawProfile(p);
  };
  c.onclick = ev => {
    if (!prPick || !prView) return;
    const [sx, sy] = at(ev);
    const h = prSnap(p, sx, sy);
    if (!h) {
      log('Точка не поставлена: рядом нет привязки. Подведите курсор к линии сечения или введите X и Y вручную.', true);
      return;
    }
    pushUndo();
    p.an = p.an || {};
    p.an[prPick] = [Math.round(h.q[0] * 100) / 100, Math.round(h.q[1] * 100) / 100];
    log(`Точка ${prPick}: ${PRSN[h.k].toLowerCase()} (${fmt(h.q[0])}; ${fmt(h.q[1])})`);
    prPick = null;
    prHover = null;
    changed();
    renderProfiles();
  };
  $('#prName').onchange = ev => {
    pushUndo();
    p.name = ev.target.value.trim() || p.name;
    changed();
    renderProfiles();
  };
  $('#prKind').onchange = ev => {
    pushUndo();
    p.kind = ev.target.value;
    changed();
    renderProfiles();
  };
  $('#prCol').onchange = ev => {
    pushUndo();
    p.color = ev.target.value;
    changed();
  };
  el.querySelectorAll('[data-pick]').forEach(
    b =>
      (b.onclick = () => {
        prPick = prPick === b.dataset.pick ? null : b.dataset.pick;
        renderProfiles();
      })
  );
  el.querySelectorAll('[data-ax],[data-ay]').forEach(
    inp =>
      (inp.onchange = () => {
        const a = inp.dataset.ax || inp.dataset.ay;
        const x = parseFloat(el.querySelector(`[data-ax="${a}"]`).value),
          y = parseFloat(el.querySelector(`[data-ay="${a}"]`).value);
        if (!isFinite(x) || !isFinite(y)) return;
        pushUndo();
        p.an = p.an || {};
        p.an[a] = [x, y];
        changed();
        renderProfiles();
      })
  );
  el.querySelectorAll('[data-tf]').forEach(
    b =>
      (b.onclick = () => {
        pushUndo();
        const t = b.dataset.tf;
        const f =
          t === 'mx' ? q => [-q[0], q[1]] : t === 'my' ? q => [q[0], -q[1]] : t === 'r90' ? q => [-q[1], q[0]] : null;
        if (f) {
          p.pts = p.pts.map(f);
          if (t !== 'r90') p.pts.reverse();
          for (const a in p.an) p.an[a] = f(p.an[a]);
          if (p.extra) p.extra = p.extra.map(f);
          prMapGeo(p, f);
        } else {
          const k0 = p.kind === 'frame' ? 'B' : p.kind === 'ext' ? 'F' : 'W';
          const o = p.an && p.an[k0];
          if (o) {
            const g = q => [Math.round((q[0] - o[0]) * 100) / 100, Math.round((q[1] - o[1]) * 100) / 100];
            p.pts = p.pts.map(g);
            for (const a in p.an) p.an[a] = g(p.an[a]);
            if (p.extra) p.extra = p.extra.map(g);
            prMapGeo(p, g);
          }
        }
        changed();
        renderProfiles();
      })
  );
  $('#prDup').onclick = () => {
    pushUndo();
    const n = JSON.parse(JSON.stringify(p));
    n.id = 'pr_' + Date.now().toString(36);
    n.name = p.name + ' (копия)';
    profilesPush(n);
    prSel = n.id;
    changed();
    renderProfiles();
  };
  $('#prDel').onclick = () => {
    if (prUsage(p.id)) return;
    pushUndo();
    profilesSet(S.profiles.filter(x => x !== p));
    prSel = S.profiles[0].id;
    changed();
    renderProfiles();
  };
}
function drawProfile(p) {
  const c = $('#prc');
  const dpr = window.devicePixelRatio || 1,
    W = c.clientWidth || 600,
    H = c.clientHeight || 340;
  c.width = W * dpr;
  c.height = H * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  const all = p.pts.concat(Object.values(p.an || {}), p.extra || [], ...(p.lines || []).map(l => l.p));
  const xs = all.map(q => q[0]),
    ys = all.map(q => q[1]);
  const x0 = Math.min(...xs, 0),
    x1 = Math.max(...xs, 0),
    y0 = Math.min(...ys, 0),
    y1 = Math.max(...ys, 0);
  const k = Math.min((W - 70) / Math.max(1, x1 - x0), (H - 60) / Math.max(1, y1 - y0));
  const ox = (W - (x1 - x0) * k) / 2 - x0 * k,
    oy = (H + (y1 - y0) * k) / 2 + y0 * k;
  const to = q => [ox + q[0] * k, oy - q[1] * k];
  prView = { to, from: (sx, sy) => [(sx - ox) / k, (oy - sy) / k] };
  const step = [1, 2, 5, 10, 20, 50, 100].find(s => s * k >= 14) || 200;
  g.strokeStyle = 'rgba(150,165,185,.08)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = Math.ceil((x0 - 20) / step) * step; x <= x1 + 20; x += step) {
    const a = to([x, 0])[0];
    g.moveTo(a, 0);
    g.lineTo(a, H);
  }
  for (let y = Math.ceil((y0 - 20) / step) * step; y <= y1 + 20; y += step) {
    const a = to([0, y])[1];
    g.moveTo(0, a);
    g.lineTo(W, a);
  }
  g.stroke();
  const o = to([0, 0]);
  g.strokeStyle = 'rgba(224,108,108,.6)';
  g.beginPath();
  g.moveTo(o[0], o[1]);
  g.lineTo(o[0] + 40, o[1]);
  g.stroke();
  g.strokeStyle = 'rgba(108,201,138,.6)';
  g.beginPath();
  g.moveTo(o[0], o[1]);
  g.lineTo(o[0], o[1] - 40);
  g.stroke();
  g.font = '11px "IBM Plex Sans", sans-serif';
  g.fillStyle = '#e06c6c';
  g.fillText('+X к проёму', o[0] + 44, o[1] + 4);
  g.fillStyle = '#6cc98a';
  g.fillText('+Y к лицу', o[0] + 4, o[1] - 44);
  g.beginPath();
  p.pts.forEach((q, i) => {
    const s = to(q);
    i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]);
  });
  g.closePath();
  g.fillStyle = hexA(p.color || '#e8e2d6', 0.55);
  g.fill();
  g.strokeStyle = '#d9dde3';
  g.lineWidth = 1.4;
  g.stroke();
  g.fillStyle = '#8b939d';
  for (const q of p.pts) {
    const s = to(q);
    g.fillRect(s[0] - 2, s[1] - 2, 4, 4);
  }
  // every line of the DXF (grooves, seals, inner contours) — what the points snap to
  if (p.lines && p.lines.length) {
    g.strokeStyle = 'rgba(217,221,227,.75)';
    g.lineWidth = 1;
    for (const l of p.lines) {
      g.beginPath();
      l.p.forEach((q, i) => {
        const s2 = to(q);
        i ? g.lineTo(s2[0], s2[1]) : g.moveTo(s2[0], s2[1]);
      });
      g.stroke();
    }
  }
  g.strokeStyle = '#8db6ff';
  for (const q of p.extra || []) {
    const s = to(q);
    g.beginPath();
    g.arc(s[0], s[1], 4, 0, TAU);
    g.stroke();
  }
  for (const [a, q] of Object.entries(p.an || {})) {
    const s = to(q);
    g.fillStyle = '#e9ab45';
    g.beginPath();
    g.arc(s[0], s[1], 5, 0, TAU);
    g.fill();
    g.font = '600 12px "IBM Plex Mono", monospace';
    g.fillText(a, s[0] + 7, s[1] - 7);
  }
  if (prPick && prHover) {
    const s2 = to(prHover.q);
    prMark(g, prHover.k, s2[0], s2[1]);
    g.font = '600 11px "IBM Plex Sans", sans-serif';
    g.fillStyle = '#ffd34d';
    g.fillText(PRSN[prHover.k], s2[0] + 10, s2[1] + 16);
  }
}

/** Wires the DXF file input (the window itself is built on the first opening). Called once by app/boot.js. */
export function initProfilesDialog() {
  $('#dxfIn').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const r = parseDXF(await readFile(f, true));
      const cur = S.profiles.find(x => x.id === prSel);
      const kind = cur ? cur.kind : 'frame';
      const p = {
        id: 'pr_' + Date.now().toString(36),
        kind,
        name: f.name.replace(/\.dxf$/i, ''),
        color: '#e8e2d6',
        pts: r.pts,
        an: r.an,
        extra: r.points,
        lines: r.lines,
        centers: r.centers
      };
      if (/налич|casing/i.test(f.name)) p.kind = 'casing';
      else if (/добор|ext/i.test(f.name)) p.kind = 'ext';
      else if (/короб|frame|jamb/i.test(f.name)) p.kind = 'frame';
      pushUndo();
      profilesPush(p);
      prSel = p.id;
      changed();
      renderProfiles();
      const need = PK[p.kind].an.map(a => a[0]).filter(a => !p.an[a]);
      log(
        `DXF: контур из ${r.pts.length} ${plural(r.pts.length, 'вершины', 'вершин', 'вершин')}${r.loops > 1 ? ` (взят наибольший из ${r.loops})` : ''}, точек ${r.points.length}${need.length ? `. Укажите точки: ${need.join(', ')}` : '. Точки стыковки назначены по подписям'}`
      );
    } catch (err) {
      log('DXF не прочитан: ' + (err.message || err), true);
    }
  });
}
/* the door and window panels (building) open this dialog through the hook, not through an import of the shell */
uiHooks.openProfiles = openProfiles;
