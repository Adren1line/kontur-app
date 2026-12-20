/**
 * blocks/plumbing/asm-sewer-sim
 *
 * What the simulation of the sewer of the MEP mode (blocks/mep/mepsim-core.js) asks of the series POLO-KAL NG: the inner diameter of a pipe by its DN (the
 * table of the manual of Poloplast) and which row of the table А.1 of СП 30.13330.2020 a fixture of the project is (the simulation keeps the rows and their
 * numbers; here is only the knowledge of the kinds of the fixtures of this block). The record is given to the system as `sim` (asm-sewer.js).
 */
/**
 * The inner diameter di of a pipe POLO-KAL NG by DN, mm. Source: Poloplast, technical manual POLO-KAL NG, 2.1 «Pipe geometry», p. 20 (the knowledge base:
 * «10 Производители/Poloplast/POLO-KAL NG.md», the column di).
 */
const PK_DI = {
  32: 28.4,
  40: 36.4,
  50: 46.0,
  75: 69.8,
  90: 84.0,
  110: 103.2,
  125: 117.2,
  160: 150.2,
  200: 186.4,
  250: 232.8
};
/**
 * The least slope of a horizontal sewer pipe of the outer diameter d, mm — the one rule of the program for the checks of an assembly of the MEP mode
 * (pkmChecks, the system record `slopeMin`) and for the simulation (mepsim-core.js): СП 30.13330.2020, 19.1 — a piece whose self-cleaning is not shown by
 * calculation is laid at the slope 1/d (СП 40-107-2003, 4.14: «не менее 1/D»; D — the outer diameter in mm, СП 30.13330.2016, 8.4.2). The knowledge base:
 * «20 Монтаж и нормы/Нормы MEP — канализация (для симуляции).md», section 4. The same rule lays the auto route and checks the pipes (the old table SEW_MIN is gone).
 * @param {number} d  the outer diameter (DN of the series), mm
 * @returns {number|null}  the slope (a fraction), null without a diameter
 */
export function sewSlopeMin(d) {
  return d > 0 ? 1 / d : null;
}
/** The source of sewSlopeMin for the messages and the panels. */
export const SEW_SLOPE_SRC = 'СП 30.13330.2020, п. 19.1 (нерасчётный участок — уклон 1/d); СП 40-107-2003, п. 4.14';
/** The source of PK_DI for the panels. */
const PK_DI_SRC = 'Poloplast, руководство POLO-KAL NG, разд. 2.1, стр. 20';

/**
 * The row of the table А.1 (СП 30.13330.2020) of the fixture f docked by its sewer port w: { row (the key of the row in the simulation), n (the name for
 * the list), w (true — the fixture draws water: it counts in the number of fixtures N of the formula of the probability), note } — or null when the kind
 * has no row (its flow is not known: «нет данных нормы»).
 */
function pkSimFix(f, w) {
  if (!f || f.type !== 'fix') return null;
  const c = f.cfg || {},
    d = (w && w.d) || 0;
  const trap = d >= 100 ? 'trap100' : 'trap50';
  switch (f.kind) {
    case 'wcinst':
    case 'wcfloor':
      return { row: 'wc', n: 'Унитаз', w: true };
    case 'sink':
    case 'tecemod':
      return { row: 'basin', n: 'Умывальник', w: true };
    case 'ksink':
      return { row: 'ksink', n: 'Мойка', w: true };
    case 'bath':
      return { row: 'bath', n: 'Ванна', w: true };
    case 'shower':
      return c.base === 'tray'
        ? { row: 'showerLow', n: 'Душ с поддоном', w: true, note: 'поддон принят мелким (строка 10 таблицы А.1)' }
        : { row: trap, n: 'Душ с трапом', w: true };
    case 'fdrain':
      return { row: trap, n: 'Трап', w: false };
    case 'washer':
      return { row: 'washer', n: 'Стиральная машина', w: true };
    case 'vtrap':
      return /dish/.test(c.app || '')
        ? { row: 'dishwasher', n: 'Посудомоечная машина', w: true }
        : { row: 'washer', n: 'Стиральная машина', w: true };
    case 'wout':
      // an outlet of the wall for a fixture that is not drawn: by its use
      return c.use === 'basin'
        ? { row: 'basin', n: 'Умывальник (вывод)', w: true }
        : c.use === 'bidet'
          ? { row: 'bidet', n: 'Биде (вывод)', w: true }
          : c.use === 'wc'
            ? { row: 'wc', n: 'Унитаз (вывод)', w: true }
            : c.use === 'washer'
              ? { row: 'washer', n: 'Стиральная машина (вывод)', w: true }
              : null;
    default:
      return null;
  }
}
/** The record of the simulation of the series: di(d) → mm or null, diSrc, fix(f, w) → the row of a fixture, mat — the material of the tables of the risers. */
export const PK_SIM = {
  di: d => PK_DI[d] || null,
  dns: () => Object.keys(PK_DI).map(Number),
  diSrc: PK_DI_SRC,
  fix: pkSimFix,
  mat: 'pp'
};
