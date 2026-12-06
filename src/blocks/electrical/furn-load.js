/**
 * blocks/electrical/furn-load
 *
 * 230 V consumers that furniture carries (hook `XT.<type>.elecLoad`: furniture with SERVO-DRIVE — the Blum power supply, 72 W) and the socket that feeds
 * them. The socket is a normal device of the project (a socket or a 230 V electrical outlet) inside the furniture or within 300 mm of it; the load of
 * the furniture is added to that socket: it falls into the group of the panel (`groupStats`) and into the
 * check «furn-socket» (no socket / the socket is not in a group). The furniture is not imported: it is read through the hook and its `dist`.
 */
import { S, documentState, visible } from '../../core/document.js';
import { XT } from '../../core/xt.js';
import { DEVK } from '../routing/index.js';

/** How far from the furniture a socket still feeds it, mm (a socket at the back wall behind the cabinet); inside the footprint is always near. */
export const FURN_SOCKET_REACH = 300;

const FC = { v: -1, list: [] };
/** A device that can feed a 230 V consumer: a socket (not a low-current one) or an electrical outlet of 230 V. */
const isFeed = d => {
  const K = d && d.type === 'dev' && DEVK[d.kind];
  if (!K || K.weak) return false;
  if (K.f === 'socket') return true;
  return K.f === 'eout' && !!d.eo && +d.eo.volt >= 230;
};
/**
 * The consumers of furniture and their sockets (cached per version of the document).
 * @returns {{e:object, W:number, V:number, name:string, dev:object|null}[]} `dev` — the socket that feeds it (one in a group is preferred), null — none near
 */
export function furnConsumers() {
  if (FC.v === documentState.docVer) return FC.list;
  FC.v = documentState.docVer;
  FC.list = [];
  const devs = S.ents.filter(d => isFeed(d) && visible(d));
  for (const e of S.ents) {
    const X = XT[e.type];
    if (!X || !X.elecLoad || !visible(e)) continue;
    let L = null;
    try {
      L = X.elecLoad(e);
    } catch (err) {
      L = null;
    }
    if (!L || !(L.W > 0)) continue;
    const near = devs.filter(d => {
      if (!X.dist) return false;
      const v = X.dist(e, d.p);
      return v !== null && v !== undefined && v <= FURN_SOCKET_REACH;
    });
    const dev = near.find(d => d.group != null) || near[0] || null;
    FC.list.push({ e, W: L.W, V: L.V || 230, name: L.name || 'потребитель мебели', dev });
  }
  return FC.list;
}
/** Power of the furniture that a socket feeds, W (0 for any other device): added to the load of the group of that socket. */
export function furnSocketW(d) {
  let w = 0;
  if (d && d.type === 'dev') for (const c of furnConsumers()) if (c.dev === d) w += c.W;
  return w;
}
