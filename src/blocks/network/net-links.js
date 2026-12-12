/**
 * blocks/network/net-links
 *
 * Wired links of the network devices of a level: the link graph (cable ends within LINK_R of a device, devices standing next to each other are joined by a patch cord), the number of
 * ports in use per device, the PoE load of the switches (every PoE device is fed by the nearest switch with PoE reachable through the graph). Read by the checks and the property panels; no state.
 */
import { visible } from '../../core/document.js';
import { dist } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { netPoeBudget, netPoeDraw, netPoePorts, netPorts } from './net-data.js';
import { LINK_R, nearNet } from './net-lines.js';

/** Link graph of the current level: { nets, g: Map id → Set of ids, ports: Map id → ports in use (cable ends + patch cords) }. */
export function netGraph() {
  const nets = query('net', e => visible(e) && e.p);
  const g = new Map(nets.map(n => [n.id, new Set()]));
  const ports = new Map(nets.map(n => [n.id, 0]));
  const link = (a, b) => {
    if (a && b && a !== b) {
      g.get(a.id).add(b.id);
      g.get(b.id).add(a.id);
    }
  };
  for (const l of query('netline', e => e.pts && e.pts.length > 1)) {
    const a = nearNet(l.pts[0], nets),
      b = nearNet(l.pts[l.pts.length - 1], nets);
    if (a) ports.set(a.id, ports.get(a.id) + 1);
    if (b) ports.set(b.id, ports.get(b.id) + 1);
    link(a, b);
  }
  for (let i = 0; i < nets.length; i++)
    for (let j = i + 1; j < nets.length; j++)
      if (dist(nets[i].p, nets[j].p) < LINK_R) {
        link(nets[i], nets[j]);
        ports.set(nets[i].id, ports.get(nets[i].id) + 1);
        ports.set(nets[j].id, ports.get(nets[j].id) + 1);
      }
  return { nets, g, ports };
}
/** Devices reachable from e through the graph (e excluded, nearest first) that satisfy pred. */
export function netReachable(G, e, pred) {
  const seen = new Set([e.id]),
    q = [e.id],
    out = [];
  while (q.length) {
    for (const id of G.g.get(q.shift()) || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      q.push(id);
      const n = G.nets.find(x => x.id === id);
      if (n && pred(n)) out.push(n);
    }
  }
  return out;
}
/** PoE load of the switches: Map switch id → { n (powered devices), w (W drawn), ids, budget (W), ports (PoE ports) }; a device is fed by the nearest switch with PoE. */
export function netPoeLoads(G) {
  const m = new Map();
  for (const s of G.nets)
    if (netPoePorts(s) > 0) m.set(s.id, { n: 0, w: 0, ids: [], budget: netPoeBudget(s), ports: netPoePorts(s) });
  for (const e of G.nets) {
    const w = netPoeDraw(e);
    if (!w) continue;
    const sw = netReachable(G, e, n => netPoePorts(n) > 0)[0];
    if (!sw) continue;
    const r = m.get(sw.id);
    r.n++;
    r.w = Math.round((r.w + w) * 10) / 10;
    r.ids.push(e.id);
  }
  return m;
}
/** Text of the ports in use of a device for the panel, e.g. «3 из 8», or '' for a device without LAN ports. */
function netPortsText(G, e) {
  const cap = netPorts(e);
  return cap > 0 ? `${G.ports.get(e.id) || 0} из ${cap}` : '';
}
