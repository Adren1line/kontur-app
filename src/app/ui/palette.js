import { esc } from '../blocks/uikit/dom.js';
import { S } from '../core/document.js';
import { $ } from '../core/env.js';

/**
 * ui/palette.js
 *
 * The base palette of the project: 120 RAL Classic colours with the nearest NCS and 8 metal finishes (128 in all).
 * Every colour field of the program (element properties, furniture, kitchens) picks from it; «Другой цвет…» keeps the
 * free picker. The specification lists the colours used with their RAL and NCS codes.
 *
 * RAL hex — sRGB approximations (Wikipedia, «List of RAL colours»); NCS — the nearest NCS S colour with its ΔE from the
 * NCS S → RAL summary (coatingtech.fi). null — no NCS within that table (dark colours): shown as «нет данных».
 */




/** [RAL code, name, hex, [NCS, ΔE] | null] */
const PAL_RAL = [
  ['1000', 'Зелёно-бежевый', '#cdba88', ['S 2020-Y', 3.3]],
  ['1001', 'Бежевый', '#d0b084', ['S 2020-Y20R', 0.9]],
  ['1002', 'Песочно-жёлтый', '#d2aa6d', ['S 2030-Y10R', 1.9]],
  ['1011', 'Коричнево-бежевый', '#af804f', ['S 4030-Y20R', 2.9]],
  ['1013', 'Жемчужно-белый', '#e3d9c6', ['S 1005-Y10R', 0.7]],
  ['1014', 'Слоновая кость', '#ddc49a', ['S 1515-Y20R', 2.4]],
  ['1015', 'Светлая слоновая кость', '#e6d2b5', ['S 1010-Y30R', 1.6]],
  ['1019', 'Серо-бежевый', '#a48f7a', ['S 4010-Y30R', 1.4]],
  ['1020', 'Оливково-жёлтый', '#a08f65', ['S 4020-Y', 3.6]],
  ['1024', 'Охра жёлтая', '#ba8f4c', ['S 3040-Y10R', 2.2]],
  ['1034', 'Пастельно-жёлтый', '#eb9c52', ['S 1050-Y30R', 2.7]],
  ['2001', 'Красно-оранжевый', '#be4e20', ['S 2070-Y70R', 2.4]],
  ['3003', 'Рубиново-красный', '#8d1d2c', ['S 2570-R', 2.4]],
  ['3004', 'Пурпурно-красный', '#701f29', ['S 5040-R', 2.1]],
  ['3005', 'Винно-красный', '#5e2028', ['S 6030-R', 1.5]],
  ['3007', 'Чёрно-красный', '#402225', ['S 7020-R10B', 4.6]],
  ['3009', 'Оксидно-красный', '#703731', ['S 6030-Y80R', 1.7]],
  ['3011', 'Коричнево-красный', '#7e292c', ['S 4050-R', 2.8]],
  ['3012', 'Бежево-красный', '#cb8d73', ['S 3030-Y60R', 3.2]],
  ['3013', 'Томатно-красный', '#9c322e', ['S 3560-Y80R', 3.3]],
  ['3014', 'Розовый антик', '#d47479', ['S 2050-R', 4.1]],
  ['3015', 'Светло-розовый', '#e1a6ad', ['S 1030-R10B', 3.6]],
  ['3017', 'Розовый', '#d3545f', ['S 1060-R', 5.8]],
  ['4001', 'Красно-сиреневый', '#8a5a83', ['S 4030-R40B', 2.0]],
  ['4004', 'Бордово-фиолетовый', '#691639', ['S 5040-R20B', 1.2]],
  ['4005', 'Сине-сиреневый', '#83639d', ['S 3040-R60B', 3.1]],
  ['4007', 'Пурпурно-фиолетовый', '#4a203b', ['S 7020-R30B', 1.6]],
  ['4009', 'Пастельно-фиолетовый', '#a38995', ['S 4010-R30B', 3.0]],
  ['5000', 'Фиолетово-синий', '#384c70', ['S 5030-R80B', 4.1]],
  ['5001', 'Зелёно-синий', '#1f4764', ['S 6030-B', 2.7]],
  ['5003', 'Сапфирово-синий', '#2a3756', null],
  ['5004', 'Чёрно-синий', '#1d1f2a', null],
  ['5007', 'Бриллиантово-синий', '#41678d', ['S 4040-R90B', 3.2]],
  ['5008', 'Серо-синий', '#313c48', null],
  ['5009', 'Лазурно-синий', '#2e5978', ['S 5030-B', 2.7]],
  ['5011', 'Стальной синий', '#232c3f', ['S 7020-R90B', 4.3]],
  ['5013', 'Кобальтово-синий', '#232d53', ['S 7020-R70B', 2.4]],
  ['5014', 'Голубино-синий', '#6c7c98', ['S 4020-R80B', 2.8]],
  ['5018', 'Бирюзово-синий', '#21888f', ['S 3040-B40G', 3.1]],
  ['5020', 'Океанская синь', '#0b4151', ['S 6530-B30G', 4.6]],
  ['5021', 'Водная синь', '#07737a', ['S 4050-B40G', 3.2]],
  ['5023', 'Отдалённо-синий', '#4d668e', ['S 4030-R80B', 4.0]],
  ['5024', 'Пастельно-синий', '#6a93b0', ['S 3030-B', 1.8]],
  ['6000', 'Патина зелёная', '#327662', ['S 4030-B90G', 5.5]],
  ['6002', 'Лиственно-зелёный', '#276235', ['S 5040-G20Y', 0.9]],
  ['6003', 'Оливково-зелёный', '#4b573e', ['S 7010-G50Y', 2.2]],
  ['6004', 'Сине-зелёный', '#0e4243', ['S 7020-B50G', 1.4]],
  ['6005', 'Зелёный мох', '#0f4336', ['S 7020-G', 1.0]],
  ['6006', 'Серо-оливковый', '#40433b', null],
  ['6008', 'Коричнево-зелёный', '#35382e', null],
  ['6009', 'Пихтовый зелёный', '#26392f', null],
  ['6011', 'Резедово-зелёный', '#68825b', ['S 4030-G30Y', 3.0]],
  ['6012', 'Чёрно-зелёный', '#31403d', null],
  ['6013', 'Тростниково-зелёный', '#797c5a', ['S 5020-G70Y', 4.0]],
  ['6015', 'Чёрно-оливковый', '#3d403a', null],
  ['6019', 'Пастельно-зелёный', '#b7d9b1', ['S 1020-G20Y', 3.3]],
  ['6020', 'Хромовая зелень', '#354733', null],
  ['6021', 'Бледно-зелёный', '#86a47c', ['S 3020-G30Y', 3.1]],
  ['6022', 'Коричнево-оливковый', '#3e3c32', null],
  ['6027', 'Светло-зелёный', '#81c0bb', ['S 1030-B30G', 6.7]],
  ['6028', 'Сосновый зелёный', '#2d5546', ['S 6020-G', 3.4]],
  ['6033', 'Мятно-бирюзовый', '#478a84', ['S 4030-B70G', 1.7]],
  ['6034', 'Пастельно-бирюзовый', '#7fb0b2', ['S 2030-B60G', 2.2]],
  ['7000', 'Серая белка', '#7e8b92', ['S 4010-R90B', 3.0]],
  ['7001', 'Серебристо-серый', '#8f999f', ['S 4005-R80B', 1.4]],
  ['7002', 'Оливково-серый', '#817f68', ['S 5010-G90Y', 1.0]],
  ['7003', 'Серый мох', '#7a7b6d', ['S 6005-G80Y', 2.6]],
  ['7004', 'Сигнальный серый', '#9ea0a1', ['S 4000-N', 1.5]],
  ['7005', 'Мышино-серый', '#6b716f', ['S 6000-N', 2.0]],
  ['7006', 'Бежево-серый', '#756f61', ['S 6005-Y20R', 1.3]],
  ['7009', 'Зелёно-серый', '#5b6259', ['S 7005-G20Y', 2.2]],
  ['7010', 'Брезентово-серый', '#575d57', ['S 7000-N', 2.4]],
  ['7011', 'Железно-серый', '#555d61', null],
  ['7012', 'Базальтово-серый', '#596163', ['S 6502-B', 1.7]],
  ['7013', 'Коричнево-серый', '#555548', ['S 7005-Y20R', 2.2]],
  ['7015', 'Сланцево-серый', '#51565c', ['S 7005-R80B', 1.3]],
  ['7016', 'Антрацитово-серый', '#373f43', ['S 7010-B90G', 5.0]],
  ['7021', 'Чёрно-серый', '#2e3234', null],
  ['7022', 'Серая умбра', '#4b4d46', null],
  ['7023', 'Серый бетон', '#818479', ['S 5005-G50Y', 1.3]],
  ['7024', 'Графитовый серый', '#474a50', ['S 7010-B10G', 4.1]],
  ['7026', 'Гранитовый серый', '#374447', null],
  ['7030', 'Каменно-серый', '#939388', ['S 4502-Y', 0.6]],
  ['7031', 'Сине-серый', '#5d6970', ['S 6010-B10G', 1.2]],
  ['7032', 'Галечный серый', '#b9b9a8', ['S 3005-G80Y', 1.3]],
  ['7033', 'Цементно-серый', '#818979', ['S 5005-G20Y', 1.8]],
  ['7034', 'Жёлто-серый', '#939176', ['S 4010-G90Y', 3.4]],
  ['7035', 'Светло-серый', '#cbd0cc', ['S 2002-G50Y', 1.2]],
  ['7036', 'Платиново-серый', '#9a9697', ['S 4500-N', 1.5]],
  ['7037', 'Пыльно-серый', '#7c7f7e', ['S 5500-N', 1.2]],
  ['7038', 'Агатовый серый', '#b4b8b0', ['S 3000-N', 2.6]],
  ['7039', 'Кварцевый серый', '#6b695f', ['S 6502-Y', 2.2]],
  ['7040', 'Серое окно', '#9da3a6', ['S 3502-B', 1.5]],
  ['7044', 'Серый шёлк', '#bdbdb2', ['S 2502-Y', 1.5]],
  ['7047', 'Телегрей 4', '#cfd0cf', ['S 2000-N', 1.8]],
  ['8000', 'Зелёно-коричневый', '#887142', ['S 5030-Y10R', 2.7]],
  ['8001', 'Охра коричневая', '#9c6b30', ['S 4040-Y30R', 2.4]],
  ['8002', 'Сигнальный коричневый', '#7b5141', ['S 6020-Y60R', 1.7]],
  ['8003', 'Глиняный коричневый', '#80542f', ['S 6030-Y30R', 3.3]],
  ['8004', 'Медно-коричневый', '#8f4e35', ['S 4040-Y70R', 3.7]],
  ['8007', 'Оленье-коричневый', '#6f4a2f', ['S 6030-Y50R', 4.9]],
  ['8008', 'Оливково-коричневый', '#6f4f28', ['S 6030-Y20R', 3.1]],
  ['8011', 'Орехово-коричневый', '#5a3a29', null],
  ['8014', 'Сепия коричневая', '#49392d', null],
  ['8015', 'Каштаново-коричневый', '#633a34', ['S 7020-R', 5.1]],
  ['8016', 'Махагон коричневый', '#4c2f26', ['S 7010-R10B', 6.8]],
  ['8017', 'Шоколадно-коричневый', '#44322d', null],
  ['8019', 'Серо-коричневый', '#3f3a3a', null],
  ['8022', 'Чёрно-коричневый', '#211f20', null],
  ['8024', 'Бежево-коричневый', '#79553c', ['S 6020-Y50R', 0.5]],
  ['8025', 'Бледно-коричневый', '#755c49', ['S 6010-Y50R', 3.6]],
  ['8028', 'Земельно-коричневый', '#4e3b2b', ['S 7010-Y70R', 3.6]],
  ['9001', 'Кремово-белый', '#efebdc', ['S 0804-Y50R', 1.2]],
  ['9002', 'Светло-серый белый', '#ddded4', ['S 1002-Y', 1.2]],
  ['9003', 'Сигнальный белый', '#f4f8f4', ['S 0502-R50B', 1.7]],
  ['9005', 'Чёрный янтарь', '#0a0a0d', null],
  ['9010', 'Белый', '#f7f9ef', ['S 0502-Y', 1.3]],
  ['9011', 'Графитно-чёрный', '#1c1c1c', null],
  ['9016', 'Транспортный белый', '#f7fbf5', ['S 0500-N', 1.2]],
  ['9018', 'Папирусно-белый', '#cfd3cd', ['S 1502-G', 1.9]]
];
/** Metal finishes: a base colour, no paint code. [key, name, hex] */
const PAL_MET = [
  ['chrome', 'Хром', '#c9cdd1'],
  ['steel', 'Нержавеющая сталь, сатин', '#a9adb0'],
  ['nickel', 'Никель брашированный', '#b7b2a6'],
  ['brass', 'Латунь', '#c2a35a'],
  ['bronze', 'Бронза', '#8a6a43'],
  ['copper', 'Медь', '#b06f4c'],
  ['gold', 'Золото матовое', '#d1b06b'],
  ['gun', 'Графит (оружейный металл)', '#4a4c4f']
];
const PAL_GRP = [
  ['9', 'Белые и чёрные'],
  ['7', 'Серые'],
  ['1', 'Бежевые и жёлтые'],
  ['8', 'Коричневые'],
  ['23', 'Красные и розовые'],
  ['4', 'Фиолетовые'],
  ['5', 'Синие'],
  ['6', 'Зелёные']
];
const H2 = h => {
  const n = parseInt(String(h).replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** CIE Lab of an sRGB hex (D65). */
function lab(h) {
  const c = H2(h).map(v => {
    v /= 255;
    return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
  });
  const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047,
    Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
    Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let PAL_LAB = null;
/** The palette entry of a colour: exact match → {kind, ...}; otherwise the nearest RAL with exact:false. */
export function palInfo(hex) {
  if (!hex || typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const h = hex.toLowerCase();
  const m = PAL_MET.find(x => x[2] === h);
  if (m) return { kind: 'metal', key: m[0], name: m[1], hex: h, exact: true };
  const r = PAL_RAL.find(x => x[2] === h);
  if (r) return { kind: 'ral', ral: r[0], name: r[1], ncs: r[3], hex: h, exact: true };
  if (!PAL_LAB) PAL_LAB = PAL_RAL.map(x => lab(x[2]));
  const L = lab(h);
  let bi = 0,
    bd = Infinity;
  PAL_LAB.forEach((q, i) => {
    const d = dE(L, q);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  });
  const n = PAL_RAL[bi];
  return { kind: 'ral', ral: n[0], name: n[1], ncs: n[3], hex: h, exact: false, dE: Math.round(bd * 10) / 10 };
}
/** «RAL 9016 Транспортный белый · NCS S 0500-N» — or the metal name; «≈» when the colour is not from the palette. */
export function palLabel(hex, short) {
  const I = palInfo(hex);
  if (!I) return '';
  if (I.kind === 'metal') return I.name;
  const ncs = I.ncs ? 'NCS ' + I.ncs[0] + (I.ncs[1] > 5 ? ' (ближайший)' : '') : 'NCS — нет данных';
  return (I.exact ? '' : '≈ ') + 'RAL ' + I.ral + (short ? '' : ' ' + I.name) + ' · ' + ncs;
}

/* ---------- the picker: every colour field opens the palette instead of the system dialog ---------- */
let palFor = null;
function palClose() {
  const p = $('#palPop');
  if (p) p.hidden = true;
  palFor = null;
}
function palSet(inp, hex) {
  inp.value = hex;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}
function palOpen(inp) {
  let p = $('#palPop');
  if (!p) {
    p = document.createElement('div');
    p.id = 'palPop';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Палитра');
    document.body.appendChild(p);
    p.addEventListener('click', ev => {
      const b = ev.target.closest('[data-hex]');
      if (b && palFor) {
        const inp2 = palFor;
        palClose();
        palSet(inp2, b.dataset.hex);
        return;
      }
      if (ev.target.closest('#palOther') && palFor) {
        const inp2 = palFor;
        palClose();
        inp2.dataset.palFree = '1';
        try {
          inp2.showPicker ? inp2.showPicker() : inp2.click();
        } catch (_) {
          inp2.click();
        }
        setTimeout(() => delete inp2.dataset.palFree, 400);
        return;
      }
      if (ev.target.closest('#palX')) palClose();
    });
    p.addEventListener('pointerover', ev => {
      const b = ev.target.closest('[data-hex]');
      const i = $('#palInfo');
      if (b && i) i.textContent = palLabel(b.dataset.hex);
    });
  }
  palFor = inp;
  const cur = (inp.value || '').toLowerCase();
  const sw = (hex, t) =>
    `<button type="button" class="palsw${hex === cur ? ' on' : ''}" data-hex="${hex}" style="background:${hex}" title="${esc(t)}" aria-label="${esc(t)}"></button>`;
  let h = `<div class="palh"><b>Палитра</b><span id="palInfo">${esc(palLabel(cur) || 'RAL Classic · NCS · металлы')}</span><button type="button" id="palX" aria-label="Закрыть">×</button></div><div class="palb">`;
  for (const [d, n] of PAL_GRP) {
    const L = PAL_RAL.filter(x => d.includes(x[0][0])).sort((a, b) => lab(b[2])[0] - lab(a[2])[0]);
    if (!L.length) continue;
    if (n) h += `<div class="palg">${n}</div>`;
    h += `<div class="palrow">${L.map(x => sw(x[2], 'RAL ' + x[0] + ' ' + x[1])).join('')}</div>`;
  }
  h += `<div class="palg">Металлы</div><div class="palrow">${PAL_MET.map(x => sw(x[2], x[1])).join('')}</div></div><div class="palf"><button type="button" class="btn" id="palOther">Другой цвет…</button></div>`;
  p.innerHTML = h;
  p.hidden = false;
  // next to the field; on a phone — a sheet at the bottom (CSS)
  const r = inp.getBoundingClientRect(),
    W = Math.min(360, innerWidth - 16);
  p.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left)) + 'px';
  const below = r.bottom + 6,
    hgt = Math.min(440, innerHeight - 16);
  p.style.top = (below + hgt < innerHeight ? below : Math.max(8, r.top - hgt - 6)) + 'px';
}
/** Wires the palette to every colour field of the page. Called once by app/boot.js. */
export function initPalette() {
  document.addEventListener(
    'click',
    ev => {
      const inp = ev.target.closest && ev.target.closest('input[type=color]');
      if (!inp || inp.dataset.palFree || inp.disabled || inp.hasAttribute('data-nopal')) return;
      ev.preventDefault();
      palFor === inp ? palClose() : palOpen(inp);
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    ev => {
      if (!palFor) return;
      if (ev.target.closest && (ev.target.closest('#palPop') || ev.target === palFor)) return;
      palClose();
    },
    true
  );
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && palFor) palClose();
  });
}
/** Colours used in the project: hex → [elements]; scans the element, its cfg and their nested objects. */
export function palUsed(ents) {
  const M = new Map();
  const walk = (o, e, d) => {
    if (!o || d > 3) return;
    for (const k in o) {
      const v = o[k];
      if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) {
        const h = v.toLowerCase();
        if (!M.has(h)) M.set(h, new Set());
        M.get(h).add(e);
      } else if (v && typeof v === 'object' && k !== 'pts' && k !== 'segs') walk(v, e, d + 1);
    }
  };
  for (const e of ents || S.ents) walk(e, e, 0);
  return M;
}

