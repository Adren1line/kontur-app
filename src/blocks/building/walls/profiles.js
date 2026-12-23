/**
 * blocks/building/walls/profiles.js
 *
 * Profiles (sections) for door/window frames, extensions and casings.
 */
import { S } from '../../../core/document.js';
import { docDefaults } from '../../../core/history.js';
import { trimProfiles } from '../../finishes/index.js';
import { frSteel } from '../openings/doors.js';

/* profiles (sections) for frames, extensions, casings */
// Convention: plan section of the LEFT jamb. +X — towards the opening, +Y — towards the face side (side A, where the leaf closes).
export const PK = {
  frame: {
    n: 'Коробка',
    an: [
      ['B', 'База', 'угол коробки у края проёма в плоскости лицевой стороны'],
      ['L', 'Притвор', 'кромка и лицевая плоскость закрытого полотна'],
      ['E', 'Стык с добором', 'куда вставляется добор (сторона Б)'],
      ['C', 'Стык с наличником', 'внутренний край наличника на стороне А']
    ]
  },
  ext: {
    n: 'Добор',
    an: [
      ['F', 'Стык с коробкой', 'совмещается с точкой E коробки'],
      ['C', 'Стык с наличником', 'внутренний край наличника на стороне Б; дальний край тянется до плоскости стены']
    ]
  },
  casing: { n: 'Наличник', an: [['W', 'Прилегание', 'внутренний угол наличника у плоскости стены']] }
};
export function defaultProfiles() {
  const arc = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    arc.push([-70 * t, 6 + 6 * Math.sin(Math.PI * t)]);
  }
  return [
    {
      id: 'fr_std',
      kind: 'frame',
      name: 'Коробка МДФ 34×75 с четвертью',
      color: '#e8e2d6',
      pts: [
        [0, 0],
        [22, 0],
        [22, -41],
        [34, -41],
        [34, -75],
        [0, -75]
      ],
      an: { B: [0, 0], L: [23, 0], E: [24, -75], C: [16, 0] }
    },
    {
      id: 'fr_tel',
      kind: 'frame',
      name: 'Коробка телескопическая 40×74',
      color: '#e8e2d6',
      pts: [
        [0, 0],
        [26, 0],
        [26, -41],
        [40, -41],
        [40, -74],
        [34, -74],
        [34, -64],
        [30, -64],
        [30, -74],
        [0, -74]
      ],
      an: { B: [0, 0], L: [27, 0], E: [30, -64], C: [20, 0] }
    },
    {
      id: 'fr_hid',
      kind: 'frame',
      name: 'Скрытый короб, алюминий 45 мм',
      color: '#c3c8ce',
      pts: [
        [-20, 0],
        [13, 0],
        [13, -45],
        [0, -45],
        [0, -3],
        [-20, -3]
      ],
      an: { B: [0, 0], L: [14, 0], E: [0, -45], C: [13, 0] }
    },
    {
      id: 'ext_10',
      kind: 'ext',
      name: 'Добор 10 мм',
      color: '#e8e2d6',
      pts: [
        [0, 0],
        [10, 0],
        [10, -100],
        [0, -100]
      ],
      an: { F: [0, 0], C: [4, -100] }
    },
    {
      id: 'ext_tel',
      kind: 'ext',
      name: 'Добор телескопический 12 мм',
      color: '#e8e2d6',
      pts: [
        [0, 10],
        [4, 10],
        [4, 0],
        [12, 0],
        [12, -100],
        [0, -100]
      ],
      an: { F: [0, 10], C: [6, -100] }
    },
    {
      id: 'cas_flat',
      kind: 'casing',
      name: 'Наличник плоский 70×8',
      color: '#e8e2d6',
      pts: [
        [-70, 0],
        [0, 0],
        [0, 8],
        [-70, 8]
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'cas_round',
      kind: 'casing',
      name: 'Наличник полукруглый 70×12',
      color: '#e8e2d6',
      pts: [[0, 0], ...arc, [-70, 0]],
      an: { W: [0, 0] }
    },
    {
      id: 'cas_tel',
      kind: 'casing',
      name: 'Наличник телескопический 70×10',
      color: '#e8e2d6',
      pts: [
        [-64, 0],
        [2, 0],
        [2, -10],
        [5, -10],
        [5, 0],
        [6, 0],
        [6, 10],
        [-64, 10]
      ],
      an: { W: [6, 0] }
    },
    frSteel(),
    ...trimProfiles()
  ];
}
/** Read-only profile libraries of manufacturers (not stored in the document): id → profile. Filled by the owners of the data (finishes registers Evroplast). */
const PROF_LIB = new Map();
/** Registers a library of read-only profiles ({id, kind, name, pts, an, group, …}); a profile id may then be used as `prof` of an element. */
export function profLibAdd(list) {
  for (const p of list) PROF_LIB.set(p.id, p);
}
/** All profiles of the manufacturer libraries (of one kind when given). */
const profLibAll = kind => [...PROF_LIB.values()].filter(p => !kind || p.kind === kind);
/** Profiles of a library (by its key `lib`) whose name or id contains the text (case-insensitive, spaces and hyphens are ignored); an empty text gives all of them. */
export function profLibFind(q, lib) {
  const n = s =>
    String(s || '')
      .toLowerCase()
      .replace(/[\s\-–,.]/g, '');
  const t = n(q);
  return [...PROF_LIB.values()].filter(p => p.lib === lib && (!t || n(p.name).includes(t) || n(p.art).includes(t)));
}
/** The library profile with this id, or undefined. */
export const profLibGet = id => PROF_LIB.get(id);
/** The profile of a kind by id: the document's own, then a manufacturer library, then a built-in one, then the first of the kind. */
export function getProf(id, kind) {
  return (
    S.profiles.find(p => p.id === id && p.kind === kind) ||
    (PROF_LIB.get(id) && PROF_LIB.get(id).kind === kind ? PROF_LIB.get(id) : 0) ||
    // a built-in profile the document does not carry (the steel frame of an entry door in an older project): by its id, not the first of the kind
    defaultProfiles().find(p => p.id === id && p.kind === kind) ||
    S.profiles.find(p => p.kind === kind) ||
    defaultProfiles().find(p => p.kind === kind)
  );
}
/** Options [id, name, group?] of the profiles of a kind: the document's, then the library ones (with the group name as the third item). */
export const profOpts = kind => [
  ...S.profiles.filter(p => p.kind === kind).map(p => [p.id, p.name]),
  ...profLibAll(kind).map(p => [p.id, p.name, p.group])
];
export const profReady = p => PK[p.kind].an.every(([k]) => p.an && p.an[k]);

docDefaults.profiles = defaultProfiles;
