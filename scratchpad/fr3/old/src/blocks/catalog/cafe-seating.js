/**
 * blocks/catalog/cafe-seating
 *
 * Recipes of the café seating: chairs, bar stools, armchairs, poufs, sofas and banquettes. A recipe is a record {id, name,
 * sub, w, d, h, seat, mat, ifc, tags, build(mb)}: the size is the nominal bounding box of the built mesh, seat — the height
 * of the seat surface (the mesh tagged «Сиденье» ends exactly there), build draws the item with the helpers of cafe-parts.js.
 * The front of an item looks to −y, the back to +y. Nothing here is stored: the meshes are built on first use (cafe-lib.js).
 */
import {
  CF,
  cfCurve,
  cfDisc,
  cfFil,
  cfLathe,
  cfLeg,
  cfLoft,
  cfRing,
  cfRod,
  cfSheet,
  cfSlab,
  cfSpline,
  cfTube
} from './cafe-parts.js';

/** Bentwood («венский») chair: round cane seat, splayed turned legs, one bent loop of the rear legs and the back. */
function cfChairVienna(mb) {
  const W = CF.dark;
  mb.tag('Сиденье');
  cfDisc(mb, 0, 0, 430, 450, 200, CF.cane, 0, 5);
  mb.tag('Обод и царга');
  cfRing(mb, 0, 0, 424, 204, 12, W);
  for (const s of [-1, 1])
    cfTube(
      mb,
      [
        [s * 158, -168, 300],
        [s * 166, 192, 300]
      ],
      8,
      W,
      { bend: 0 }
    );
  mb.tag('Ножки и спинка');
  for (const s of [-1, 1]) cfRod(mb, [s * 150, -150, 430], [s * 172, -212, 0], 17, 12, W);
  const half = [
    [-185, 225, 0],
    [-160, 170, 430],
    [-150, 150, 600],
    [-138, 142, 780],
    [-106, 136, 850],
    [-56, 131, 880],
    [0, 129, 887]
  ];
  const left = cfSpline(half, 7);
  const right = left
    .slice(0, -1)
    .reverse()
    .map(p => [-p[0], p[1], p[2]]);
  cfTube(mb, [...left, ...right], 13, W, { bend: 0, seg: 14 });
  cfCurve(mb, t => [128 * Math.cos(t * 2 * Math.PI), 146, 690 + 88 * Math.sin(t * 2 * Math.PI)], 36, 8, W);
}

/** Chair with a back of horizontal slats: oak frame with tapered square legs, the rear legs lean back. */
function cfChairSlat(mb) {
  mb.tag('Ножки');
  for (const s of [-1, 1]) {
    cfLeg(mb, s * 185, -190, 0, 430, 36, 36, 30, 30, CF.oak, { r: 5 });
    cfLeg(mb, s * 185, 185, 0, 850, 36, 34, 28, 26, CF.oak, { r: 5, dy: 36 });
  }
  mb.tag('Царги');
  mb.rbox(-170, -200, 360, 170, -178, 420, 4, CF.oak);
  mb.rbox(-170, 175, 360, 170, 197, 420, 4, CF.oak);
  for (const s of [-1, 1]) mb.rbox(s * 185 - 11, -180, 360, s * 185 + 11, 180, 420, 4, CF.oak);
  mb.tag('Сиденье');
  cfSlab(mb, -205, -212, 205, 205, cfFil(430, 450, 0, 5), CF.beech, { cr: 24 });
  mb.tag('Перекладины спинки');
  for (const z of [560, 640, 720]) {
    const dy = (36 * z) / 850;
    cfLeg(mb, 0, 185 + dy, z, z + 56, 344, 14, 344, 14, CF.beech, { dy: 2, r: 4 });
  }
}

/** Stackable metal chair: bent tubular frame, a pressed seat and a curved back panel. */
function cfChairMetal(mb) {
  const M = CF.graphite;
  mb.tag('Каркас');
  for (const s of [-1, 1]) {
    cfTube(
      mb,
      [
        [s * 192, -205, 0],
        [s * 180, -175, 430]
      ],
      11,
      M
    );
    cfTube(
      mb,
      [
        [s * 192, 215, 0],
        [s * 178, 180, 430],
        [s * 172, 172, 600],
        [s * 168, 172, 820]
      ],
      11,
      M,
      { bend: 90 }
    );
    cfTube(
      mb,
      [
        [s * 187, -190, 330],
        [s * 185, 195, 330]
      ],
      8,
      M
    );
  }
  cfTube(
    mb,
    [
      [-186, -190, 330],
      [186, -190, 330]
    ],
    8,
    M
  );
  mb.tag('Сиденье');
  cfSlab(mb, -200, -205, 200, 195, cfFil(432, 450, 0, 6), CF.sage, { cr: 36 });
  mb.tag('Спинка');
  cfSheet(
    mb,
    (u, v) => [-176 + 352 * u, 172 + 16 * (1 - Math.pow(2 * u - 1, 2)) + 4 * v, 580 + 230 * v],
    14,
    6,
    7,
    CF.sage,
    { flip: true }
  );
}

/** Moulded shell chair on four splayed wooden legs: the seat and the back are one curved plastic sheet. */
function cfChairShell(mb) {
  const prof = [
    [-225, 440],
    [-160, 434],
    [-40, 428],
    [80, 430],
    [170, 462],
    [225, 580],
    [245, 700],
    [248, 815]
  ];
  const at = v => {
    const x = v * (prof.length - 1),
      i = Math.min(prof.length - 2, Math.floor(x)),
      f = x - i;
    const sm = f * f * (3 - 2 * f);
    return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * sm, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * sm];
  };
  mb.tag('Корпус');
  cfSheet(
    mb,
    (u, v) => {
      const [y, z] = at(v);
      const w = 235 - 18 * v;
      const x = (2 * u - 1) * w;
      const bowl = Math.pow(2 * u - 1, 2) * (8 + 26 * v);
      return [x, y, z + bowl];
    },
    16,
    30,
    7,
    CF.white,
    {
      parts: [
        { v1: 0.43, tag: 'Сиденье' },
        { v1: 1, tag: 'Спинка' }
      ]
    }
  );
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 120, sy * 120, 418], [sx * 200, sy * 195, 0], 17, 11, CF.beech);
}

/** Upholstered chair: padded seat, ribbed (channel) back panel and tapered round wooden legs. */
function cfChairUpholstered(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 170, sy * 170, 400], [sx * 190, sy * 190, 0], 22, 13, CF.walnut);
  mb.tag('Царга');
  cfSlab(mb, -215, -215, 215, 215, cfFil(380, 412, 0, 0), CF.walnut, { cr: 40 });
  mb.tag('Сиденье');
  cfSlab(mb, -222, -222, 222, 222, cfFil(412, 450, 8, 22), CF.mustard, { cr: 48 });
  mb.tag('Спинка');
  for (const sx of [-1, 1]) mb.rbox(sx * 150 - 18, 188, 405, sx * 150 + 18, 232, 560, 6, CF.walnut);
  cfSheet(
    mb,
    (u, v) => {
      const x = (2 * u - 1) * 205;
      return [x, 226 - 20 * Math.pow(2 * u - 1, 2) + 30 * v, 470 + 380 * v];
    },
    36,
    10,
    52,
    CF.mustard,
    { flip: true, off: (u, v) => 5 * Math.pow(Math.sin(u * Math.PI * 7), 2) * Math.min(1, v * 6, (1 - v) * 6) }
  );
}

/** Chair with armrests: oak frame, upholstered seat and back, flat armrests on tall front posts. */
function cfChairArms(mb) {
  mb.tag('Каркас');
  for (const s of [-1, 1]) {
    cfLeg(mb, s * 245, -215, 0, 640, 40, 40, 32, 32, CF.oak, { r: 6 });
    cfLeg(mb, s * 245, 215, 0, 830, 40, 38, 30, 28, CF.oak, { r: 6, dy: 40 });
    mb.rbox(s * 245 - 18, -235, 628, s * 245 + 18, 240, 656, 9, CF.oak);
  }
  mb.rbox(-230, -215, 340, 230, -195, 410, 4, CF.oak);
  mb.rbox(-230, 195, 340, 230, 215, 410, 4, CF.oak);
  mb.tag('Сиденье');
  cfSlab(mb, -228, -225, 228, 218, cfFil(405, 450, 6, 18), CF.terra, { cr: 34 });
  mb.tag('Спинка');
  cfLoft(
    mb,
    [
      { z: 480, x0: -215, y0: 200, x1: 215, y1: 238, r: 20 },
      { z: 820, x0: -205, y0: 238, x1: 205, y1: 276, r: 32 }
    ],
    CF.terra
  );
}

/** Semi-armchair («полукресло»): a padded seat and a back that wraps round into the arms, on a tubular frame. */
function cfChairSemi(mb) {
  mb.tag('Каркас');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 175, sy * 175, 420], [sx * 205, sy * 205, 0], 14, 10, CF.black);
  cfRing(mb, 0, 0, 330, 262, 8, CF.black);
  mb.tag('Сиденье');
  cfSlab(mb, -235, -235, 235, 235, cfFil(405, 450, 6, 22), CF.teal, { cr: 80 });
  mb.tag('Спинка и подлокотники');
  cfSheet(
    mb,
    (u, v) => {
      const a = (-125 + 250 * u) * (Math.PI / 180);
      const top = 640 + 180 * Math.pow(Math.cos(a / 2), 2);
      return [260 * Math.sin(a), 255 * Math.cos(a), 450 + v * (top - 450)];
    },
    30,
    8,
    44,
    CF.teal,
    { flip: true }
  );
}

/** Folding bistro chair: crossed metal legs, a slatted wooden seat and a three-slat back. */
function cfChairBistro(mb) {
  const M = CF.green;
  mb.tag('Каркас');
  for (const s of [-1, 1]) {
    cfTube(
      mb,
      [
        [s * 200, -215, 0],
        [s * 200, 165, 440],
        [s * 200, 205, 820]
      ],
      10,
      M,
      { bend: 150 }
    );
    cfTube(
      mb,
      [
        [s * 200, 225, 0],
        [s * 200, -190, 440]
      ],
      10,
      M
    );
    mb.cyl(s * 200 - s * 14, 0, 244, 252, 6, CF.steel, 10);
  }
  mb.tag('Сиденье');
  for (let i = 0; i < 6; i++) {
    const y = -215 + i * 62;
    mb.rbox(-212, y, 436, 212, y + 54, 450, 4, CF.beech);
  }
  mb.tag('Спинка');
  for (const z of [620, 700, 780]) cfLeg(mb, 0, 190 + (z - 440) * 0.1, z, z + 56, 392, 12, 392, 12, CF.beech, { r: 3 });
}

/** Wicker outdoor chair: rattan tubes, a round woven seat and an oval woven back (the weave is a coarse ribbed surface). */
function cfChairWicker(mb) {
  const R = CF.rattan;
  mb.tag('Каркас');
  for (const sx of [-1, 1]) {
    cfTube(
      mb,
      [
        [sx * 205, -220, 0],
        [sx * 190, -170, 440]
      ],
      12,
      R
    );
    cfTube(
      mb,
      [
        [sx * 215, 230, 0],
        [sx * 195, 190, 440],
        [sx * 190, 175, 620]
      ],
      12,
      R,
      { bend: 90 }
    );
  }
  cfRing(mb, 0, 0, 430, 215, 11, R);
  cfRing(mb, 0, 0, 280, 262, 9, R);
  mb.tag('Сиденье');
  const top = [];
  for (let r = 205; r >= 0; r -= 7) top.push([r, 447 + 2.5 * Math.cos((r * Math.PI) / 7)]);
  cfLathe(mb, [[0, 432], [205, 432], ...top], CF.cane, { seg: 40 });
  mb.tag('Спинка');
  cfCurve(mb, t => [195 * Math.cos(t * 2 * Math.PI), 185, 720 + 120 * Math.sin(t * 2 * Math.PI)], 40, 11, R);
  const back = [
    [0, -10],
    [188, -10]
  ];
  for (let r = 188; r >= 0; r -= 7) back.push([r, 10 + 2.5 * Math.cos((r * Math.PI) / 7)]);
  cfLathe(mb, back, CF.cane, { seg: 40, xf: p => [p[0], 185 + p[2], 720 + p[1] * 0.62] });
}

/** Bar stool 750 with a round wooden seat on four splayed legs joined by a ring footrest. */
function cfStoolRound(mb) {
  mb.tag('Сиденье');
  cfDisc(mb, 0, 0, 730, 750, 175, CF.oak, 0, 6);
  mb.tag('Ножки');
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    cfRod(mb, [140 * Math.cos(a), 140 * Math.sin(a), 730], [180 * Math.cos(a), 180 * Math.sin(a), 0], 14, 10, CF.black);
  }
  mb.tag('Подножка');
  cfRing(mb, 0, 0, 280, 161, 9, CF.black);
}

/** Bar stool 750 with a back: padded seat, tubular frame with a footrest and a curved padded back. */
function cfStoolBack(mb) {
  mb.tag('Каркас');
  for (const sx of [-1, 1]) {
    cfTube(
      mb,
      [
        [sx * 190, -190, 0],
        [sx * 172, -172, 730]
      ],
      11,
      CF.black
    );
    cfTube(
      mb,
      [
        [sx * 190, 205, 0],
        [sx * 172, 180, 730],
        [sx * 168, 178, 1060]
      ],
      11,
      CF.black,
      { bend: 90 }
    );
    cfTube(
      mb,
      [
        [sx * 181, -181, 270],
        [sx * 181, 192, 270]
      ],
      8,
      CF.brass
    );
  }
  cfTube(
    mb,
    [
      [-181, -181, 270],
      [181, -181, 270]
    ],
    8,
    CF.brass
  );
  mb.tag('Сиденье');
  cfSlab(mb, -205, -205, 205, 195, cfFil(715, 750, 6, 16), CF.navy, { cr: 60 });
  mb.tag('Спинка');
  cfSheet(
    mb,
    (u, v) => [-175 + 350 * u, 182 + 20 * (1 - Math.pow(2 * u - 1, 2)) + 6 * v, 790 + 260 * v],
    14,
    6,
    38,
    CF.navy,
    { flip: true }
  );
}

/** Bar stool 750 on one leg: gas-lift column on a round base, a padded seat, a ring footrest on struts. */
function cfStoolPedestal(mb) {
  mb.tag('Основание');
  cfLathe(
    mb,
    [
      [0, 0],
      [196, 0],
      [200, 6],
      [200, 14],
      [170, 26],
      [60, 38],
      [32, 50],
      [0, 50]
    ],
    CF.chrome,
    { seg: 40 }
  );
  mb.tag('Стойка');
  cfLathe(
    mb,
    [
      [0, 50],
      [28, 50],
      [28, 520],
      [34, 530],
      [34, 640],
      [24, 650],
      [24, 700],
      [0, 700]
    ],
    CF.chrome,
    { seg: 24 }
  );
  mb.tag('Подножка');
  cfRing(mb, 0, 0, 290, 180, 9, CF.chrome);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    cfTube(
      mb,
      [
        [0, 0, 290],
        [180 * Math.cos(a), 180 * Math.sin(a), 290]
      ],
      7,
      CF.chrome
    );
  }
  mb.tag('Сиденье');
  cfLathe(
    mb,
    [
      [0, 690],
      [170, 690],
      [185, 700],
      [190, 730],
      [180, 744],
      [150, 750],
      [0, 750]
    ],
    CF.rust || CF.terra,
    { seg: 40 }
  );
}

/** Semi-bar stool 650: wooden frame with a footrest, a padded seat and a low curved wooden back. */
function cfStoolSemi(mb) {
  mb.tag('Каркас');
  for (const sx of [-1, 1]) {
    cfRod(mb, [sx * 170, -170, 635], [sx * 188, -192, 0], 19, 13, CF.walnut);
    cfRod(mb, [sx * 170, 170, 635], [sx * 188, 192, 0], 19, 13, CF.walnut);
    cfTube(
      mb,
      [
        [sx * 181, -181, 230],
        [sx * 181, 181, 230]
      ],
      9,
      CF.walnut
    );
    cfTube(
      mb,
      [
        [sx * 168, 172, 620],
        [sx * 168, 190, 930]
      ],
      12,
      CF.walnut
    );
  }
  cfTube(
    mb,
    [
      [-181, -181, 230],
      [181, -181, 230]
    ],
    9,
    CF.walnut
  );
  mb.tag('Сиденье');
  cfSlab(mb, -205, -205, 205, 205, cfFil(615, 650, 6, 16), CF.mustard, { cr: 70 });
  mb.tag('Спинка');
  cfSheet(
    mb,
    (u, v) => [-175 + 350 * u, 190 + 18 * (1 - Math.pow(2 * u - 1, 2)) + 4 * v, 780 + 150 * v],
    14,
    5,
    18,
    CF.walnut,
    { flip: true }
  );
}

/** Low lounge armchair (seat 380): oak sled legs, a wide cushion, a leaning back and thick arms. */
function cfArmLounge(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      cfLeg(mb, sx * 320, sy * 300, 0, 200, 40, 40, 34, 34, CF.oak, { r: 8, dx: sx * 12, dy: sy * 12 });
  mb.tag('Основание');
  cfSlab(mb, -370, -370, 370, 370, cfFil(180, 280, 0, 12), CF.terra, { cr: 60 });
  mb.tag('Сиденье');
  cfSlab(mb, -250, -330, 250, 280, cfFil(280, 380, 10, 40), CF.terra, { cr: 70 });
  mb.tag('Спинка');
  cfLoft(
    mb,
    [
      { z: 300, x0: -300, y0: 230, x1: 300, y1: 380, r: 40 },
      { z: 720, x0: -300, y0: 320, x1: 300, y1: 440, r: 56 }
    ],
    CF.terra
  );
  mb.tag('Подлокотники');
  for (const s of [-1, 1]) mb.rbox(s * 310 - 70, -370, 280, s * 310 + 70, 370, 520, 60, CF.terra);
}

/** Tub («бочка») armchair: a wrap-round channelled shell on a low base, a round seat cushion. */
function cfArmBarrel(mb) {
  mb.tag('Основание');
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    cfRod(mb, [150 * Math.cos(a), 150 * Math.sin(a), 200], [250 * Math.cos(a), 250 * Math.sin(a), 0], 24, 14, CF.black);
  }
  mb.tag('Корпус');
  cfSheet(
    mb,
    (u, v) => {
      const a = (-135 + 270 * u) * (Math.PI / 180);
      const top = 520 + 270 * Math.pow(Math.cos(a / 2), 3);
      return [330 * Math.sin(a), 330 * Math.cos(a), 200 + v * (top - 200)];
    },
    48,
    10,
    70,
    CF.green,
    { flip: true, off: (u, v) => 6 * Math.pow(Math.sin(u * Math.PI * 16), 2) * Math.min(1, v * 8, (1 - v) * 8) }
  );
  cfDisc(mb, 0, 0, 200, 290, 300, CF.green, 0, 0);
  mb.tag('Сиденье');
  cfDisc(mb, 0, 20, 290, 400, 290, CF.green, 8, 30);
}

/** Armchair with tall rolled arms (arm tops at 650): a deep seat, a high back, short turned legs. */
function cfArmHighArms(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 330, sy * 320, 90], [sx * 335, sy * 325, 0], 28, 20, CF.walnut);
  mb.tag('Корпус');
  mb.rbox(-410, -400, 70, 410, 400, 330, 40, CF.navy);
  mb.tag('Подлокотники');
  for (const s of [-1, 1]) mb.rbox(s * 330 - 80, -400, 200, s * 330 + 80, 400, 650, 70, CF.navy);
  mb.tag('Спинка');
  mb.rbox(-330, 190, 250, 330, 400, 800, 70, CF.navy);
  mb.tag('Сиденье');
  cfSlab(mb, -240, -380, 240, 250, cfFil(330, 420, 12, 40), CF.navy, { cr: 60 });
}

/** Round pouf (seat 450): a padded drum with a rounded shoulder, a piping ring and a wooden plinth. */
function cfPoufRound(mb) {
  mb.tag('Цоколь');
  cfLathe(
    mb,
    [
      [0, 0],
      [160, 0],
      [160, 50],
      [0, 50]
    ],
    CF.walnut,
    { seg: 32 }
  );
  mb.tag('Сиденье');
  cfLathe(
    mb,
    [
      [0, 50],
      [196, 50],
      [210, 66],
      [214, 120],
      [214, 380],
      [208, 418],
      [190, 440],
      [160, 450],
      [0, 450]
    ],
    CF.rose,
    { seg: 40 }
  );
  mb.tag('Кант');
  cfRing(mb, 0, 0, 436, 192, 5, CF.cream, { n: 48 });
}

/** Square pouf (seat 450): a padded block with a rounded top, 3×3 buttons and four short legs. */
function cfPoufSquare(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 170, sy * 170, 70], [sx * 175, sy * 175, 0], 16, 12, CF.black);
  mb.tag('Сиденье');
  cfSlab(mb, -225, -225, 225, 225, cfFil(60, 450, 14, 40), CF.sage, { cr: 46 });
  mb.tag('Пуговицы');
  for (const x of [-100, 0, 100])
    for (const y of [-100, 0, 100]) cfDisc(mb, x, y, 446, 452 - 2, 13, CF.graphite, 0, 3, { k: 4 });
}

/** Cylinder pouf (seat 450): a ribbed drum (vertical channels), a domed top with a button. */
function cfPoufCyl(mb) {
  mb.tag('Сиденье');
  cfLathe(
    mb,
    [
      [0, 20],
      [168, 20],
      [178, 60],
      [182, 260],
      [176, 410],
      [150, 440],
      [100, 450],
      [0, 450]
    ],
    CF.mustard,
    {
      seg: 64,
      xf: (p, a, r, z) => {
        const k = 1 + 0.035 * Math.sin(a * 16) * Math.min(1, Math.max(0, (z - 40) / 40), Math.max(0, (425 - z) / 40));
        return [p[0] * k, p[1] * k, p[2]];
      }
    }
  );
  mb.tag('Основание');
  cfLathe(
    mb,
    [
      [0, 0],
      [150, 0],
      [150, 20],
      [0, 20]
    ],
    CF.black,
    { seg: 32 }
  );
  cfDisc(mb, 0, 0, 447, 456 - 4, 14, CF.coffee, 0, 3, { k: 4 });
}

/** Long pouf-bench 1200×400 (seat 450): a padded top with a seam, on four wooden legs. */
function cfPoufBench(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfLeg(mb, sx * 520, sy * 140, 0, 110, 36, 36, 30, 30, CF.oak, { r: 6 });
  mb.tag('Сиденье');
  cfSlab(mb, -600, -200, 600, 200, cfFil(100, 450, 14, 36), CF.teal, { cr: 70 });
  mb.tag('Кант');
  mb.rbox(-560, -6, 440, 560, 6, 453, 4, CF.cream);
}

/** Bean bag («мешок»): a soft blob leaning to one side with a dent in the top. */
function cfBeanBag(mb) {
  mb.tag('Мешок');
  const prof = [
    [0, 0],
    [260, 3],
    [370, 30],
    [430, 110],
    [440, 200],
    [415, 320],
    [350, 430],
    [260, 520],
    [160, 590],
    [70, 630],
    [0, 640]
  ];
  cfLathe(mb, prof, CF.coffee, {
    seg: 44,
    xf: (p, a, r, z) => {
      const t = z / 640;
      const cx = 110 * t * t;
      const dent = 60 * Math.max(0, 1 - Math.hypot(p[0] - cx - 20, p[1]) / 200) * t * t;
      return [p[0] + cx, p[1] * (1 - 0.08 * t), p[2] - dent];
    }
  });
}

/** Two-seat sofa (seat 450): upholstered body with rolled arms, two seat and two back cushions, tapered wooden legs. */
function cfSofa2(mb) {
  mb.tag('Ножки');
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) cfRod(mb, [sx * 650, sy * 300, 150], [sx * 665, sy * 315, 0], 28, 20, CF.walnut);
  mb.tag('Корпус');
  mb.rbox(-740, -380, 130, 740, 400, 340, 36, CF.sage);
  mb.tag('Подлокотники');
  for (const s of [-1, 1]) mb.rbox(s * 665 - 75, -400, 130, s * 665 + 75, 410, 620, 55, CF.sage);
  mb.tag('Сиденье');
  for (const s of [-1, 1])
    cfSlab(mb, s * 295 - 285, -385, s * 295 + 285, 250, cfFil(300, 450, 10, 36), CF.sage, { cr: 50 });
  mb.tag('Подушки спинки');
  for (const s of [-1, 1])
    cfLoft(
      mb,
      [
        { z: 420, x0: s * 295 - 285, y0: 210, x1: s * 295 + 285, y1: 330, r: 40 },
        { z: 800, x0: s * 295 - 285, y0: 290, x1: s * 295 + 285, y1: 400, r: 56 }
      ],
      CF.sage
    );
}

/** Straight wall banquette module (seat 450): a wooden plinth, a padded seat and a back in four stacked bolsters. */
function cfBanquette(mb) {
  mb.tag('Основание');
  mb.rbox(-600, -250, 0, 600, 280, 300, 6, CF.walnut);
  mb.tag('Сиденье');
  cfSlab(mb, -600, -275, 600, 250, cfFil(300, 450, 0, 40), CF.leather, { cr: 30 });
  mb.tag('Спинка');
  for (let i = 0; i < 4; i++) {
    const z = 450 + i * 130;
    cfLoft(
      mb,
      [
        { z, x0: -600, y0: 250 + i * 6, x1: 600, y1: 330 + i * 6, r: 30 },
        { z: z + 124, x0: -600, y0: 250 + i * 6 + 8, x1: 600, y1: 330 + i * 6 + 8, r: 30 }
      ],
      CF.leather
    );
  }
}

/** Corner wall banquette module (seat 450): a run along the back wall and a leg along the left wall, seats and bolster backs. */
function cfBanquetteCorner(mb) {
  mb.tag('Основание');
  mb.rbox(-545, -275, 0, 625, 270, 300, 6, CF.walnut);
  mb.rbox(-545, -920, 0, -15, 270, 300, 6, CF.walnut);
  mb.tag('Сиденье');
  cfSlab(mb, -545, -300, 625, 250, cfFil(300, 450, 0, 40), CF.leather, { cr: 30 });
  cfSlab(mb, -545, -920, -15, 250, cfFil(300, 450, 0, 40), CF.leather, { cr: 30 });
  mb.tag('Спинка');
  for (let i = 0; i < 4; i++) {
    const z = 450 + i * 130,
      d = i * 6;
    cfLoft(
      mb,
      [
        { z, x0: -625, y0: 250 + d, x1: 625, y1: 330 + d, r: 30 },
        { z: z + 124, x0: -625, y0: 258 + d, x1: 625, y1: 338 + d, r: 30 }
      ],
      CF.leather
    );
    cfLoft(
      mb,
      [
        { z, x0: -625 - d, y0: -920, x1: -545 - d, y1: 250, r: 30 },
        { z: z + 124, x0: -633 - d, y0: -920, x1: -553 - d, y1: 250, r: 30 }
      ],
      CF.leather
    );
  }
}

/** Booth sofa with a tall back (seat 450, back 1400): wooden end panels, channel-quilted back and a padded seat. */
function cfBooth(mb) {
  mb.tag('Основание');
  mb.rbox(-700, -280, 0, 700, 300, 280, 6, CF.walnut);
  mb.tag('Сиденье');
  cfSlab(mb, -700, -300, 700, 270, cfFil(280, 450, 0, 40), CF.green, { cr: 30 });
  mb.tag('Спинка');
  for (let i = 0; i < 7; i++) {
    const z = 450 + i * 136;
    cfLoft(
      mb,
      [
        { z, x0: -690, y0: 270 + i * 4, x1: 690, y1: 340 + i * 4, r: 28 },
        { z: z + 130, x0: -690, y0: 272 + i * 4, x1: 690, y1: 342 + i * 4, r: 28 }
      ],
      CF.green
    );
  }
  mb.tag('Боковины');
  for (const s of [-1, 1]) mb.rbox(s * 725 - 25, -330, 0, s * 725 + 25, 370, 1180, 14, CF.oak);
}

/** Recipes of the café seating, in the order of the catalogue. */
export function cafeSeating() {
  const wood = 'Дерево';
  return [
    {
      id: 'chair_vienna',
      name: 'Стул венский гнутый',
      sub: 'Стулья',
      w: 432,
      d: 462,
      h: 900,
      seat: 450,
      mat: 'Бук гнутый, ротанг',
      ifc: 'CHAIR',
      tags: ['стул', 'венский', 'гнутый'],
      build: cfChairVienna
    },
    {
      id: 'chair_slat',
      name: 'Стул с деревянной спинкой-перекладинами',
      sub: 'Стулья',
      w: 410,
      d: 446,
      h: 850,
      seat: 450,
      mat: wood + ' (дуб, бук)',
      ifc: 'CHAIR',
      tags: ['стул', 'перекладины', 'дерево'],
      build: cfChairSlat
    },
    {
      id: 'chair_metal',
      name: 'Стул металлический штабелируемый',
      sub: 'Стулья',
      w: 406,
      d: 442,
      h: 820,
      seat: 450,
      mat: 'Сталь, порошковая окраска',
      ifc: 'CHAIR',
      tags: ['стул', 'металлический', 'штабелируемый'],
      build: cfChairMetal
    },
    {
      id: 'chair_shell',
      name: 'Стул пластиковый «ракушка» на деревянных ножках',
      sub: 'Стулья',
      w: 470,
      d: 480,
      h: 849,
      seat: 450,
      mat: 'Пластик, бук',
      ifc: 'CHAIR',
      tags: ['стул', 'пластиковый', 'ракушка'],
      build: cfChairShell
    },
    {
      id: 'chair_soft',
      name: 'Стул мягкий обитый',
      sub: 'Стулья',
      w: 444,
      d: 504,
      h: 852,
      seat: 450,
      mat: 'Ткань, орех',
      ifc: 'CHAIR',
      tags: ['стул', 'мягкий', 'обитый'],
      build: cfChairUpholstered
    },
    {
      id: 'chair_arms',
      name: 'Стул с подлокотниками',
      sub: 'Стулья',
      w: 530,
      d: 511,
      h: 830,
      seat: 450,
      mat: wood + ' (дуб), ткань',
      ifc: 'CHAIR',
      tags: ['стул', 'подлокотники'],
      build: cfChairArms
    },
    {
      id: 'chair_semi',
      name: 'Полукресло',
      sub: 'Стулья',
      w: 564,
      d: 547,
      h: 820,
      seat: 450,
      mat: 'Ткань, сталь',
      ifc: 'CHAIR',
      tags: ['полукресло', 'стул'],
      build: cfChairSemi
    },
    {
      id: 'chair_bistro',
      name: 'Стул складной бистро',
      sub: 'Стулья',
      w: 424,
      d: 455,
      h: 836,
      seat: 450,
      mat: 'Сталь, бук',
      ifc: 'CHAIR',
      tags: ['стул', 'складной', 'бистро'],
      build: cfChairBistro
    },
    {
      id: 'chair_wicker',
      name: 'Стул плетёный уличный',
      sub: 'Стулья',
      w: 542,
      d: 542,
      h: 851,
      seat: 450,
      mat: 'Ротанг искусственный',
      ifc: 'CHAIR',
      tags: ['стул', 'плетёный', 'уличный', 'терраса'],
      build: cfChairWicker
    },
    {
      id: 'stool_round',
      name: 'Табурет барный высокий круглый',
      sub: 'Барные стулья',
      w: 350,
      d: 350,
      h: 750,
      seat: 750,
      mat: 'Сталь, дуб',
      ifc: 'CHAIR',
      tags: ['табурет', 'барный', 'высокий'],
      build: cfStoolRound
    },
    {
      id: 'stool_back',
      name: 'Барный стул со спинкой',
      sub: 'Барные стулья',
      w: 410,
      d: 432,
      h: 1060,
      seat: 750,
      mat: 'Сталь, ткань',
      ifc: 'CHAIR',
      tags: ['барный', 'стул', 'спинка'],
      build: cfStoolBack
    },
    {
      id: 'stool_pedestal',
      name: 'Барный стул на одной ноге с подножкой',
      sub: 'Барные стулья',
      w: 400,
      d: 400,
      h: 750,
      seat: 750,
      mat: 'Хром, экокожа',
      ifc: 'CHAIR',
      tags: ['барный', 'табурет', 'нога', 'подножка'],
      build: cfStoolPedestal
    },
    {
      id: 'stool_semi',
      name: 'Полубарный стул 650',
      sub: 'Барные стулья',
      w: 410,
      d: 426,
      h: 931,
      seat: 650,
      mat: wood + ' (орех), ткань',
      ifc: 'CHAIR',
      tags: ['полубарный', 'стул', '650'],
      build: cfStoolSemi
    },
    {
      id: 'arm_lounge',
      name: 'Кресло лаунж низкое',
      sub: 'Кресла',
      w: 760,
      d: 810,
      h: 720,
      seat: 380,
      mat: 'Ткань, дуб',
      ifc: 'CHAIR',
      tags: ['кресло', 'лаунж', 'низкое'],
      build: cfArmLounge
    },
    {
      id: 'arm_barrel',
      name: 'Кресло «бочка»',
      sub: 'Кресла',
      w: 739,
      d: 668,
      h: 790,
      seat: 400,
      mat: 'Велюр, сталь',
      ifc: 'CHAIR',
      tags: ['кресло', 'бочка', 'tub'],
      build: cfArmBarrel
    },
    {
      id: 'arm_wings',
      name: 'Кресло с высокими подлокотниками',
      sub: 'Кресла',
      w: 820,
      d: 800,
      h: 800,
      seat: 420,
      mat: 'Ткань, орех',
      ifc: 'CHAIR',
      tags: ['кресло', 'подлокотники', 'мягкое'],
      build: cfArmHighArms
    },
    {
      id: 'pouf_round',
      name: 'Пуф круглый Ø430',
      sub: 'Пуфы',
      w: 428,
      d: 428,
      h: 450,
      seat: 450,
      mat: 'Ткань, орех',
      ifc: 'USERDEFINED',
      tags: ['пуф', 'круглый'],
      build: cfPoufRound
    },
    {
      id: 'pouf_square',
      name: 'Пуф квадратный 450 с пуговицами',
      sub: 'Пуфы',
      w: 450,
      d: 450,
      h: 450,
      seat: 450,
      mat: 'Ткань, сталь',
      ifc: 'USERDEFINED',
      tags: ['пуф', 'квадратный'],
      build: cfPoufSquare
    },
    {
      id: 'pouf_cyl',
      name: 'Пуф-цилиндр ребристый',
      sub: 'Пуфы',
      w: 375,
      d: 375,
      h: 452,
      seat: 450,
      mat: 'Ткань',
      ifc: 'USERDEFINED',
      tags: ['пуф', 'цилиндр', 'ребристый'],
      build: cfPoufCyl
    },
    {
      id: 'pouf_bench',
      name: 'Пуф-банкетка длинная 1200',
      sub: 'Пуфы',
      w: 1200,
      d: 400,
      h: 453,
      seat: 450,
      mat: 'Ткань, дуб',
      ifc: 'USERDEFINED',
      tags: ['пуф', 'банкетка', 'длинная'],
      build: cfPoufBench
    },
    {
      id: 'pouf_bean',
      name: 'Пуф-мешок',
      sub: 'Пуфы',
      w: 880,
      d: 858,
      h: 629,

      mat: 'Ткань, наполнитель',
      ifc: 'USERDEFINED',
      tags: ['пуф', 'мешок', 'бескаркасный'],
      build: cfBeanBag
    },
    {
      id: 'sofa_2',
      name: 'Диван двухместный',
      sub: 'Диваны и банкетки',
      w: 1480,
      d: 810,
      h: 800,
      seat: 450,
      mat: 'Ткань, орех',
      ifc: 'SOFA',
      tags: ['диван', 'двухместный'],
      build: cfSofa2
    },
    {
      id: 'banquette',
      name: 'Банкетка у стены, модуль прямой 1200',
      sub: 'Диваны и банкетки',
      w: 1200,
      d: 631,
      h: 964,
      seat: 450,
      mat: 'Экокожа, дерево',
      ifc: 'SOFA',
      tags: ['банкетка', 'модуль', 'у стены'],
      build: cfBanquette
    },
    {
      id: 'banquette_corner',
      name: 'Банкетка у стены, модуль угловой',
      sub: 'Диваны и банкетки',
      w: 1276,
      d: 1276,
      h: 964,
      seat: 450,
      mat: 'Экокожа, дерево',
      ifc: 'SOFA',
      tags: ['банкетка', 'угловая', 'модуль'],
      build: cfBanquetteCorner
    },
    {
      id: 'booth',
      name: 'Диван-кабинка с высокой спинкой',
      sub: 'Диваны и банкетки',
      w: 1500,
      d: 700,
      h: 1396,
      seat: 450,
      mat: 'Ткань, дуб',
      ifc: 'SOFA',
      tags: ['диван', 'кабинка', 'высокая спинка'],
      build: cfBooth
    }
  ];
}
