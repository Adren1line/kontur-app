/**
 * blocks/network/checks-network
 *
 * Checks of the network block: the share of a room with a signal below «good» (with a place for an access point or a mesh node), the power of every device (a socket
 * near for a mains adapter, a PoE cable to a PoE switch), the cable of an access point, the provider input of a router, the uplink of a repeater / wireless mesh node.
 * The link graph is built from the ends of the cables (netline) and from devices standing next to each other (patch cord). Orders of the rules: 110, 111.
 */
import { S, visible } from '../../core/document.js';
import { P, dist, plural, polyCentroid } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { checkRule } from '../checks/index.js';
import { DEVK } from '../routing/index.js';
import { CAM_WIFI_MIN, camData, camWifiLevel, camsOf, nvrDays, nvrLoad } from './cam-calc.js';
import { BANDS, GOOD, netModel, netPorts, netRelayMin } from './net-data.js';
import { netRelaySpot } from './net-devices.js';
import { netLineLen } from './net-lines.js';
import { netGraph, netPoeLoads, netReachable } from './net-links.js';
import { wcalcMeters, wcalcRoomName, wcalcRooms, wcalcRun, wcalcSuggest } from './wifi-calc.js';
import { wifiRelay } from './wifi-model.js';

/** Longest permanent link of twisted pair (EN 50173 / TIA-568), mm. */
const UTP_MAX = 90000;
/** Share of a room that may be below «good» before the check speaks. */
const BAD_SHARE = 0.1;
/** Sockets that give 230 V: [{ p }]. DEVK kinds of the family «socket» with a power (no antenna / TV sockets). */
function sockets() {
  return S.ents.filter(d => d.p && DEVK[d.kind] && DEVK[d.kind].f === 'socket' && DEVK[d.kind].pw > 0);
}
/** A device the cables of the access points and cameras lead to: router, switch, low-voltage panel, recorder. */
const onNet = n => n.kind === 'router' || n.kind === 'switch' || n.kind === 'lvpanel' || n.kind === 'nvr';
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
    const here = G.nets.some(onNet);
    for (const e of G.nets) {
      const m = netModel(e),
        nm = e.label ? `«${e.label}»` : m.n;
      if (e.kind !== 'lvpanel' && e.kind !== 'cam') {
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
            ? `${nm}: занято ${used} ${plural(used, 'порт', 'порта', 'портов')}, а их ${netPorts(e)} — добавьте коммутатор или возьмите модель с большим числом портов.`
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
            `${nm}: цепочка из ${rl.hops} ${plural(rl.hops, 'звена', 'звеньев', 'звеньев')} — скорость за ним ≈ ${Math.round(rl.cap)} Мбит/с, лучше соединить кабелем.`,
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
/** Text of a number with a decimal comma, one digit. */
const f1 = v => v.toFixed(1).replace('.', ',');
checkRule('net-cameras', {
  order: 112,
  run({ add, memo }) {
    const G = memo('net-graph', netGraph);
    const socks = memo('net-sockets', sockets);
    const cams = camsOf(G),
      nvrs = G.nets.filter(n => n.kind === 'nvr');
    for (const e of cams) {
      const m = netModel(e),
        nm = e.label ? `«${e.label}»` : m.n;
      const wifi = e.link === 'wifi' && camData(e).wifi;
      // power: PoE from a switch / a recorder with PoE, or a socket for the adapter
      if (e.pwr === 'poe') {
        if (!m.poe) add(e, 'warn', `${nm}: модель не поддерживает PoE — выберите питание от розетки.`, e.p);
        else if (!netReachable(G, e, n => netModel(n).poeOut > 0).length)
          add(e, 'warn', `${nm}: камера без питания — нужен кабель (ЛАН) до коммутатора или регистратора с PoE.`, e.p);
      } else if (!socks.some(s => dist(s.p, e.p) <= 1500))
        add(
          e,
          'warn',
          `${nm}: камера без питания — рядом (1,5 м) нет розетки; добавьте розетку или переведите на PoE.`,
          e.p
        );
      // data: a cable to the network, or the Wi-Fi level at the place
      if (wifi) {
        const v = camWifiLevel(e);
        const t = x => String(Math.round(x)).replace('-', '−');
        if (v == null) add(e, 'warn', `${nm}: Wi-Fi — в проекте нет роутера или точки доступа (2,4 ГГц).`, e.p);
        else if (v < CAM_WIFI_MIN)
          add(
            e,
            'warn',
            `${nm}: слабый Wi-Fi в месте камеры — ${t(v)} дБм (для видео нужно не хуже −67 дБм); переставьте камеру, поставьте точку доступа или проведите кабель.`,
            e.p
          );
      } else if (e.pwr !== 'poe' && !netReachable(G, e, onNet).length)
        add(e, 'warn', `${nm}: нет кабеля (ЛАН) до коммутатора, регистратора или роутера — камера без данных.`, e.p);
      else if (e.pwr === 'poe' && !netReachable(G, e, onNet).length)
        add(e, 'warn', `${nm}: камера без данных — нет кабеля (ЛАН).`, e.p);
    }
    if (cams.length && !nvrs.length)
      add(
        cams[0],
        'info',
        `Камер ${cams.length}, а видеорегистратора нет — добавьте регистратор, иначе записи не будет.`,
        cams[0].p
      );
    const chTotal = nvrs.reduce((a, n) => a + nvrLoad(G, n).ch, 0);
    if (nvrs.length && cams.length > chTotal)
      add(
        nvrs[0],
        'warn',
        `Камер ${cams.length}, а каналов видеорегистраторов ${chTotal} — не хватает ${cams.length - chTotal}.`,
        nvrs[0].p
      );
    for (const n of nvrs) {
      const L = nvrLoad(G, n),
        nm = n.label ? `«${n.label}»` : netModel(n).n;
      if (L.cams.length > L.ch)
        add(n, 'warn', `${nm}: камер ${L.cams.length}, а каналов ${L.ch} — добавьте регистратор.`, n.p);
      if (L.mbps > L.inMbps)
        add(
          n,
          'warn',
          `${nm}: поток камер ${f1(L.mbps)} Мбит/с больше входящей полосы ${L.inMbps} Мбит/с — снизьте битрейт.`,
          n.p
        );
      if (L.cams.length && L.days < nvrDays(n))
        add(
          n,
          'warn',
          `${nm}: архива хватит на ${f1(Math.floor(L.days * 10) / 10)} сут при записи без пауз, нужно ${nvrDays(n)} — добавьте диск или снизьте битрейт.`,
          n.p
        );
    }
  }
});
