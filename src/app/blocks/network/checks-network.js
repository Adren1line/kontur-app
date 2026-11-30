import { checkRule } from '../checks/validation.js';
import { BANDS, GOOD, netModel, netPorts, netRelayMin } from './net-data.js';
import { netRelaySpot } from './net-devices.js';
import { netLineLen } from './net-lines.js';
import { netGraph, netPoeLoads, netReachable } from './net-links.js';
import { wcalcMeters, wcalcRoomName, wcalcRooms, wcalcRun, wcalcSuggest } from './wifi-calc.js';
import { wifiRelay } from './wifi-model.js';
import { DEVK } from '../routing/engineering-data.js';
import { S, visible } from '../../core/document.js';
import { P, dist, polyCentroid } from '../../core/geom.js';
import { query } from '../../core/query.js';

/**
 * blocks/network/checks-network
 *
 * Checks of the network block: the share of a room with a signal below «good» (with a place for an access point or a mesh node), the power of every device (a socket
 * near for a mains adapter, a PoE cable to a PoE switch), the cable of an access point, the provider input of a router, the uplink of a repeater / wireless mesh node.
 * The link graph is built from the ends of the cables (netline) and from devices standing next to each other (patch cord). Orders of the rules: 110, 111.
 */












/** Longest permanent link of twisted pair (EN 50173 / TIA-568), mm. */
const UTP_MAX = 90000;
/** Share of a room that may be below «good» before the check speaks. */
const BAD_SHARE = 0.1;
/** Sockets that give 230 V: [{ p }]. DEVK kinds of the family «socket» with a power (no antenna / TV sockets). */
function sockets() {
  return S.ents.filter(d => d.p && DEVK[d.kind] && DEVK[d.kind].f === 'socket' && DEVK[d.kind].pw > 0);
}
/** Millimetres → metres text with a decimal comma. */
const mm = wcalcMeters;
checkRule('net-coverage', {
  order: 110,
  stage() {
    for (const z of query('wcalc', e => visible(e))) wcalcRun(z);
  },
  run({ add }) {
    for (const z of query('wcalc', e => visible(e))) {
      const R = wcalcRun(z),
        B = BANDS[R.band].n;
      if (!R.srcs.length) {
        add(
          z,
          'warn',
          `Покрытие ${B}: нет ни одного источника Wi-Fi на этом диапазоне — поставьте точку доступа или роутер.`,
          polyCentroid(z.pts)
        );
        continue;
      }
      for (const rm of wcalcRooms(z, R)) {
        if (rm.share <= BAD_SHARE) continue;
        const sg = wcalcSuggest(z, R, rm);
        const where = sg ? wcalcRoomName(sg.p) : '';
        const bad = rm.cells.filter(q => q.v < GOOD);
        const c = P(bad.reduce((a, q) => a + q.x, 0) / bad.length, bad.reduce((a, q) => a + q.y, 0) / bad.length);
        add(
          z,
          'warn',
          `${rm.name ? `Помещение «${rm.name}»` : 'Зона покрытия'}: ${Math.round(rm.share * 100)} % площади с сигналом хуже −67 дБм (${B})` +
            (sg
              ? ` — поставьте точку доступа или mesh-модуль ${where ? `в помещении «${where}», ` : ''}у стены (около ${mm(sg.p.x)}; ${mm(sg.p.y)} м).`
              : ' — добавьте точку доступа или mesh-модуль.'),
          c
        );
      }
    }
  }
});
checkRule('net-devices', {
  order: 111,
  run({ add, memo }) {
    const G = memo('net-graph', netGraph);
    const socks = memo('net-sockets', sockets);
    const poe = memo('net-poe', () => netPoeLoads(G));
    const onNet = n => n.kind === 'router' || n.kind === 'switch' || n.kind === 'lvpanel';
    const here = G.nets.some(onNet);
    for (const e of G.nets) {
      const m = netModel(e),
        nm = e.label ? `«${e.label}»` : m.n;
      if (e.kind !== 'lvpanel') {
        if (e.pwr === 'poe') {
          if (!m.poe) add(e, 'warn', `${nm}: модель не поддерживает PoE — выберите питание от розетки.`, e.p);
          else if (!netReachable(G, e, n => netModel(n).poeOut > 0).length)
            add(e, 'warn', `${nm}: питание PoE — нужен кабель (ЛАН) до коммутатора с PoE.`, e.p);
        } else {
          const R = e.kind === 'repeater' ? 400 : 1500;
          if (!socks.some(s => dist(s.p, e.p) <= R))
            add(e, 'info', `${nm}: рядом нет розетки (${mm(R)} м) — добавьте розетку или переведите на PoE.`, e.p);
        }
      }
      if (e.kind === 'ap' || (e.kind === 'mesh' && e.link === 'cable')) {
        if (!netReachable(G, e, onNet).length)
          add(
            e,
            here ? 'warn' : 'info',
            here
              ? `${nm}: нет кабеля до роутера или коммутатора — проведите кабель (ЛАН).`
              : `${nm}: на этом этаже нет роутера, коммутатора или щита — кабель до другого этажа (стояк) не проверяется.`,
            e.p
          );
      }
      if (e.kind === 'router') {
        if (!G.nets.some(n => n.kind === 'ont'))
          add(e, 'info', `${nm}: нет ввода провайдера — добавьте модем / ONT и соедините кабелем.`, e.p);
        else if (!netReachable(G, e, n => n.kind === 'ont').length)
          add(e, 'info', `${nm}: нет кабеля до модема / ONT.`, e.p);
      }
      const used = G.ports.get(e.id) || 0;
      if (e.kind !== 'lvpanel' && used > netPorts(e))
        add(
          e,
          'warn',
          netPorts(e)
            ? `${nm}: занято ${used} портов, а их ${netPorts(e)} — добавьте коммутатор или возьмите модель с большим числом портов.`
            : `${nm}: у устройства нет LAN-порта, а к нему подведён кабель.`,
          e.p
        );
      const pl = poe.get(e.id);
      if (pl) {
        if (pl.w > pl.budget)
          add(
            e,
            'warn',
            `${nm}: PoE-бюджет превышен — точки потребляют ${pl.w} Вт, а коммутатор отдаёт ${pl.budget} Вт.`,
            e.p
          );
        else if (pl.w > pl.budget * 0.8)
          add(
            e,
            'info',
            `${nm}: PoE-бюджет занят на ${Math.round((pl.w / pl.budget) * 100)} % (${pl.w} из ${pl.budget} Вт).`,
            e.p
          );
        if (pl.n > pl.ports) add(e, 'warn', `${nm}: PoE-устройств ${pl.n}, а PoE-портов ${pl.ports}.`, e.p);
      }
      const lim = netRelayMin(e);
      if (lim != null) {
        const rl = wifiRelay(e);
        const f = v => String(Math.round(v)).replace('-', '−');
        const sp = rl && rl.state !== 'ok' ? netRelaySpot(e) : null;
        const hint = sp
          ? ` Рекомендуем место около (${mm(sp.p.x)}; ${mm(sp.p.y)} м): там приём ≈ ${f(sp.v)} дБм — кнопка «Переставить сюда» в свойствах.`
          : '';
        if (!rl || rl.state === 'none')
          add(
            e,
            'bad',
            rl && rl.parent
              ? `${nm}: нет приёма (${f(rl.rx)} дБм от «${rl.parent.name}») — не ретранслирует, зоны на карте нет.${hint}`
              : `${nm}: нет источника сигнала, от которого он мог бы работать — зоны на карте нет.`,
            e.p
          );
        else if (rl.state === 'weak')
          add(
            e,
            'warn',
            `${nm}: в слабой зоне — ${f(rl.rx)} дБм от «${rl.parent.name}» (${BANDS[rl.band].n}); нужно не хуже ${f(lim)} — не ретранслирует, зоны на карте нет.${hint}`,
            e.p
          );
        else if (rl.hops >= 3)
          add(
            e,
            'info',
            `${nm}: цепочка из ${rl.hops} звеньев — скорость за ним ≈ ${Math.round(rl.cap)} Мбит/с, лучше соединить кабелем.`,
            e.p
          );
      }
    }
    for (const l of query('netline', e => visible(e) && e.pts && e.pts.length > 1 && e.cable !== 'fiber'))
      if (netLineLen(l) > UTP_MAX)
        add(
          l,
          'warn',
          `Кабель ${mm(netLineLen(l))} м длиннее ${mm(UTP_MAX)} м (предел витой пары) — поставьте коммутатор или оптику.`,
          l.pts[0]
        );
  }
});

