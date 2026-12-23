/**
 * blocks/electrical/checks-electrical
 *
 * Checks of the electrical block (docs/validation.js runs them): flush boxes in columns and load-bearing / RC / plasterboard walls,
 * devices under a beam, wall chases in load-bearing walls, the branch in the middle of a wire, switches, device hosts, wire routes,
 * power supplies, ceiling lights, lighting calculations (lcalc), a socket near the washer / boiler / electric towel rail.
 * Orders of the rules: 30, 30.5, 34, 36, 46, 60–66, 74, 84, 92 (one list for all blocks, see docs/validation.js).
 *
 * Cross-discipline reads, kept in the block whose data the rule inspects:
 *  • «fix-socket» (order 46) reports a plumbing fixture (washer, boiler, electric towel rail) that has no socket nearby; it scans the
 *    devices, so it lives here and not in plumbing; the kinds washer, boiler and towel are always in FIXK of the plumbing block, so no FIXK guard (and no import) is needed. Its counterpart is
 *    «dev-socket-bath» (order 32) in blocks/plumbing/checks-plumbing: a socket close to a bath or shower scans the fixtures.
 *  • «dev-box» reads the host (a column or a wall of the building block) and «wire-bearing-wall» the walls; the elements they
 *    report are electrical, so they stay here.
 */
import { S, visible } from '../../core/document.js';
import { segCrossPoly } from '../../core/entity-geometry.js';
import { dist, dot, fmtNum, inPoly, mid, nrm, sub } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { byId, isKnauf, isRC, wallInfo } from '../building/index.js';
import { checkRule } from '../checks/index.js';
import { DEVK } from '../routing/index.js';
import { boxDepthIssues, boxEntryIssues, devBackbox } from './backboxes.js';
import { devFrameIssues } from './box-frame.js';
import { lightCeilIssues } from './ceiling-lights.js';
import { devHostIssues } from './dev-host.js';
import { FURN_SOCKET_REACH, furnConsumers } from './furn-load.js';
import { ledIssues } from './led-lines.js';
import { criseIssues } from './level-risers.js';
import { mechCatalogIssues, mechDepthIssues } from './mech-models.js';
import { pendIssues } from './pendants-checks.js';
import { lcalcChecks } from './photometry.js';
import { psuIssues } from './power-supplies.js';
import { routeAll, wireRouteIssues } from './routing.js';
import { switchIssues, wireTopo } from './wiring.js';

/* the walk over the visible elements (sweep 'ents', see blocks/building/checks-building.js) */
checkRule('dev-box', {
  order: 30,
  sweep: 'ents',
  types: ['dev'],
  visible: true,
  each(e, { add: add_ }) {
    const d = DEVK[e.kind];
    if (!d) return;
    const h = e.host != null ? byId(e.host) : null;
    mechCatalogIssues(e, add_);
    const bx = devBackbox(e),
      hasBox = !!bx;
    if (h && h.type === 'col' && hasBox)
      add_(
        e,
        'bad',
        `Подрозетник в ${h.mat === 'rc' ? 'ЖБ ' : ''}колонне: внутри арматура ${h.rebar ? h.rebar.n + 'Ø' + h.rebar.d : ''}, защитный слой ~${h.rebar ? h.rebar.cover : 25} мм. Сверление/штроба запрещены без согласования — перенесите на перегородку или используйте накладной монтаж.`,
        e.p
      );
    if (h && h.type === 'wall' && hasBox) {
      if (isRC(h))
        add_(
          e,
          'bad',
          'Подрозетник в монолитной ЖБ стене: высокий риск попасть в арматуру. Нужен детектор арматуры и согласование; лучше перенести или накладной монтаж.',
          e.p
        );
      else if (h.bearing)
        add_(
          e,
          'warn',
          'Подрозетник в несущей стене: штробление и ослабление несущих стен без проекта не допускается.',
          e.p
        );
      if (isKnauf(h) && bx.meta.wall !== 'hollow')
        add_(e, 'warn', 'Стена из ГКЛ: нужен подрозетник для полых стен (с лапками).', e.p);
      boxDepthIssues(e, add_);
      boxEntryIssues(e, add_);
      mechDepthIssues(e, add_);
    }
  }
});
/* A box or a flush panel on a stud of a framed wall that must stay (box-frame.js); the remark carries its buttons (`acts`). */
checkRule('dev-frame', {
  order: 30.5,
  sweep: 'ents',
  types: ['dev'],
  visible: true,
  each(e, { add: add_ }) {
    for (const c of devFrameIssues(e)) add_(e, c.lvl, c.msg, c.p, c.acts);
  }
});
checkRule('dev-beam', {
  order: 34,
  sweep: 'ents',
  types: ['dev'],
  visible: true,
  each(e, { add: add_ }) {
    const d = DEVK[e.kind];
    if (!d) return;
    for (const b of query('beam'))
      if (visible(b) && d.mount === 'ceil' && inPoly(e.p, XT.beam.poly(b)))
        add_(e, 'warn', 'Светильник/устройство под ригелем: проверьте отметку и крепление в ЖБ (арматура).', e.p);
  }
});
checkRule('wire-bearing-wall', {
  order: 36,
  sweep: 'ents',
  types: ['wire'],
  visible: true,
  each(e, { add: add_ }) {
    if (e.method !== 'wall') return;
    for (const w of query('wall')) {
      if (!(w.bearing || isRC(w))) continue;
      const poly = wallInfo(w).poly;
      for (let i = 0; i < e.pts.length - 1; i++)
        if (segCrossPoly(e.pts[i], e.pts[i + 1], poly)) {
          const a = nrm(sub(e.pts[i + 1], e.pts[i]));
          if (Math.abs(dot(a, wallInfo(w).u)) > 0.7) {
            add_(
              e,
              'warn',
              'Горизонтальная штроба в несущей стене — недопустима без проекта. Ведите трассу по потолку или в полу.',
              mid(e.pts[i], e.pts[i + 1])
            );
            break;
          }
        }
    }
  }
});
/* the fixture is plumbing, the data scanned is the sockets: see the header */
checkRule('fix-socket', {
  order: 46,
  sweep: 'ents',
  types: ['fix'],
  visible: true,
  each(e, { add: add_ }) {
    if (['washer', 'drycab', 'boiler'].includes(e.kind) || (e.kind === 'towel' && e.cfg.kind === 'el')) {
      const ok = S.ents.some(
        d => d.type === 'dev' && DEVK[d.kind] && DEVK[d.kind].f === 'socket' && dist(d.p, e.p) < 1500
      );
      if (!ok) add_(e, 'warn', 'Рядом нет розетки (для мокрой зоны — IP44, группа с УЗО 30 мА).', e.p);
    }
  }
});
/* furniture with a 230 V consumer (SERVO-DRIVE power supply): the socket next to it and its group (furn-load.js) */
checkRule('furn-socket', {
  order: 47,
  run({ add: add_ }) {
    for (const c of furnConsumers()) {
      const X = XT[c.e.type],
        p = (X.sample && X.sample(c.e)[0]) || c.e.p;
      if (!c.dev)
        add_(
          c.e,
          'warn',
          `${c.name}: нет розетки для блока питания (${c.W} Вт, ${c.V} В) — поставьте розетку или электровывод 230 В внутри мебели или не дальше ${FURN_SOCKET_REACH} мм от неё.`,
          p
        );
      else if (c.dev.group == null)
        add_(
          c.e,
          'warn',
          `${c.name}: розетка питания не подключена к группе щита (нагрузка ${c.W} Вт не учтена в щите).`,
          c.dev.p
        );
    }
  }
});

checkRule('wire-branch', {
  order: 60,
  run({ add: add_ }) {
    const T = wireTopo();
    if (T.mode === 'fixture')
      for (const b of T.br)
        add_(
          b.w,
          'info',
          `Ответвление посреди трассы: при правиле «разрыв в светильнике» кабель идёт обратно до точки (+${fmtNum(Math.min(b.s, b.L - b.s) / 1000, 1)} м). В режиме «Wago» здесь будет клеммник.`,
          b.p
        );
  }
});
checkRule('switches', { order: 62, run: ({ add }) => switchIssues(add) });
checkRule('dev-host', { order: 64, run: ({ add }) => devHostIssues(add) });
checkRule('wire-routes', { order: 66, stage: () => routeAll(), run: ({ add }) => wireRouteIssues(add) });
checkRule('level-risers', { order: 68, run: ({ add }) => criseIssues(add) });
checkRule('power-supplies', { order: 74, run: ({ add }) => psuIssues(add) });
checkRule('led-connected', { order: 75, run: ({ add }) => ledIssues(add) });
checkRule('pendant-height', { order: 85, run: ({ add }) => pendIssues(add) });
checkRule('ceiling-lights', { order: 84, run: ({ add }) => lightCeilIssues(add) });
checkRule('lcalc', {
  order: 92,
  sweep: 'misc',
  types: ['lcalc'],
  each(e, { add, listPt }) {
    for (const [l, m] of lcalcChecks(e)) if (l !== 'info') add(e, l, m, listPt(e));
  }
});
