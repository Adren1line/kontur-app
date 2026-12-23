/**
 * blocks/assembly/asm-route-why
 *
 * The words of the solver of the sketched routes (asm-route.js): the reason a chain is not assembled — the nearest try to a success with its number and what to do — and the
 * remarks about what an assembled chain passes by. Pure functions of what the search has counted.
 */
import { rwEdgeAt, rwTeeDn } from './asm-route-way.js';

/** A number for a message: whole millimetres. */
export const rwMm = v => String(Math.round(v));

/** A slope as a text: «0,02». */
function rwSlope(s) {
  return String(Math.round(s * 1000) / 1000).replace('.', ',');
}

/** The remarks of a chain about what it passes by: the furniture and the faces of the walls, one of a kind. */
export function rwSoft(ch, c) {
  const seen = new Set(),
    res = [];
  for (const s of c.soft) {
    const k = s.k + (s.o.id || '');
    if (seen.has(k)) continue;
    seen.add(k);
    const p = [0, 1, 2].map(i => (s.b.a[i] + s.b.b[i]) / 2);
    res.push({
      p,
      e: rwEdgeAt(ch, p),
      what: s.k === 'face' ? '' : s.n,
      msg:
        s.k === 'face'
          ? 'Труба частью в толще стены: нужна штроба'
          : `Труба проходит через «${s.n}»: нужен вырез или короб`
    });
  }
  return res;
}

/** The reason a branch has no place on its line: the longest free stretch and what the tee needs. */
export function rwNoRoom(C, me, k, Pj) {
  const { R } = C;
  const rd = R.dn(me.ch.d);
  const bd = rwTeeDn(C, me.ch.d, k.ch.d),
    tee = R.tees(me.ch.d, bd)[0];
  if (!tee)
    return {
      code: 'tee',
      edges: [k.ch.edges[0]],
      p: Pj,
      msg: `В серии нет тройника Ø${me.ch.d}×${k.ch.d}`,
      hint: 'подключите линию другого диаметра'
    };
  const room = Math.max(0, ...me.spans.flat().map(q => q.b - q.a));
  return {
    code: 'room',
    edges: [k.ch.edges[0]],
    p: Pj,
    mm: room - me.tees.length * 0,
    need: tee.len + rd.lmin,
    msg: `Тройнику Ø${me.ch.d}×${bd} нет места на линии: самый длинный свободный участок ${rwMm(room)} мм, нужно ${rwMm(tee.len + rd.lmin)} мм`,
    hint: 'разведите соседние врезки или удлините линию'
  };
}

/** The reason «not enough height»: the outlet leaf is `have` mm over the place the chain may begin at (S), the slope and the fittings lack `mm` more. */
export function rwTooLow(ch, rd, S, leaf, have, mm) {
  const need = Math.ceil(mm),
    where = S.tee ? 'врезки' : S.own ? 'соседней детали' : 'стояка';
  return {
    code: 'height',
    edges: [ch.edges[ch.edges.length - 1]],
    p: leaf.p,
    mm: need,
    have,
    msg: `«${leaf.n || 'Выпуск'}» → ${S.n || where}: до ${where} не хватает ${need} мм высоты: на уклон ${rwSlope(rd.smin)} и фитинги нужно ${rwMm(have + mm)} мм, ${have < 0 ? `а выпуск ниже врезки на ${rwMm(-have)} мм` : `есть ${rwMm(have)} мм`}`,
    hint: S.tee
      ? 'опустите линию, к которой подходит ответвление, или поднимите выпуск'
      : 'опустите врезку в стояк или поднимите выпуск'
  };
}
/** The reason a chain is not assembled, by what the tries lacked: the nearest one to a success, with the number and what to do. */
export function rwReason(C, ch, rd, starts, leaf, stat) {
  const { R } = C;
  const S = starts[0];
  const L = ch.Q.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ch.Q[i][0], p[1] - ch.Q[i][1]), 0);
  const where = S.tee ? 'врезки' : S.own ? 'соседней детали' : 'стояка';
  if (stat.clash) {
    const h = stat.clash,
      p = [0, 1, 2].map(k => (h.b.a[k] + h.b.b[k]) / 2);
    const nm = h.k === 'cap' && /эскиз/.test(h.n) ? 'соседнюю линию эскиза' : `«${h.n}»`;
    return {
      code: 'clash',
      edges: [rwEdgeAt(ch, p)],
      p,
      mm: h.mm,
      obj: h.o && h.o.id,
      what: h.n,
      body: { a: h.b.a, b: h.b.b, r: h.b.r },
      msg:
        h.k === 'stud'
          ? `Труба Ø${ch.d} идёт вдоль каркасной стены сквозь стойки: канализацию так не прокладывают`
          : `Труба Ø${ch.d} попадает в ${nm} на ${rwMm(h.mm)} мм, обхода рядом нет`,
      hint: h.k === 'stud' ? 'проведите линию перед стеной или поперёк неё' : 'проведите линию в обход'
    };
  }
  // the height is the reason where the way drawn with its slope and the two elbows of a drop asks for it (a long way round does not count)
  if (stat.height && stat.height.have + stat.height.mm <= 1.4 * rd.smin * L + 260) {
    return rwTooLow(ch, rd, S, leaf, stat.height.have, stat.height.mm);
  }
  if (stat.short) {
    const h = stat.short;
    const have = h.have - rd.dl,
      need = rd.lmin - rd.dl;
    const names = i => {
      if (i === 0) return S.tee ? 'тройником' : `портом «${S.n || 'стояка'}»`;
      return `отводом ${String(h.T.el[i - 1]).replace('.', ',')}°`;
    };
    const next = i =>
      i === h.T.dirs.length - 1
        ? `выпуском «${leaf.n || 'прибора'}»`
        : `отводом ${String(h.T.el[i]).replace('.', ',')}°`;
    return {
      code: 'short',
      edges: [rwEdgeAt(ch, h.p)],
      p: h.p,
      mm: have,
      need,
      msg:
        have < 1
          ? `Между ${names(h.i)} и ${next(h.i)} нет места для трубы: не хватает ${rwMm(need - have)} мм`
          : `Между ${names(h.i)} и ${next(h.i)} ${rwMm(have)} мм, самому короткому куску трубы Ø${ch.d} нужно ${rwMm(need)} мм`,
      hint: 'раздвиньте повороты: ведите линию длиннее или с меньшим числом поворотов'
    };
  }
  if (stat.excess) {
    const h = stat.excess;
    return {
      code: 'excess',
      edges: [ch.edges[ch.edges.length - 1]],
      p: leaf.p,
      mm: h.mm,
      msg: `Лишняя высота ${rwMm(h.mm)} мм: для вертикального опуска её мало, для уклона много (предел ${rwSlope(R.D.smax)})`,
      hint: 'нарисуйте опуск у прибора или поднимите врезку в стояк'
    };
  }
  return {
    code: 'form',
    edges: [ch.edges[0]],
    p: ch.Q[0],
    msg: `«${leaf.n || 'Выпуск'}»: повороты линии не собираются отводами серии (${rd.angs.map(a => String(a).replace('.', ',') + '°').join(', ')})`,
    hint: 'уберите острые повороты и подойдите к раструбу спереди'
  };
}
