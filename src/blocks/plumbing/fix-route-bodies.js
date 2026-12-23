/**
 * blocks/plumbing/fix-route-bodies
 *
 * What a fixture really takes of the room for a pipe laid by a sketch («Собрать» of the MEP mode): FIXK[kind].routeBodies(e) → the format of the hook XT.<type>.routeBodies — prisms
 * { poly, z0, z1, soft?, n? } by the real sizes of the kind: the tray of a shower and the shell of a bath leave the place under them free, the frame of an installation goes up to its
 * height, the bowl of a hung toilet hangs over the floor. A kind without the hook is judged by its hull and its height (sewer-gen.js sewObstacles). soft — it can be cut or boxed in:
 * a way goes through it only where there is no other one, with a remark.
 */
import { LP } from '../routing/index.js';
import { bathDepth } from './baths.js';
import { FIXK, fixHull } from './fixtures.js';
import { instGeo } from './sanitary-lib.js';

/** The rectangle x0…x1, y0…y1 of the axes of the fixture e as a polygon of the plan. */
const frbRect = (e, x0, y0, x1, y1) =>
  [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1]
  ].map(([x, y]) => {
    const p = LP(e, x, y);
    return [p.x, p.y];
  });

/** An installation with a hung toilet: the frame with its lining, its two feet down to the base, the bowl from its underside to the rim. */
FIXK.wcinst.routeBodies = e => {
  const g = instGeo(e),
    M = g.M,
    P = g.P,
    z = +e.z || 0,
    w = M.W / 2;
  const out = [{ poly: frbRect(e, -w, g.fb, w, Math.max(g.yF, g.y0)), z0: z, z1: z + M.H, n: 'Инсталляция' }];
  if (g.base < -5)
    for (const s of [-1, 1])
      out.push({
        poly: frbRect(e, s > 0 ? w - FRB_FOOT : -w, g.fb, s > 0 ? w : -w + FRB_FOOT, g.yF),
        z0: z + g.base,
        z1: z,
        n: 'Опора инсталляции'
      });
  if (P && P.L)
    out.push({
      poly: frbRect(e, -P.W / 2, g.y0, P.W / 2, g.y0 + P.L),
      z0: z + g.rim - (P.bodyH || g.rim),
      z1: z + g.rim,
      n: 'Унитаз'
    });
  return out;
};
/** The width of the foot of an installation in the plan, mm: the section of its leg (the frame profiles of the library models are 40–50 mm wide). */
const FRB_FOOT = 50;

/** A shower: the tray 40 mm high (fixtures.js FIXK.shower.build); a floor with a drain takes nothing over itself. */
FIXK.shower.routeBodies = e => {
  if (!e.cfg || e.cfg.base !== 'tray') return [];
  const z = +e.z || 0;
  return [{ poly: fixHull(e).map(p => [p.x, p.y]), z0: z, z1: z + 40, soft: true, n: 'Поддон душа' }];
};

/** A bath: the shell; what closes it from the floor to the shell (a podium, a screen) is cut for a pipe, a bath on legs is open below. */
FIXK.bath.routeBodies = e => {
  const c = e.cfg || {},
    z = +e.z || 0,
    h = +c.h || 600,
    poly = fixHull(e).map(p => [p.x, p.y]);
  const free = c.type === 'free',
    bot = free ? 0 : Math.max(0, h - bathDepth(c));
  const out = [{ poly, z0: z + bot, z1: z + h, n: 'Ванна' }];
  if (bot > 5 && c.inst !== 'legs') out.push({ poly, z0: z, z1: z + bot, soft: true, n: 'Обстройка ванны' });
  return out;
};
