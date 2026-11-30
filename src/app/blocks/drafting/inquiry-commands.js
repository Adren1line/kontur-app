import { kw, selEnts, startCmd } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { pathOf } from './entities.js';
import { log } from '../uikit/messages.js';
import { CAD, ghostSeg, pathPoly } from '../view2d/render.js';
import { C, D2R, ctx } from '../../core/env.js';
import { ang, dist, fmt, len, nAng, polyArea, sub } from '../../core/geom.js';
import { TT } from '../../ui/workspaces.js';

/**
 * blocks/drafting/inquiry-commands
 *
 * Inquiry commands: distance, area, point coordinates.
 */








/* ---------------- commands: inquiry ---------------- */
function mkDist() {
  let a = null;
  return {
    name: 'dist',
    base: () => a,
    prompt: () => (!a ? 'Расстояние: первая точка:' : 'Вторая точка:'),
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      const d = sub(p, a);
      log(`Расстояние ${fmt(len(d))} · угол ${fmt(nAng(ang(d)) / D2R)}° · ΔX ${fmt(d.x)} · ΔY ${fmt(d.y)}`);
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (a) ghostSeg(a, cur);
    }
  };
}
function mkArea() {
  const pts = [];
  const rep = poly => {
    const A = Math.abs(polyArea(poly));
    let L = 0;
    for (let i = 0; i < poly.length; i++) L += dist(poly[i], poly[(i + 1) % poly.length]);
    log(`Площадь ${fmt(A / 1e6)} м² (${fmt(A)} мм²) · периметр ${fmt(L)} мм`);
  };
  return {
    name: 'area',
    base: () => pts[pts.length - 1],
    prompt: () => (!pts.length ? 'Площадь: первая точка или [Объект]:' : 'Следующая точка (Enter — посчитать):'),
    onPoint(p) {
      pts.push(p);
    },
    onInput(s) {
      if (!pts.length && kw(s, 'о', 'объект', 'o')) {
        const e = selEnts()[0];
        if (!e) {
          log('Сначала выберите замкнутый объект', true);
          return true;
        }
        const poly = pathOf(e);
        if (!poly) {
          log('У объекта нет площади', true);
          return true;
        }
        rep(poly.length > 2 && dist(poly[0], poly[poly.length - 1]) < 1e-6 ? poly.slice(0, -1) : poly);
        return 'end';
      }
      return false;
    },
    onEnter() {
      if (pts.length >= 3) rep(pts);
      return 'end';
    },
    preview(cur) {
      if (pts.length) {
        const poly = pts.concat([cur]);
        ctx.save();
        pathPoly(poly);
        ctx.fillStyle = 'rgba(79,199,127,.18)';
        ctx.strokeStyle = C.crS;
        ctx.lineWidth = 1;
        const sv = CAD.ui;
        CAD.ui = 1;
        ctx.fill();
        CAD.ui = sv;
        ctx.stroke();
        ctx.restore();
      }
    }
  };
}
function mkId() {
  return {
    name: 'idpt',
    base: () => null,
    prompt: () => 'Укажите точку:',
    onPoint(p) {
      log(`X ${fmt(p.x)} · Y ${fmt(p.y)}`);
      return 'end';
    },
    onEnter: () => 'end'
  };
}

/* ---------- tools ---------- */
defineTools({
  dist: {
    command: { t: 'РАССТОЯНИЕ', m: mkDist, a: ['di', 'dist', 'расстояние', 'дист'] },
    title: TT.dist || 'Расстояние · ДИСТ / DI',
    icon: '<path d="M3.5 14.5l13-9"/><path d="M2 12l3 4.5M15 3.5l3 4.5"/>',
    help: 'Расстояние: две точки — длина, угол, ΔX, ΔY.'
  },
  area: {
    command: { t: 'ПЛОЩАДЬ', m: mkArea, a: ['aa', 'area', 'площадь', 'пл2'] },
    title: TT.area || 'Площадь · ПЛОЩ / AA',
    icon: '<path d="M3 15L6 4l11 3-3 9z"/><path d="M7 11l3-3M9 13l4-4" opacity=".7"/>',
    help: 'Площадь: точки контура и Enter, или [Объект] — выбранный замкнутый объект.'
  },
  idpt: {
    command: { t: 'КООРДИНАТЫ', m: mkId, a: ['id', 'координаты', 'коорд'] },
    title: TT.idpt || 'Координаты точки · ID',
    icon: '<path d="M10 2.5v15M2.5 10h15"/><circle cx="10" cy="10" r="2.6"/>'
  },
  inquiry: {
    title: 'Измерить: расстояние, площадь, координаты · DI / AA / ID',
    icon: '<path d="M3 15L15 3"/><path d="M3 15l4-1M3 15l1-4M15 3l-4 1M15 3l-1 4"/><path d="M10 17h7"/>',
    fly: () => [
      ['Расстояние', () => startCmd('dist')],
      ['Площадь и периметр', () => startCmd('area')],
      ['Координаты точки', () => startCmd('idpt')]
    ]
  },
  dim: {
    title: 'Размеры: линейный, параллельный, угловой, радиус, диаметр, цепь, базовый · DIM',
    fly: () => [
      ['Линейный', () => startCmd('dim')],
      ['Параллельный', () => startCmd('dimal')],
      ['Угловой', () => startCmd('dimang')],
      ['Радиус', () => startCmd('dimrad')],
      ['Диаметр', () => startCmd('dimdia')],
      ['Цепь (продолжить)', () => startCmd('dimcont')],
      ['Базовый', () => startCmd('dimbase')]
    ]
  }
});

