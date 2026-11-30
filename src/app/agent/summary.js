import { computeType, typeOf } from '../blocks/building/walls/wall-types.js';
import { secTxt } from '../blocks/routing/engineering-data.js';
import { S } from '../core/document.js';
import { polyArea } from '../core/geom.js';

/**
 * agent/summary.js
 *
 * Compact JSON description of the current level for the AI agent prompt.
 */





const agR = v => Math.round(v);
const agPtS = p => [agR(p.x), agR(p.y)];

/** Wall material class from its wall type. */
function agWallKind(w) {
  const t = typeOf(w);
  if (!t) return 'other';
  if (t.kind === 'knauf') return 'gkl';
  const ms = (t.layers || []).map(l => l.m || '').join('|');
  if (/ПГП/.test(ms)) return 'gkl';
  if (/Газобетон/.test(ms)) return 'gas';
  if (/Кирпич/.test(ms)) return 'brick';
  if (/Железобетон/.test(ms)) return 'concrete';
  return 'other';
}

export function agSummary(opts) {
  const brief = !!(opts && opts.detail === 'brief');
  const out = { units: 'mm', ceil: S.ceil, walls: [], openings: [], rooms: [], fixtures: [], devices: [], other: {} };
  const fixN = {},
    devN = {};
  for (const e of S.ents) {
    switch (e.type) {
      case 'wall': {
        const kind = agWallKind(e),
          t = typeOf(e);
        const th = agR(e.th || (t ? computeType(t).total : 0));
        out.walls.push({
          id: e.id,
          a: agPtS(e.a),
          b: agPtS(e.b),
          th,
          h: agR(e.h || S.ceil),
          kind,
          type: t ? t.name : '',
          load: e.load != null ? !!e.load : kind === 'concrete' || (kind === 'brick' && th >= 250),
          ext: e.ext != null ? !!e.ext : kind !== 'gkl' && kind !== 'other' && th >= 180
        });
        break;
      }
      case 'door':
      case 'window':
      case 'opening': {
        const o = { id: e.id, type: e.type, wall: e.host, at: agR(e.t), w: agR(e.w), h: agR(e.h) };
        if (e.type === 'window' || e.sill) o.sill = agR(e.sill || 0);
        out.openings.push(o);
        break;
      }
      case 'floorz':
        out.rooms.push({
          id: e.id,
          name: e.name || '',
          area_m2: Math.round((Math.abs(polyArea(e.pts)) / 1e6) * 100) / 100,
          ...(brief ? {} : { pts: e.pts.map(agPtS) })
        });
        break;
      case 'fix':
        fixN[e.kind] = (fixN[e.kind] || 0) + 1;
        if (!brief) out.fixtures.push({ id: e.id, kind: e.kind, p: agPtS(e.p) });
        break;
      case 'dev':
        devN[e.kind] = (devN[e.kind] || 0) + 1;
        if (!brief)
          out.devices.push(
            e.sys
              ? { id: e.id, kind: e.kind, p: agPtS(e.p), sys: e.sys, flow: +e.flow || 0, size: e.size || '' }
              : { id: e.id, kind: e.kind, p: agPtS(e.p), group: e.group ?? null }
          );
        break;
      case 'duct':
        if (!out.ducts) out.ducts = [];
        if (brief) out.ducts.push(e.id);
        else
          out.ducts.push({
            id: e.id,
            sys: e.sys,
            sec: secTxt(e),
            z: Math.round(e.z || 0),
            flow: +e.flow || 0,
            pts: e.pts.map(agPtS)
          });
        break;
      case 'ac':
        if (!out.ac) out.ac = [];
        out.ac.push({ id: e.id, kind: e.kind, cap: e.cap, p: agPtS(e.p) });
        break;
      default:
        out.other[e.type] = (out.other[e.type] || 0) + 1;
    }
  }
  if (S.vent) out.vent = { systems: S.vent.systems.map(x => ({ id: x.id, kind: x.kind, name: x.name })) };
  if (out.ducts && brief) out.ducts = out.ducts.length;
  if (brief) {
    out.fixtures = fixN;
    out.devices = devN;
  }
  // objects the agent proposed and nobody accepted yet: the checker and the constructor see them as such
  const agProp = new Set(S.ents.filter(e => e.ai && e._aiLayer).map(e => e.id));
  if (agProp.size)
    for (const k of ['walls', 'openings', 'rooms', 'fixtures', 'devices'])
      if (Array.isArray(out[k])) for (const o of out[k]) if (agProp.has(o.id)) o.proposed = true;
  return out;
}

