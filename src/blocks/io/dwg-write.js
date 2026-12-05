/**
 * io/dwg-write.js
 *
 * DWG writer, AutoCAD 2000 (AC1015) — the oldest version every current CAD opens and saves.
 * The file is laid out the way AutoCAD itself writes it: file header with section locators,
 * an empty preview, header variables, classes, the objects (sorted by handle) and the object map,
 * then the template section. Every table, dictionary and layout AutoCAD expects is present.
 * Texts are stored in code page 1251 (DWGCODEPAGE = ANSI_1251).
 */
import { cadSym, cp1251 } from './cad-doc.js';
import { cadGraph } from './cad-graph.js';
import { BitW, DWG_SENT, dwgCrc, lwIndex } from './dwg-bits.js';
import { DWG_T, hvWrite } from './dwg-read.js';

const DWG_CP1251 = 29;
const CLS_WDFLT = 500,
  CLS_PLACEHOLDER = 501,
  CLS_LAYOUT = 502;

/** One object: data written by `data(w)`, then the handle stream. Returns the framed bytes (MS size … CRC). */
function dwgObj(o) {
  const w = new BitW(256);
  w.BS(o.type);
  const bsPos = w.p;
  w.RL(0);
  w.H(0, o.h);
  w.BS(0); // no extended data
  if (o.ent) {
    w.B(0); // no preview
    w.BB(o.entmode);
    w.BL(0); // reactors
    w.B(0); // explicit prev/next links
    w.CMC(o.color ?? 256);
    w.BD(o.lts ?? 1);
    w.BB(o.lth ? 3 : 0);
    w.BB(0);
    w.BS(0);
    w.RC(lwIndex(o.lw ?? -1));
  } else w.BL((o.reactors || []).length);
  o.data(w);
  w.patchRLbits(bsPos, w.p);
  if (o.ent) {
    if (o.entmode === 0) w.H(4, o.owner);
    w.H(3, 0);
    w.H(4, o.prev || 0);
    w.H(4, o.next || 0);
    w.H(5, o.layer);
    if (o.lth) w.H(5, o.lth);
  } else {
    w.H(4, o.owner || 0);
    for (const r of o.reactors || []) w.H(4, r);
    w.H(3, 0);
  }
  for (const [c, v] of o.refs || []) w.H(c, v);
  w.align();
  const body = w.out();
  const f = new BitW(body.length + 8);
  f.MS(body.length);
  f.bytes(body);
  const crc = dwgCrc(0xc0c1, f.b, 0, f.byte);
  f.RS(crc);
  return f.out();
}
const dS = s => cp1251(s);
/** Common fields of a table record (name, flags) — its xref handle is the first reference. */
const tblHead = (w, name) => {
  w.TV(dS(name));
  w.B(0);
  w.BS(0);
  w.B(0);
};

/** Neutral CAD document → DWG bytes (Uint8Array). */
export function writeDWG(cad) {
  const G = cadGraph(cad);
  const { H } = G;
  let next = G.seed;
  const nh = () => next++;
  const vxCtl = H.vxCtl;
  const objs = [];
  const add = o => objs.push(o);
  const D2R = Math.PI / 180;
  /* ---- control objects ---- */
  const ctl = (h, type, entries, extra = [], bs = false, more) =>
    add({
      h,
      type,
      owner: 0,
      data: w => {
        if (bs) w.BS(entries.length);
        else w.BL(entries.length);
        if (more != null) w.RC(more);
      },
      refs: entries.map(e => [2, e]).concat(extra)
    });
  ctl(
    H.blockCtl,
    DWG_T.BLOCK_CONTROL,
    G.blocks.map(b => b.br),
    [
      [3, H.brModel],
      [3, H.brPaper]
    ]
  );
  ctl(
    H.layerCtl,
    DWG_T.LAYER_CONTROL,
    G.layers.map(L => L.h)
  );
  ctl(
    H.styleCtl,
    DWG_T.STYLE_CONTROL,
    G.styles.map(s => s.h)
  );
  ctl(
    H.ltypeCtl,
    DWG_T.LTYPE_CONTROL,
    G.ltypes.filter(t => t.h !== H.ltByBlock && t.h !== H.ltByLayer).map(t => t.h),
    [
      [3, H.ltByBlock],
      [3, H.ltByLayer]
    ],
    true
  );
  ctl(H.viewCtl, DWG_T.VIEW_CONTROL, [], [], true);
  ctl(H.ucsCtl, DWG_T.UCS_CONTROL, [], [], true);
  ctl(H.vportCtl, DWG_T.VPORT_CONTROL, [H.vpActive], [], true);
  ctl(H.appidCtl, DWG_T.APPID_CONTROL, [H.appAcad], [], true);
  ctl(H.dimCtl, DWG_T.DIMSTYLE_CONTROL, [H.dimStd], [], true, 0);
  ctl(vxCtl, DWG_T.VX_CONTROL, [], [], true);

  /* ---- table records ---- */
  for (const L of G.layers)
    add({
      h: L.h,
      type: DWG_T.LAYER,
      owner: H.layerCtl,
      data: w => {
        tblHead(w, L.name);
        w.BS((L.off ? 2 : 0) | 16 | (lwIndex(L.lw ?? -3) << 5));
        w.CMC(L.color || 7);
      },
      refs: [
        [5, 0],
        [5, H.phNormal],
        [5, L.lth]
      ]
    });
  for (const s of G.styles)
    add({
      h: s.h,
      type: DWG_T.STYLE,
      owner: H.styleCtl,
      data: w => {
        tblHead(w, s.name);
        w.B(0);
        w.B(0);
        w.BD(0);
        w.BD(s.wf || 1);
        w.BD(0);
        w.RC(0);
        w.BD(2.5);
        w.TV(dS(s.font));
        w.TV([]);
      },
      refs: [[5, 0]]
    });
  for (const t of G.ltypes)
    add({
      h: t.h,
      type: DWG_T.LTYPE,
      owner: H.ltypeCtl,
      data: w => {
        tblHead(w, t.name);
        w.TV(dS(t.desc || ''));
        w.BD(t.pat.reduce((a, v) => a + Math.abs(v), 0));
        w.RC(65);
        w.RC(t.pat.length);
        for (const d of t.pat) {
          w.BD(d);
          w.BS(0);
          w.RD(0);
          w.RD(0);
          w.BD(1);
          w.BD(0);
          w.BS(0);
        }
        for (let i = 0; i < 256; i++) w.RC(0);
      },
      refs: [[5, 0]].concat(t.pat.map(() => [5, 0]))
    });
  const E = G.ext;
  const cx = (E.x0 + E.x1) / 2,
    cy = (E.y0 + E.y1) / 2;
  const vh = Math.max(1, (E.y1 - E.y0) * 1.1, ((E.x1 - E.x0) * 1.1) / 1.6);
  add({
    h: H.vpActive,
    type: DWG_T.VPORT,
    owner: H.vportCtl,
    data: w => {
      tblHead(w, '*Active');
      w.BD(vh);
      w.BD(vh * 1.6);
      w.RD2([cx, cy]);
      w.BD3([0, 0, 0]);
      w.BD3([0, 0, 1]);
      w.BD(0);
      w.BD(50);
      w.BD(0);
      w.BD(0);
      w.bits(0, 4);
      w.RC(0);
      w.RD2([0, 0]);
      w.RD2([1, 1]);
      w.B(0);
      w.BS(1000);
      w.B(1);
      w.BB(3);
      w.B(0);
      w.RD2([10, 10]);
      w.B(0);
      w.B(0);
      w.BS(0);
      w.BD(0);
      w.RD2([0, 0]);
      w.RD2([10, 10]);
      w.B(1);
      w.B(1);
      w.BD3([0, 0, 0]);
      w.BD3([1, 0, 0]);
      w.BD3([0, 1, 0]);
      w.BD(0);
      w.BS(0);
    },
    refs: [
      [5, 0],
      [5, 0],
      [5, 0]
    ]
  });
  add({
    h: H.appAcad,
    type: DWG_T.APPID,
    owner: H.appidCtl,
    data: w => {
      tblHead(w, 'ACAD');
      w.RC(0);
    },
    refs: [[5, 0]]
  });
  add({
    h: H.dimStd,
    type: DWG_T.DIMSTYLE,
    owner: H.dimCtl,
    data: w => {
      tblHead(w, 'Standard');
      w.TV([]);
      w.TV([]);
      for (const v of [1, 2.5, 0.625, 3.75, 1.25, 0, 0, 0, 0]) w.BD(v);
      for (let i = 0; i < 6; i++) w.B(0);
      w.BS(1); // DIMTAD
      w.BS(8); // DIMZIN
      w.BS(0);
      for (const v of [2.5, 2.5, 0, 0.0393700787, 1, 0, 1, 0.625, 0]) w.BD(v);
      w.B(0); // DIMALT
      w.BS(3);
      w.B(1); // DIMTOFL
      w.B(0);
      w.B(0);
      w.B(0);
      w.CMC(0);
      w.CMC(0);
      w.CMC(0);
      for (const v of [0, 2, 2, 2, 3, 0, 0, 2, 44, 0, 0]) w.BS(v);
      w.B(0);
      w.B(0);
      for (const v of [0, 8, 0, 0]) w.BS(v);
      w.B(0);
      w.BS(3);
      w.BS(0xfffe); // DIMLWD ByBlock
      w.BS(0xfffe);
      w.B(0);
    },
    refs: [
      [5, 0],
      [5, H.styleStd],
      [5, 0],
      [5, 0],
      [5, 0],
      [5, 0]
    ]
  });

  /* ---- blocks: records, BLOCK/ENDBLK entities and their contents ---- */
  const entObjs = []; // [blockRecordHandle, list of entity objects]
  const blockRec = (br, name, hb, he, layout, ents, base, mode) => {
    const first = ents.length ? ents[0].h : 0,
      last = ents.length ? ents[ents.length - 1].h : 0;
    add({
      h: br,
      type: DWG_T.BLOCK_HEADER,
      owner: H.blockCtl,
      data: w => {
        tblHead(w, name);
        w.B(0);
        w.B(0);
        w.B(0);
        w.B(0);
        w.B(0);
        w.BD3([base[0] || 0, base[1] || 0, 0]);
        w.TV([]);
        w.RC(0); // no inserts listed
        w.TV([]);
        w.BL(0);
      },
      refs: [
        [5, 0],
        [3, hb],
        [4, first],
        [4, last],
        [3, he],
        [5, layout]
      ]
    });
    const be = { ent: true, entmode: mode, owner: br, layer: G.layers[0].h };
    add({ ...be, h: hb, type: DWG_T.BLOCK, data: w => w.TV(dS(name)) });
    add({ ...be, h: he, type: DWG_T.ENDBLK, data: () => {} });
    ents.forEach((e, i) => {
      e.prev = i ? ents[i - 1].h : 0;
      e.next = i < ents.length - 1 ? ents[i + 1].h : 0;
      add(e);
    });
  };
  const entOf = (e, mode, owner) => {
    const o = {
      h: e.hd,
      ent: true,
      entmode: mode,
      owner,
      layer: e.lay,
      color: e.color != null && e.color !== 256 ? e.color : 256,
      lw: e.lw != null && e.lw >= -3 ? e.lw : -1,
      lth: e.lth || 0,
      lts: e.lts || 1
    };
    switch (e.t) {
      case 'line': {
        const a = e.a,
          b = e.b;
        o.type = DWG_T.LINE;
        o.data = w => {
          const zz = !(a[2] || b[2]);
          w.B(zz);
          w.RD(a[0]);
          w.DD(b[0], a[0]);
          w.RD(a[1]);
          w.DD(b[1], a[1]);
          if (!zz) {
            w.RD(a[2] || 0);
            w.DD(b[2] || 0, a[2] || 0);
          }
          w.BT(0);
          w.BE();
        };
        break;
      }
      case 'pline': {
        const n = e.pts.length,
          bul = e.bul && e.bul.some(Boolean) ? e.pts.map((_, i) => e.bul[i] || 0) : null;
        o.type = DWG_T.LWPOLYLINE;
        o.data = w => {
          w.BS((e.closed ? 512 : 0) | (bul ? 16 : 0));
          w.BL(n);
          if (bul) w.BL(n);
          e.pts.forEach((p, i) => {
            if (!i) w.RD2(p);
            else {
              w.DD(p[0], e.pts[i - 1][0]);
              w.DD(p[1], e.pts[i - 1][1]);
            }
          });
          if (bul) for (const b of bul) w.BD(b);
        };
        break;
      }
      case 'circle':
        o.type = DWG_T.CIRCLE;
        o.data = w => {
          w.BD3([e.c[0], e.c[1], 0]);
          w.BD(e.r);
          w.BT(0);
          w.BE();
        };
        break;
      case 'arc':
        o.type = DWG_T.ARC;
        o.data = w => {
          w.BD3([e.c[0], e.c[1], 0]);
          w.BD(e.r);
          w.BT(0);
          w.BE();
          w.BD(e.a0 * D2R);
          w.BD(e.a1 * D2R);
        };
        break;
      case 'point':
        o.type = DWG_T.POINT;
        o.data = w => {
          w.BD(e.p[0]);
          w.BD(e.p[1]);
          w.BD(0);
          w.BT(0);
          w.BE();
          w.BD(0);
        };
        break;
      case 'face': {
        const v = [0, 1, 2, 3].map(i => e.v[Math.min(i, e.v.length - 1)].map(x => x || 0));
        o.type = DWG_T.FACE3D;
        o.data = w => {
          w.B(1);
          const zz = !v[0][2];
          w.B(zz);
          w.RD(v[0][0]);
          w.RD(v[0][1]);
          if (!zz) w.RD(v[0][2]);
          for (let i = 1; i < 4; i++) for (let k = 0; k < 3; k++) w.DD(v[i][k] || 0, v[i - 1][k] || 0);
        };
        break;
      }
      case 'text': {
        const ha = e.ha || 0,
          va = e.va || 0,
          rot = (e.rot || 0) * D2R,
          wf = e.wf || 1;
        const s = dS(cadSym(e.s));
        o.type = DWG_T.TEXT;
        o.data = w => {
          const df =
            1 |
            (ha || va ? 0 : 2) |
            4 |
            (rot ? 0 : 8) |
            (wf === 1 ? 0x10 : 0) |
            0x20 |
            (ha ? 0 : 0x40) |
            (va ? 0 : 0x80);
          w.RC(df);
          w.RD2(e.p);
          if (!(df & 2)) {
            w.DD(e.p[0], e.p[0]);
            w.DD(e.p[1], e.p[1]);
          }
          w.BE();
          w.BT(0);
          if (!(df & 8)) w.RD(rot);
          w.RD(e.h);
          if (!(df & 0x10)) w.RD(wf);
          w.TV(s);
          if (ha) w.BS(ha);
          if (va) w.BS(va);
        };
        o.refs = [[5, e.sty || H.styleStd]];
        break;
      }
      case 'hatch':
        o.type = DWG_T.HATCH;
        o.data = w => {
          w.BD(0);
          w.BD3([0, 0, 1]);
          w.TV(dS('SOLID'));
          w.B(1);
          w.B(0);
          w.BL(e.loops.length);
          for (const L of e.loops) {
            w.BL(3);
            w.B(0);
            w.B(1);
            w.BL(L.length);
            for (const p of L) w.RD2(p);
            w.BL(0);
          }
          w.BS(0);
          w.BS(1);
          w.BL(0);
        };
        break;
      case 'insert': {
        const sx = e.sx ?? 1,
          sy = e.sy ?? 1;
        o.type = DWG_T.INSERT;
        o.data = w => {
          w.BD3([e.p[0], e.p[1], 0]);
          if (sx === 1 && sy === 1) w.BB(3);
          else {
            w.BB(0);
            w.RD(sx);
            w.DD(sy, sx);
            w.DD(1, sx);
          }
          w.BD((e.rot || 0) * D2R);
          w.BD3([0, 0, 1]);
          w.B(0);
        };
        o.refs = [[5, e.blockBr]];
        break;
      }
      default:
        return null;
    }
    return o;
  };
  // entity handles were assigned in drawing order by cadGraph — keep that order
  const mEnts = G.ents.map(e => entOf(e, 2, H.brModel)).filter(Boolean);
  blockRec(H.brModel, '*Model_Space', H.blkModel, H.endModel, H.layoutModel, mEnts, [0, 0], 2);
  blockRec(H.brPaper, '*Paper_Space', H.blkPaper, H.endPaper, H.layoutPaper, [], [0, 0], 1);
  for (const b of G.blocks)
    blockRec(b.br, b.name, b.blk, b.end, 0, b.ents.map(e => entOf(e, 0, b.br)).filter(Boolean), b.base, 0);

  /* ---- dictionaries, styles of multilines, plot style names, layouts ---- */
  const dict = (h, owner, items, reactors) =>
    add({
      h,
      type: DWG_T.DICTIONARY,
      owner,
      reactors,
      data: w => {
        w.BL(items.length);
        w.BS(0);
        w.RC(1);
        for (const [k] of items) w.TV(dS(k));
      },
      refs: items.map(([, v]) => [2, v])
    });
  dict(H.nod, 0, [
    ['ACAD_GROUP', H.dGroup],
    ['ACAD_LAYOUT', H.dLayout],
    ['ACAD_MLINESTYLE', H.dMline],
    ['ACAD_PLOTSETTINGS', H.dPlotSet],
    ['ACAD_PLOTSTYLENAME', H.dPlotStyle]
  ]);
  dict(H.dGroup, H.nod, [], [H.nod]);
  dict(
    H.dLayout,
    H.nod,
    [
      ['Layout1', H.layoutPaper],
      ['Model', H.layoutModel]
    ],
    [H.nod]
  );
  dict(H.dMline, H.nod, [['Standard', H.mlStd]], [H.nod]);
  dict(H.dPlotSet, H.nod, [], [H.nod]);
  add({
    h: H.dPlotStyle,
    type: CLS_WDFLT,
    owner: H.nod,
    reactors: [H.nod],
    data: w => {
      w.BL(1);
      w.BS(0);
      w.RC(1);
      w.TV(dS('Normal'));
    },
    refs: [
      [2, H.phNormal],
      [5, H.phNormal]
    ]
  });
  add({ h: H.phNormal, type: CLS_PLACEHOLDER, owner: H.dPlotStyle, reactors: [H.dPlotStyle], data: () => {} });
  add({
    h: H.mlStd,
    type: DWG_T.MLINESTYLE,
    owner: H.dMline,
    reactors: [H.dMline],
    data: w => {
      w.TV(dS('STANDARD'));
      w.TV([]);
      w.BS(0);
      w.CMC(256);
      w.BD(Math.PI / 2);
      w.BD(Math.PI / 2);
      w.RC(2);
      for (const off of [0.5, -0.5]) {
        w.BD(off);
        w.CMC(256);
        w.BS(0x7fff);
      }
    }
  });
  const layout = (h, name, br, tab, model) =>
    add({
      h,
      type: CLS_LAYOUT,
      owner: H.dLayout,
      reactors: [H.dLayout],
      data: w => {
        w.TV(dS(model ? '' : 'none_device'));
        w.TV(dS(model ? '' : 'ISO_A3_(420.00_x_297.00_MM)'));
        w.BS(model ? 1712 : 688);
        for (let i = 0; i < 4; i++) w.BD(0);
        w.BD(model ? 0 : 420);
        w.BD(model ? 0 : 297);
        w.TV([]);
        w.BD2([0, 0]);
        w.BS(1);
        w.BS(0);
        w.BS(model ? 0 : 5);
        w.BD2([0, 0]);
        w.BD2([0, 0]);
        w.TV([]);
        w.BD(1);
        w.BD(1);
        w.TV([]);
        w.BS(16);
        w.BD(1);
        w.BD2([0, 0]);
        w.TV(dS(name));
        w.BS(tab);
        w.BS(1);
        w.BD3([0, 0, 0]);
        w.RD2([0, 0]);
        w.RD2([420, 297]);
        w.BD3([0, 0, 0]);
        w.BD3([1, 0, 0]);
        w.BD3([0, 1, 0]);
        w.BD(0);
        w.BS(0);
        w.BD3([E.x0, E.y0, 0]);
        w.BD3([E.x1, E.y1, 0]);
      },
      refs: [
        [4, br],
        [4, 0],
        [5, 0],
        [5, 0]
      ]
    });
  layout(H.layoutModel, 'Model', H.brModel, 0, true);
  layout(H.layoutPaper, 'Layout1', H.brPaper, 1, false);

  /* ---- header variables ---- */
  const now = new Date();
  const jd = now.getTime() / 864e5 + 2440587.5;
  const tday = [Math.floor(jd), Math.round((jd - Math.floor(jd)) * 864e5)];
  const V = {
    unit1: 412148564080,
    unit2: 1,
    unit3: 1,
    unit4: 1,
    unit1n: 'm',
    DIMASO: 1,
    DIMSHO: 1,
    REGENMODE: 1,
    FILLMODE: 1,
    PSLTSCALE: 1,
    USRTIMER: 1,
    WORLDVIEW: 1,
    TILEMODE: 1,
    VISRETAIN: 1,
    PROXYGRAPHICS: 1,
    TREEDEPTH: 3020,
    LUNITS: 2,
    LUPREC: 1,
    ATTMODE: 1,
    SPLINESEGS: 8,
    SURFU: 6,
    SURFV: 6,
    SURFTYPE: 6,
    SURFTAB1: 6,
    SURFTAB2: 6,
    SPLINETYPE: 6,
    SHADEDGE: 3,
    SHADEDIF: 70,
    MAXACTVP: 64,
    ISOLINES: 4,
    TEXTQLTY: 50,
    LTSCALE: G.ltscale || 1,
    TEXTSIZE: 2.5,
    TRACEWID: 1,
    SKETCHINC: 1,
    FACETRES: 0.5,
    CMLSCALE: 20,
    CELTSCALE: 1,
    MENU: '.',
    TDCREATE: tday,
    TDUPDATE: tday,
    CECOLOR: 256,
    HANDSEED: 0, // set below
    CLAYER: G.layers[0].h,
    TEXTSTYLE: H.styleStd,
    CELTYPE: H.ltByLayer,
    DIMSTYLE: H.dimStd,
    CMLSTYLE: H.mlStd,
    PEXTMIN: [1e20, 1e20, 1e20],
    PEXTMAX: [-1e20, -1e20, -1e20],
    PLIMMAX: [420, 297],
    PUCSXDIR: [1, 0, 0],
    PUCSYDIR: [0, 1, 0],
    EXTMIN: [E.x0, E.y0, 0],
    EXTMAX: [E.x1, E.y1, 0],
    LIMMAX: [420, 297],
    UCSXDIR: [1, 0, 0],
    UCSYDIR: [0, 1, 0],
    DIMSCALE: 1,
    DIMASZ: 2.5,
    DIMEXO: 0.625,
    DIMDLI: 3.75,
    DIMEXE: 1.25,
    DIMTAD: 1,
    DIMZIN: 8,
    DIMTXT: 2.5,
    DIMCEN: 2.5,
    DIMALTF: 0.0393700787,
    DIMLFAC: 1,
    DIMTFAC: 1,
    DIMGAP: 0.625,
    DIMALTD: 3,
    DIMTOFL: 1,
    DIMDEC: 2,
    DIMTDEC: 2,
    DIMALTU: 2,
    DIMALTTD: 3,
    DIMLUNIT: 2,
    DIMDSEP: 44,
    DIMTZIN: 8,
    DIMATFIT: 3,
    DIMCLRD: 0,
    DIMCLRE: 0,
    DIMCLRT: 0,
    DIMTXSTY: H.styleStd,
    DIMLWD: 0xfffe,
    DIMLWE: 0xfffe,
    BLOCK_CONTROL: H.blockCtl,
    LAYER_CONTROL: H.layerCtl,
    STYLE_CONTROL: H.styleCtl,
    LTYPE_CONTROL: H.ltypeCtl,
    VIEW_CONTROL: H.viewCtl,
    UCS_CONTROL: H.ucsCtl,
    VPORT_CONTROL: H.vportCtl,
    APPID_CONTROL: H.appidCtl,
    DIMSTYLE_CONTROL: H.dimCtl,
    VX_CONTROL: vxCtl,
    DICT_GROUP: H.dGroup,
    DICT_MLINESTYLE: H.dMline,
    DICT_NOD: H.nod,
    TSTACKALIGN: 1,
    TSTACKSIZE: 70,
    DICT_LAYOUT: H.dLayout,
    DICT_PLOTSETTINGS: H.dPlotSet,
    DICT_PLOTSTYLENAME: H.dPlotStyle,
    FLAGS: 0x1d | 0x800 | 0x2000,
    INSUNITS: 4,
    CEPSNTYPE: 0,
    FINGERPRINTGUID: dwgGuid(),
    VERSIONGUID: dwgGuid(),
    BLOCK_RECORD_PSPACE: H.brPaper,
    BLOCK_RECORD_MSPACE: H.brModel,
    LTYPE_BYLAYER: H.ltByLayer,
    LTYPE_BYBLOCK: H.ltByBlock,
    LTYPE_CONTINUOUS: H.ltCont
  };
  for (const o of objs) next = Math.max(next, o.h + 1);
  V.HANDSEED = next;

  /* ---- file layout ---- */
  const out = new BitW(1 << 16);
  out.bytes([0x41, 0x43, 0x31, 0x30, 0x31, 0x35, 0, 0, 0, 0, 0, 0x0f, 0x01]);
  const thumbPos = out.byte;
  out.RL(0);
  out.RC(0x17);
  out.RC(0);
  out.RS(DWG_CP1251);
  const NSEC = 5;
  out.RL(NSEC);
  const locPos = out.byte;
  for (let i = 0; i < NSEC * 9; i++) out.RC(0);
  const crcPos = out.byte;
  out.RS(0);
  out.bytes(DWG_SENT.hdrEnd);
  // empty preview
  const thumbAddr = out.byte;
  out.bytes(DWG_SENT.thumbBeg);
  out.RL(5);
  out.RC(0);
  out.bytes(DWG_SENT.thumbEnd);
  const secs = [];
  // header variables
  const s0 = out.byte;
  out.bytes(DWG_SENT.varBeg);
  const hvSize = out.byte;
  out.RL(0);
  hvWrite(out, V);
  out.align();
  out.patchRL(hvSize, out.byte - hvSize - 4);
  out.RS(dwgCrc(0xc0c1, out.b, hvSize, out.byte));
  out.bytes(DWG_SENT.varEnd);
  secs.push([0, s0, out.byte - s0]);
  // classes
  const s1 = out.byte;
  out.bytes(DWG_SENT.clsBeg);
  const clSize = out.byte;
  out.RL(0);
  for (const [num, dxf, cpp] of [
    [CLS_WDFLT, 'ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault'],
    [CLS_PLACEHOLDER, 'ACDBPLACEHOLDER', 'AcDbPlaceHolder'],
    [CLS_LAYOUT, 'LAYOUT', 'AcDbLayout']
  ]) {
    out.BS(num);
    out.BS(0);
    out.TV(dS('ObjectDBX Classes'));
    out.TV(dS(cpp));
    out.TV(dS(dxf));
    out.B(0);
    out.BS(0x1f3);
  }
  out.align();
  out.patchRL(clSize, out.byte - clSize - 4);
  out.RS(dwgCrc(0xc0c1, out.b, clSize, out.byte));
  out.bytes(DWG_SENT.clsEnd);
  secs.push([1, s1, out.byte - s1]);
  out.RL(0x0dca);
  // objects, sorted by handle
  objs.sort((a, b) => a.h - b.h);
  const map = [];
  for (const o of objs) {
    map.push([o.h, out.byte]);
    out.bytes(dwgObj(o));
  }
  // object map: pages of ≤ 2032 bytes, each with its own big-endian size and CRC
  const s2 = out.byte;
  let i = 0;
  while (i < map.length) {
    const pg = new BitW(2100);
    pg.RC(0);
    pg.RC(0);
    let lh = 0,
      lo = 0;
    while (i < map.length && pg.byte < 2030) {
      pg.UMC(map[i][0] - lh);
      pg.MC(map[i][1] - lo);
      lh = map[i][0];
      lo = map[i][1];
      i++;
    }
    const b = pg.out();
    b[0] = b.length >> 8;
    b[1] = b.length & 255;
    const c = dwgCrc(0xc0c1, b, 0, b.length);
    out.bytes(b);
    out.RC(c >> 8);
    out.RC(c & 255);
  }
  const tail = [0, 2];
  const tc = dwgCrc(0xc0c1, tail, 0, 2);
  out.bytes(tail);
  out.RC(tc >> 8);
  out.RC(tc & 255);
  secs.push([2, s2, out.byte - s2]);
  secs.push([3, 0, 0]);
  // template: empty description, metric
  const s4 = out.byte;
  out.RS(0);
  out.RS(1);
  secs.push([4, s4, 4]);
  // locators and the header CRC
  const keep = out.p;
  out.p = locPos * 8;
  for (const [no, a, sz] of secs) {
    out.RC(no);
    out.RL(a);
    out.RL(sz);
  }
  out.p = thumbPos * 8;
  out.RL(thumbAddr);
  out.p = crcPos * 8;
  out.RS(dwgCrc(0xc0c1, out.b, 0, crcPos));
  out.p = keep;
  return out.out();
}
/** A random GUID in braces. */
function dwgGuid() {
  const h = n => Array.from({ length: n }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('');
  return `{${h(8)}-${h(4)}-${h(4)}-${h(4)}-${h(12)}}`;
}
