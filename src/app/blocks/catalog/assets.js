import { P, convexHull } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';

/**
 * core/assets.js
 *
 * Asset store (IndexedDB) for imported 3D models and thumbnails, built-in procedural catalogue items.
 */



/* asset store */
export const ASSETS = new Map();
export const idb = {
  db: null,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('kontur', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        };
        r.onsuccess = () => {
          idb.db = r.result;
          res(true);
        };
        r.onerror = () => res(false);
      } catch (_) {
        res(false);
      }
    });
  },
  run(store, mode, fn) {
    return new Promise(res => {
      if (!idb.db) return res(null);
      try {
        const t = idb.db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => res(req && 'result' in req ? req.result : true);
        t.onerror = t.onabort = () => res(null);
      } catch (_) {
        res(null);
      }
    });
  },
  /** Set by core/vault.js: a record of the asset store on its way to the disk (attached files go encrypted). */
  seal: null,
  async put(store, v, k) {
    if (store === 'assets' && idb.seal) v = await idb.seal(v);
    return idb.run(store, 'readwrite', s => (k === undefined ? s.put(v) : s.put(v, k)));
  },
  async putMany(store, arr) {
    if (store === 'assets' && idb.seal) arr = await Promise.all(arr.map(idb.seal));
    return idb.run(store, 'readwrite', s => {
      arr.forEach(v => s.put(v));
      return null;
    });
  },
  del(store, k) {
    return idb.run(store, 'readwrite', s => s.delete(k));
  },
  delMany(store, ks) {
    return idb.run(store, 'readwrite', s => {
      ks.forEach(k => s.delete(k));
      return null;
    });
  },
  get(store, k) {
    return idb.run(store, 'readonly', s => s.get(k));
  },
  all(store) {
    return idb.run(store, 'readonly', s => s.getAll());
  }
};
export function hex2rgb(h) {
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}
export function assetGeomInfo(a) {
  const mn = [Infinity, Infinity, Infinity],
    mx = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (const m of a.meshes) {
    const p = m.pos;
    n += p.length / 3;
    for (let i = 0; i < p.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const v = p[i + k];
        if (v < mn[k]) mn[k] = v;
        if (v > mx[k]) mx[k] = v;
      }
  }
  if (!n) {
    mn.fill(0);
    mx.fill(0);
  }
  const step = Math.max(1, Math.floor(n / 30000));
  const xy = [];
  // a triangle soup repeats every vertex several times: a point enters the hull input once (the hull does not change)
  const seen = new Set();
  let i = 0;
  for (const m of a.meshes) {
    const p = m.pos;
    for (let j = 0; j < p.length; j += 3) {
      if (i++ % step !== 0) continue;
      const x = Math.round(p[j]),
        y = Math.round(p[j + 1]);
      const k = (x + 5e6) * 1e7 + (y + 5e6);
      if (Number.isFinite(k) && Math.abs(x) < 5e6 && Math.abs(y) < 5e6) {
        if (seen.has(k)) continue;
        seen.add(k);
      }
      xy.push(P(x, y));
    }
  }
  a.bbox = { min: mn, max: mx };
  a.hull = convexHull(xy).map(q => [q.x, q.y]);
  a.tris = Math.round(n / 3);
  return a;
}
export function normalizeAsset(a) {
  const b = a.bbox,
    cx = (b.min[0] + b.max[0]) / 2,
    cy = (b.min[1] + b.max[1]) / 2,
    z = b.min[2];
  for (const m of a.meshes) {
    const p = m.pos;
    for (let i = 0; i < p.length; i += 3) {
      p[i] -= cx;
      p[i + 1] -= cy;
      p[i + 2] -= z;
    }
  }
  return assetGeomInfo(a);
}
export function saveAsset(a) {
  ASSETS.set(a.id, a);
  return idb.put('assets', a);
}

/* ---- built-in catalog: procedural, mm, origin at floor centre ---- */
export function builtins() {
  const fab = '#8c93a0',
    fabL = '#a3aab6',
    wood = '#b48a5c',
    woodD = '#6e5238',
    white = '#e9ecef',
    cer = '#f3f4f6',
    chrome = '#c7ccd2',
    black = '#2b2f35',
    glass = '#9fd3ee',
    green = '#5f8f4e',
    terra = '#b5674a',
    lamp = '#f2efe6';
  const L = [];
  const add = (id, name, cat, props, tags, build, defZ = 0) => {
    const mb = MB();
    build(mb);
    L.push(
      assetGeomInfo({
        id: 'b_' + id,
        name,
        cat,
        tags,
        props,
        source: 'builtin',
        meshes: mb.meshes(),
        inCatalog: true,
        builtin: true,
        created: 0,
        defZ
      })
    );
  };
  // designer palette
  const boucle = '#e8e2d6',
    linen = '#cfc6b8',
    greige = '#a59d92',
    sage = '#8e9b86',
    rust = '#b8714d',
    oak = '#c49a6c',
    oakL = '#d6b48a',
    walnut = '#6f4b33',
    steel = '#2c2e31',
    brass = '#c2a05a',
    quartz = '#ece9e3',
    travert = '#d9cdb8',
    porc = '#f6f6f4';
  /** tapered round legs */
  const tlegs = (mb, pts, h, r0 = 22, r1 = 14, c = oak) =>
    pts.forEach(([x, y]) => mb.cyl(x, y, 0, h, r1, c, 16, 1, r0));
  /** slim square metal legs */
  const mlegs = (mb, pts, h, s = 12, c = steel) => pts.forEach(([x, y]) => mb.box(x - s, y - s, 0, x + s, y + s, h, c));
  add(
    'sofa',
    'Диван «Норд», 3-местный, мягкие подушки',
    'Мебель',
    { Производитель: 'Студия мебели', Артикул: 'SOF-2200', Цена: 389000, Материал: 'Букле, молочный; дуб' },
    ['диван', 'гостиная'],
    mb => {
      mb.tag('Цоколь');
      mb.box(-1040, -420, 0, 1040, 420, 90, steel);
      mb.tag('Корпус');
      mb.rbox(-1100, -475, 90, 1100, 475, 400, 45, boucle);
      mb.tag('Подлокотники');
      mb.rbox(-1100, -475, 300, -910, 475, 640, 80, boucle);
      mb.rbox(910, -475, 300, 1100, 475, 640, 80, boucle);
      mb.tag('Подушки сиденья');
      mb.rbox(-905, -455, 380, -4, 250, 540, 70, boucle);
      mb.rbox(4, -455, 380, 905, 250, 540, 70, boucle);
      mb.tag('Подушки спинки');
      mb.rbox(-905, 190, 520, -4, 470, 860, 95, boucle);
      mb.rbox(4, 190, 520, 905, 470, 860, 95, boucle);
      mb.tag('Декоративные подушки');
      mb.rbox(-860, 90, 520, -440, 230, 900, 60, rust);
      mb.rbox(470, 90, 520, 850, 220, 860, 60, sage);
    }
  );
  add(
    'armchair',
    'Кресло «Ракушка», букле',
    'Мебель',
    { Производитель: 'Студия мебели', Артикул: 'ARM-850', Цена: 164000, Материал: 'Букле, дуб' },
    ['кресло'],
    mb => {
      tlegs(
        mb,
        [
          [-330, -330],
          [330, -330],
          [-330, 330],
          [330, 330]
        ],
        140,
        24,
        16
      );
      mb.tag('Основание');
      mb.rbox(-410, -410, 140, 410, 410, 400, 110, boucle);
      mb.tag('Спинка и подлокотники');
      mb.rbox(-425, 150, 250, 425, 425, 780, 130, boucle);
      mb.rbox(-425, -380, 250, -250, 300, 640, 85, boucle);
      mb.rbox(250, -380, 250, 425, 300, 640, 85, boucle);
      mb.tag('Подушка');
      mb.rbox(-255, -395, 390, 255, 160, 500, 50, boucle);
    }
  );
  add(
    'dtable',
    'Стол обеденный 1600×900, дуб',
    'Мебель',
    { Производитель: 'Массив', Артикул: 'TBL-1690', Цена: 212000, Материал: 'Дуб, масло' },
    ['стол', 'кухня'],
    mb => {
      mb.tag('Столешница');
      mb.rbox(-800, -450, 718, 800, 450, 750, 14, oakL);
      mb.tag('Царга');
      mb.box(-680, -340, 650, 680, -320, 718, oak);
      mb.box(-680, 320, 650, 680, 340, 718, oak);
      mb.tag('Ножки');
      tlegs(
        mb,
        [
          [-690, -350],
          [690, -350],
          [-690, 350],
          [690, 350]
        ],
        718,
        30,
        20
      );
    }
  );
  add(
    'chair',
    'Стул «Вена», гнутая спинка',
    'Мебель',
    { Производитель: 'Массив', Артикул: 'CHR-45', Цена: 48000, Материал: 'Дуб, шалфейная ткань' },
    ['стул', 'кухня'],
    mb => {
      tlegs(
        mb,
        [
          [-185, -190],
          [185, -190],
          [-185, 190],
          [185, 190]
        ],
        430,
        18,
        12
      );
      mb.tag('Сиденье');
      mb.rbox(-225, -235, 425, 225, 225, 480, 22, sage);
      mb.tag('Спинка');
      for (const [x, y] of [
        [-190, 205],
        [190, 205]
      ])
        mb.cyl(x, y, 470, 760, 12, oak, 12);
      mb.rbox(-230, 175, 640, 230, 230, 820, 25, oak);
    }
  );
  add(
    'bed',
    'Кровать 1800×2000 с мягким изголовьем',
    'Мебель',
    { Производитель: 'Сон', Артикул: 'BED-1820', Цена: 298000, Материал: 'Лён, греж; дуб' },
    ['кровать', 'спальня'],
    mb => {
      mb.tag('Цоколь');
      mb.box(-860, -1000, 0, 860, 960, 80, steel);
      mb.tag('Основание');
      mb.rbox(-920, -1060, 80, 920, 1010, 360, 50, linen);
      mb.tag('Матрас');
      mb.rbox(-890, -1030, 360, 890, 990, 560, 55, porc);
      mb.tag('Покрывало');
      mb.rbox(-905, -1045, 470, 905, 380, 590, 50, greige);
      mb.tag('Подушки');
      mb.rbox(-820, 650, 540, -40, 960, 700, 70, porc);
      mb.rbox(40, 650, 540, 820, 960, 700, 70, porc);
      mb.rbox(-560, 560, 560, 560, 680, 790, 60, rust);
      mb.tag('Изголовье (каретная стяжка — каналы)');
      for (let i = 0; i < 7; i++) {
        const x0 = -960 + i * (1920 / 7);
        mb.rbox(x0 + 4, 1000, 300, x0 + 1920 / 7 - 4, 1090, 1180, 75, linen);
      }
    }
  );
  add(
    'wardrobe',
    'Шкаф 2000×600, фасады без ручек',
    'Мебель',
    { Производитель: 'Корпус', Артикул: 'WRD-2060', Цена: 356000, Материал: 'МДФ эмаль, греж' },
    ['шкаф', 'хранение'],
    mb => {
      mb.tag('Корпус');
      mb.box(-1000, -280, 80, 1000, 300, 2400, '#e9e6e0');
      mb.tag('Цоколь');
      mb.box(-980, -250, 0, 980, 290, 80, steel);
      mb.tag('Фасады');
      for (let i = 0; i < 4; i++) {
        const x0 = -1000 + i * 500;
        mb.rbox(x0 + 2, -300, 82, x0 + 498, -280, 2398, 3, '#ddd6cb');
        mb.tag('Профиль-ручка');
        const hx = i % 2 ? x0 + 6 : x0 + 494;
        mb.box(hx - 4, -306, 900, hx + 4, -300, 1500, brass);
        mb.tag('Фасады');
      }
    }
  );
  add(
    'tv',
    'Тумба ТВ 1800 подвесная, рифлёный фасад',
    'Мебель',
    { Производитель: 'Корпус', Артикул: 'TV-1800', Цена: 96000, Материал: 'Шпон ореха' },
    ['тумба', 'гостиная'],
    mb => {
      mb.tag('Корпус');
      mb.rbox(-900, -200, 0, 900, 210, 370, 6, walnut);
      mb.tag('Рифлёный фасад');
      for (let x = -890; x < 880; x += 32) mb.rbox(x, -214, 12, x + 26, -196, 358, 9, walnut);
    },
    250
  );
  add(
    'desk',
    'Письменный стол 1400×700, дуб и сталь',
    'Мебель',
    { Производитель: 'Массив', Артикул: 'DSK-1470', Цена: 118000, Материал: 'Дуб, металл' },
    ['стол', 'кабинет'],
    mb => {
      mb.tag('Столешница');
      mb.rbox(-700, -350, 722, 700, 350, 750, 10, oakL);
      mb.tag('Опоры (П-рама)');
      for (const x of [-640, 640]) {
        mb.box(x - 20, -320, 0, x + 20, -300, 722, steel);
        mb.box(x - 20, 300, 0, x + 20, 320, 722, steel);
        mb.box(x - 20, -320, 690, x + 20, 320, 722, steel);
        mb.box(x - 20, -320, 0, x + 20, 320, 20, steel);
      }
    }
  );
  add(
    'kitchen',
    'Кухонный модуль 600, кварцевая столешница',
    'Мебель',
    { Производитель: 'Кухни', Артикул: 'KM-600', Цена: 72000, Материал: 'МДФ эмаль, кварц' },
    ['кухня', 'модуль'],
    mb => {
      mb.tag('Цоколь');
      mb.box(-298, -250, 0, 298, 260, 100, steel);
      mb.tag('Корпус');
      mb.box(-300, -280, 100, 300, 280, 860, '#ebe8e2');
      mb.tag('Фасад');
      mb.rbox(-298, -300, 102, 298, -280, 858, 3, sage);
      mb.tag('Ручка');
      mb.box(-200, -318, 820, 200, -300, 832, brass);
      mb.tag('Столешница');
      mb.rbox(-300, -320, 860, 300, 300, 900, 4, quartz);
    }
  );
  add(
    'rug',
    'Ковёр 2000×3000 с бордюром',
    'Отделка',
    { Производитель: 'Текстиль', Артикул: 'RUG-2030', Цена: 84000, Материал: 'Шерсть' },
    ['ковёр', 'текстиль'],
    mb => {
      mb.rbox(-1000, -1500, 0, 1000, 1500, 10, 5, '#b9a68a');
      mb.rbox(-880, -1380, 1, 880, 1380, 12, 5, '#d8cdb9');
    }
  );
  add(
    'plant',
    'Растение в керамическом кашпо',
    'Мебель',
    { Производитель: 'Флора', Артикул: 'PLT-12', Цена: 36000 },
    ['декор', 'растение'],
    mb => {
      mb.tag('Кашпо');
      mb.smooth(true);
      mb.cyl(0, 0, 0, 40, 130, travert, 32, 1, 150);
      mb.cyl(0, 0, 40, 420, 150, travert, 32, 1, 175);
      mb.cyl(0, 0, 400, 425, 175, '#5b4636', 32);
      mb.smooth(false);
      mb.tag('Стебли');
      for (const [x, y, h] of [
        [-40, 10, 1100],
        [50, -30, 1300],
        [10, 60, 900]
      ])
        mb.cyl(x, y, 400, h, 9, '#4f6b3c', 8);
      mb.tag('Листва');
      // crown of small leaf clusters (olive-tree like), deterministic pseudo-random
      let sd = 7;
      const rnd = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 26; i++) {
        const a = rnd() * Math.PI * 2,
          rr = 60 + rnd() * 230,
          z = 820 + rnd() * 560,
          s = 70 + rnd() * 60;
        const x = Math.cos(a) * rr,
          y = Math.sin(a) * rr;
        mb.rbox(
          x - s,
          y - s * 0.6,
          z - s * 0.35,
          x + s,
          y + s * 0.6,
          z + s * 0.35,
          s * 0.35,
          ['#5e8a4e', '#6f9a5c', '#557f46', '#7aa566'][i % 4],
          4
        );
      }
    }
  );
  add(
    'ctable',
    'Журнальный стол круглый Ø900, травертин',
    'Мебель',
    { Производитель: 'Камень', Артикул: 'CT-90', Цена: 142000, Материал: 'Травертин' },
    ['стол', 'гостиная'],
    mb => {
      mb.smooth(true);
      mb.tag('Столешница');
      mb.cyl(0, 0, 340, 380, 450, travert, 48);
      mb.tag('Опора');
      mb.cyl(0, 0, 0, 340, 260, travert, 40, 1, 300);
      mb.smooth(false);
    }
  );
  add(
    'sideboard',
    'Комод 1600×450, шпон дуба',
    'Мебель',
    { Производитель: 'Корпус', Артикул: 'SB-1645', Цена: 128000, Материал: 'Шпон дуба, латунь' },
    ['комод', 'хранение'],
    mb => {
      tlegs(
        mb,
        [
          [-740, -170],
          [740, -170],
          [-740, 170],
          [740, 170]
        ],
        160,
        16,
        12,
        steel
      );
      mb.tag('Корпус');
      mb.rbox(-800, -225, 160, 800, 225, 800, 8, oak);
      mb.tag('Фасады');
      for (let i = 0; i < 4; i++) {
        const x0 = -790 + i * 395;
        mb.rbox(x0 + 3, -232, 172, x0 + 392, -222, 788, 4, oakL);
        mb.cyl(x0 + 196, -240, 470, 482, 14, brass, 16);
      }
    }
  );
  add(
    'pouf',
    'Пуф круглый Ø500',
    'Мебель',
    { Производитель: 'Студия мебели', Артикул: 'PF-50', Цена: 26000, Материал: 'Букле' },
    ['пуф', 'гостиная'],
    mb => {
      mb.rbox(-250, -250, 0, 250, 250, 420, 200, rust, 6);
    }
  );
  add(
    'bath',
    'Ванна отдельностоящая 1700×800',
    'Сантехника',
    { Производитель: 'Сантех', Артикул: 'BTH-1780', Цена: 254000, Материал: 'Литьевой камень' },
    ['ванна', 'санузел'],
    mb => {
      mb.tag('Ванна');
      mb.rbox(-850, -400, 0, 850, 400, 600, 240, porc, 6);
      mb.rbox(-760, -320, 220, 760, 320, 640, 220, '#dfe3e7', 6);
    }
  );
  add(
    'wc',
    'Унитаз подвесной безободковый',
    'Сантехника',
    { Производитель: 'Сантех', Артикул: 'WC-530', Цена: 89000, Материал: 'Фарфор' },
    ['унитаз', 'санузел'],
    mb => {
      mb.tag('Чаша');
      mb.rbox(-180, -330, 290, 180, 200, 410, 120, porc, 6);
      mb.tag('Сиденье');
      mb.rbox(-182, -340, 405, 182, 190, 430, 12, '#fbfbfa');
      mb.tag('Кнопка смыва');
      mb.rbox(-120, 192, 980, 120, 205, 1140, 8, '#d9dcdf');
    }
  );
  add(
    'sink',
    'Тумба подвесная 800 с накладной раковиной',
    'Сантехника',
    { Производитель: 'Сантех', Артикул: 'SNK-800', Цена: 118000, Материал: 'Шпон ореха, кварц, фарфор' },
    ['раковина', 'санузел'],
    mb => {
      mb.tag('Тумба');
      mb.rbox(-400, -230, 420, 400, 240, 820, 6, walnut);
      mb.box(-398, -236, 615, 398, -230, 619, '#3a2c22');
      mb.tag('Столешница');
      mb.rbox(-410, -250, 820, 410, 250, 845, 4, quartz);
      mb.tag('Раковина');
      mb.smooth(true);
      mb.cyl(0, -20, 845, 990, 175, porc, 40, 1, 210);
      mb.cyl(0, -20, 980, 992, 196, '#e3e6e9', 40);
      mb.smooth(false);
      mb.tag('Смеситель');
      mb.cyl(0, 210, 845, 1180, 14, brass, 14);
      mb.tube([0, 210, 1180], [0, 90, 1180], 12, brass, 12);
    },
    0
  );
  add(
    'shower',
    'Душевой поддон 900 с ограждением',
    'Сантехника',
    { Производитель: 'Сантех', Артикул: 'SHW-900', Цена: 131000, Материал: 'Литьевой камень, стекло 8 мм' },
    ['душ', 'санузел'],
    mb => {
      mb.tag('Поддон');
      mb.rbox(-450, -450, 0, 450, 450, 35, 8, '#e7e4df');
      mb.box(-300, -40, 34, 300, 40, 36, '#9aa1a9');
      mb.tag('Стекло');
      mb.box(-450, 442, 35, 450, 450, 2000, glass, 0.3);
      mb.box(442, -450, 35, 450, 450, 2000, glass, 0.3);
      mb.tag('Профиль');
      mb.box(-450, 438, 1990, 450, 452, 2010, steel);
      mb.box(438, -450, 1990, 452, 450, 2010, steel);
      mb.tag('Тропический душ');
      mb.cyl(0, 0, 2050, 2060, 150, steel, 32);
    }
  );
  add(
    'pendant',
    'Светильник подвесной, купол',
    'Освещение',
    {
      Производитель: 'Свет',
      Артикул: 'PND-44',
      Цена: 42000,
      Мощность: '12 Вт, 3000K',
      'Высота установки': '2700 мм (потолок)'
    },
    ['свет', 'подвес'],
    mb => {
      mb.cyl(0, 0, 2690, 2700, 50, brass, 24);
      mb.cyl(0, 0, 2250, 2690, 3, steel, 8);
      mb.smooth(true);
      mb.cyl(0, 0, 2050, 2140, 230, steel, 48, 1, 160);
      mb.cyl(0, 0, 2140, 2250, 160, steel, 48, 1, 40);
      mb.smooth(false);
      mb.cyl(0, 0, 2048, 2052, 215, lamp, 48);
    }
  );
  add(
    'spot',
    'Светильник встраиваемый',
    'Освещение',
    {
      Производитель: 'Свет',
      Артикул: 'SPT-90',
      Цена: 8600,
      Мощность: '7 Вт, 4000K',
      'Высота установки': '2700 мм (потолок)'
    },
    ['свет', 'точечный'],
    mb => {
      mb.cyl(0, 0, 2690, 2700, 45, white, 24);
      mb.cyl(0, 0, 2680, 2690, 30, steel, 24);
    }
  );
  add(
    'floorlamp',
    'Торшер-тренога',
    'Освещение',
    { Производитель: 'Свет', Артикул: 'FLR-17', Цена: 58000 },
    ['свет', 'торшер'],
    mb => {
      for (const a of [0, 2.1, 4.2]) mb.tube([Math.cos(a) * 260, Math.sin(a) * 260, 0], [0, 0, 1350], 9, oak, 10);
      mb.smooth(true);
      mb.cyl(0, 0, 1300, 1620, 220, linen, 40, 1, 200);
      mb.smooth(false);
    }
  );
  add(
    'socket',
    'Розетка 220 В',
    'Электрика',
    { Производитель: 'Электро', Артикул: 'SCK-16A', Цена: 2900, Напряжение: '220 В', 'Высота установки': '300 мм' },
    ['розетка'],
    mb => {
      mb.rbox(-40, -12, 260, 40, 0, 340, 6, white);
      mb.cyl(-12, -14, 296, 304, 4, black, 8);
      mb.cyl(12, -14, 296, 304, 4, black, 8);
    }
  );
  add(
    'switch',
    'Выключатель',
    'Электрика',
    { Производитель: 'Электро', Артикул: 'SWT-1', Цена: 2400, 'Высота установки': '900 мм' },
    ['выключатель'],
    mb => {
      mb.rbox(-40, -12, 860, 40, 0, 940, 6, white);
      mb.rbox(-28, -18, 872, 28, -10, 928, 4, '#eceef0');
    }
  );
  add(
    'vent',
    'Решётка вентиляционная Ø250',
    'Вентиляция',
    { Производитель: 'Вент', Артикул: 'VNT-250', Цена: 6800, Диаметр: 'Ø250', 'Высота установки': '2700 мм (потолок)' },
    ['вентиляция', 'решётка'],
    mb => {
      mb.cyl(0, 0, 2688, 2700, 125, '#dfe3e8', 32);
      mb.cyl(0, 0, 2683, 2688, 95, '#9aa1a9', 32);
    }
  );
  add(
    'radiator',
    'Радиатор трубчатый 1000×500',
    'Отопление',
    { Производитель: 'Тепло', Артикул: 'RAD-1050', Цена: 66000, Мощность: '1250 Вт' },
    ['радиатор', 'отопление'],
    mb => {
      mb.smooth(true);
      for (let x = -480; x <= 480; x += 48) {
        mb.cyl(x, -18, 150, 650, 12, '#ecebe7', 12);
        mb.cyl(x, 18, 150, 650, 12, '#ecebe7', 12);
      }
      mb.smooth(false);
      mb.rbox(-500, -30, 150, 500, 30, 190, 12, '#ecebe7');
      mb.rbox(-500, -30, 610, 500, 30, 650, 12, '#ecebe7');
    }
  );
  return L;
}

