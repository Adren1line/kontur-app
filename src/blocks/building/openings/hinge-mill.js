/**
 * blocks/building/openings/hinge-mill.js
 *
 * The mortises of the door hinges by the drawings of the makers (HINGE_MILL): the numbers of the drawing set of a door
 * (door-drawings.js: the list of the millings, the nodes of the technical task) and the thickness of the jamb under a
 * concealed hinge (doors.js doorModel → frameForHinges). The drawings never read the 3D models of the hinges (their
 * `meta.cut` cuts only the 3D for the show); the knowledge base «Петля скрытая Morelli HH-1 HH-2», «Петля карточная PUNTO».
 */
/**
 * Hinge mortises, mm: in the leaf edge and the frame. card — two cards mortised flush (card 100 × 30 × 2.5);
 * butterfly — surface mounted, no mortise; barrel — two threaded pins in drilled holes; hidden — a 3D concealed hinge
 * (plate and body in a two-step pocket; `frameSteps` — the pocket of the frame where it differs from the leaf one,
 * `frameDepth` — how deep the pocket goes into the jamb, the jamb is thickened under it: frameForHinges; `clear` — the gap between
 * the leaf and the jamb on the side of the hinges: hingeClear).
 */
export const HINGE_MILL = {
  card: {
    n: 'Карточная петля',
    // the card: 100 long, 31.5 wide (35 from the axis of the barrel minus 3.5 to the barrel — a measure of the model of the
    // maker, doorhinge/punto-100x70x25), 2.5 thick (the drawing, the view from above)
    steps: [{ L: 100, W: 31.5, D: 2.5, nm: 'карта' }],
    screws: 4,
    sd: 6,
    // Punto 100×70 (the drawing of the owner, 2026-12-14): 4 holes Ø6 staggered 15 / 9 mm from the outer edge of the card,
    // step 27, 9.5 from the ends
    dwg: {
      src: 'Punto 100×70, чертёж владельца; ширина карты — промер модели doorhinge/punto-100x70x25',
      L: 100,
      total: 70,
      barrel: 12,
      hd: 6,
      step: 27,
      end: 9.5,
      cols: [15, 9]
    }
  },
  butterfly: { n: 'Петля-бабочка', steps: [], screws: 4, sd: 3.5, note: 'накладная, без врезки' },
  barrel: { n: 'Ввертная петля', holes: [{ d: 6, D: 55, dz: 26 }], note: 'два ввёртных штыря Ø6 в полотно и коробку' },
  hidden: {
    n: 'Скрытая петля 3D',
    // Morelli HH-1 / HH-2, the scheme of the mortise of the maker (the instruction of HH-2, «Схема врезки (совпадает с HH-1)»,
    // «Коробка» / «Дверь»): the plate pocket 110 × 24 (12 + 12 from the axis), 5 deep in the frame and 7 in the leaf; the body
    // pocket 78 long, 27 deep; the screws at 92; the pocket 4 from the face; the gap 1.6 … 4.6. The deeper half of the hinge
    // (the plate 110 with the holes A, the body 26) goes into the frame, the half with the oval holes B and the holes F «для
    // крепления двери» (the plate 105, the body 25.5) — into the leaf.
    steps: [
      { L: 110, W: 24, D: 7, nm: 'карта' },
      { L: 78, W: 24, D: 27, nm: 'корпус' }
    ],
    frameSteps: [
      { L: 110, W: 24, D: 5, nm: 'карта' },
      { L: 78, W: 24, D: 27, nm: 'корпус' }
    ],
    frameDepth: 27,
    // the gap between the leaf and the jamb on the side of the hinges, mm (the owner, 2026-12-22; the maker: 1.6 … 4.6)
    clear: 3,
    screws: 6,
    sd: 5,
    dwg: {
      src: 'Morelli HH-2 (HH-1), инструкция производителя: схема врезки «Коробка» / «Дверь»',
      L: 110,
      W: 24,
      body: 78,
      D: 27,
      plate: { frame: 5, leaf: 7 },
      card: { frame: 110, leaf: 105 },
      depth: { frame: 26, leaf: 25.5 },
      face: 4,
      gap: [1.6, 4.6],
      pitch: 92,
      hd: 5
    }
  }
};

/** The least wood (metal) left under the deepest pocket of a concealed hinge in the jamb, mm (a frame under concealed hinges). */
const FRAME_FLOOR = 3;

/**
 * The frame profile of a door thickened under its concealed hinges: when the pocket of the hinge (`HINGE_MILL[type].frameDepth`,
 * from the face of the jamb — the anchor C of the profile — to the back B) leaves less than FRAME_FLOOR, the whole jamb grows
 * towards the opening (the face and every point at or past it move by the same step, the anchors L and C with them; the wall
 * side stays): one profile serves every hinge, the thickness follows the hinge chosen. The profile itself is not changed.
 * @param {object} fr the frame profile (getProf)
 * @param {object} c the configuration of the door (e.cfg)
 * @returns {object} the same profile or its thickened copy (`jamb` — the thickness of the jamb, `base` — the id of the profile)
 */
export function frameForHinges(fr, c) {
  const HM = c && c.hinges && HINGE_MILL[c.hinges.type];
  if (!fr || !fr.an || !fr.an.C || !HM || !HM.frameDepth || c.mode === 'entry') return fr;
  const back = (fr.an.B || [0, 0])[0],
    face = fr.an.C[0],
    need = HM.frameDepth + FRAME_FLOOR;
  if (face - back >= need) return fr;
  const dx = need - (face - back);
  const mv = p => (p[0] >= face - 1e-6 ? [p[0] + dx, p[1]] : p);
  const an = {};
  for (const k of Object.keys(fr.an)) an[k] = k === 'B' ? fr.an[k] : mv(fr.an[k]);
  return { ...fr, pts: fr.pts.map(mv), an, jamb: need, base: fr.id };
}

/**
 * How much further than usual the leaf stands from the jamb on the side of its hinges, mm: a concealed hinge needs its own gap
 * (`HINGE_MILL[type].clear`), the other sides of the leaf and the doors on other hinges keep the gap of the frame profile.
 * @param {object} c the configuration of the door (e.cfg)
 * @param {number[][]} frPts the frame section [s, depth], s from the edge of the opening
 * @param {number} Lx the usual edge of the leaf (s)
 * @returns {number}
 */
export function hingeClear(c, frPts, Lx) {
  const HM = c && c.hinges && HINGE_MILL[c.hinges.type];
  if (!HM || !HM.clear || c.mode === 'entry') return 0;
  return Math.max(0, HM.clear - (Lx - jambFace(frPts, Lx)));
}
/** The face of the jamb (s) that the edge `x` of a leaf looks at: the nearest point of the frame section before it. */
export const jambFace = (frPts, x) => Math.max(...frPts.map(p => p[0]).filter(s => s < x));
