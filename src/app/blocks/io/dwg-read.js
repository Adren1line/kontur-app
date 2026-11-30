import { cadAdd, cadLayer, cadNew, cadUnescape, cp1251, un1251 } from './cad-doc.js';
import { BitR, DWG_SENT, dwgCrc, lwValue } from './dwg-bits.js';

/**
 * io/dwg-read.js
 *
 * Reader of DWG files AutoCAD R2000 (AC1015) — the format Контур writes. Decodes the file header,
 * header variables, classes, the object map and every object (tables, dictionaries, layouts,
 * entities), checking the CRCs and that each object's data ends exactly where its handle stream begins.
 * dwgToCad() turns the model space into a neutral CAD document for the import.
 * Newer DWG versions (2004…2018) are read through the LibreDWG module (io/cad-import.js).
 */



/* ---------- header variables of R2000, in file order ---------- */
const HV2000 =
  `BD:unit1 BD:unit2 BD:unit3 BD:unit4 TV:unit1n TV:unit2n TV:unit3n TV:unit4n BL:unk8 BL:unk9 H:VX_TABLE_RECORD
B:DIMASO B:DIMSHO B:PLINEGEN B:ORTHOMODE B:REGENMODE B:FILLMODE B:QTEXTMODE B:PSLTSCALE B:LIMCHECK B:USRTIMER B:SKPOLY
B:ANGDIR B:SPLFRAME B:MIRRTEXT B:WORLDVIEW B:TILEMODE B:PLIMCHECK B:VISRETAIN B:DISPSILH B:PELLIPSE BS:PROXYGRAPHICS
BS:TREEDEPTH BS:LUNITS BS:LUPREC BS:AUNITS BS:AUPREC BS:ATTMODE BS:PDMODE BS:USERI1 BS:USERI2 BS:USERI3 BS:USERI4 BS:USERI5
BS:SPLINESEGS BS:SURFU BS:SURFV BS:SURFTYPE BS:SURFTAB1 BS:SURFTAB2 BS:SPLINETYPE BS:SHADEDGE BS:SHADEDIF BS:UNITMODE
BS:MAXACTVP BS:ISOLINES BS:CMLJUST BS:TEXTQLTY BD:LTSCALE BD:TEXTSIZE BD:TRACEWID BD:SKETCHINC BD:FILLETRAD BD:THICKNESS
BD:ANGBASE BD:PDSIZE BD:PLINEWID BD:USERR1 BD:USERR2 BD:USERR3 BD:USERR4 BD:USERR5 BD:CHAMFERA BD:CHAMFERB BD:CHAMFERC
BD:CHAMFERD BD:FACETRES BD:CMLSCALE BD:CELTSCALE TV:MENU T2:TDCREATE T2:TDUPDATE T2:TDINDWG T2:TDUSRTIMER CMC:CECOLOR
H:HANDSEED H:CLAYER H:TEXTSTYLE H:CELTYPE H:DIMSTYLE H:CMLSTYLE BD:PSVPSCALE P3:PINSBASE P3:PEXTMIN P3:PEXTMAX R2:PLIMMIN
R2:PLIMMAX BD:PELEVATION P3:PUCSORG P3:PUCSXDIR P3:PUCSYDIR H:PUCSNAME H:PUCSORTHOREF BS:PUCSORTHOVIEW H:PUCSBASE
P3:PUCSORGTOP P3:PUCSORGBOTTOM P3:PUCSORGLEFT P3:PUCSORGRIGHT P3:PUCSORGFRONT P3:PUCSORGBACK P3:INSBASE P3:EXTMIN P3:EXTMAX
R2:LIMMIN R2:LIMMAX BD:ELEVATION P3:UCSORG P3:UCSXDIR P3:UCSYDIR H:UCSNAME H:UCSORTHOREF BS:UCSORTHOVIEW H:UCSBASE
P3:UCSORGTOP P3:UCSORGBOTTOM P3:UCSORGLEFT P3:UCSORGRIGHT P3:UCSORGFRONT P3:UCSORGBACK TV:DIMPOST TV:DIMAPOST BD:DIMSCALE
BD:DIMASZ BD:DIMEXO BD:DIMDLI BD:DIMEXE BD:DIMRND BD:DIMDLE BD:DIMTP BD:DIMTM B:DIMTOL B:DIMLIM B:DIMTIH B:DIMTOH B:DIMSE1
B:DIMSE2 BS:DIMTAD BS:DIMZIN BS:DIMAZIN BD:DIMTXT BD:DIMCEN BD:DIMTSZ BD:DIMALTF BD:DIMLFAC BD:DIMTVP BD:DIMTFAC BD:DIMGAP
BD:DIMALTRND B:DIMALT BS:DIMALTD B:DIMTOFL B:DIMSAH B:DIMTIX B:DIMSOXD CMC:DIMCLRD CMC:DIMCLRE CMC:DIMCLRT BS:DIMADEC
BS:DIMDEC BS:DIMTDEC BS:DIMALTU BS:DIMALTTD BS:DIMAUNIT BS:DIMFRAC BS:DIMLUNIT BS:DIMDSEP BS:DIMTMOVE BS:DIMJUST B:DIMSD1
B:DIMSD2 BS:DIMTOLJ BS:DIMTZIN BS:DIMALTZ BS:DIMALTTZ B:DIMUPT BS:DIMATFIT H:DIMTXSTY H:DIMLDRBLK H:DIMBLK H:DIMBLK1
H:DIMBLK2 BS:DIMLWD BS:DIMLWE H:BLOCK_CONTROL H:LAYER_CONTROL H:STYLE_CONTROL H:LTYPE_CONTROL H:VIEW_CONTROL H:UCS_CONTROL
H:VPORT_CONTROL H:APPID_CONTROL H:DIMSTYLE_CONTROL H:VX_CONTROL H:DICT_GROUP H:DICT_MLINESTYLE H:DICT_NOD BS:TSTACKALIGN
BS:TSTACKSIZE TV:HYPERLINKBASE TV:STYLESHEET H:DICT_LAYOUT H:DICT_PLOTSETTINGS H:DICT_PLOTSTYLENAME BL:FLAGS BS:INSUNITS
BS:CEPSNTYPE ?3:CPSNID TV:FINGERPRINTGUID TV:VERSIONGUID H:BLOCK_RECORD_PSPACE H:BLOCK_RECORD_MSPACE H:LTYPE_BYLAYER
H:LTYPE_BYBLOCK H:LTYPE_CONTINUOUS BS:unk54 BS:unk55 BS:unk56 BS:unk57`
    .trim()
    .split(/\s+/)
    .map(s => s.split(':'));
/** Handle codes of the header handles (writer): control objects are hard owners (3), the rest hard pointers (5). */
const HV_CODE = n => (n === 'HANDSEED' ? 0 : /_CONTROL$/.test(n) && n !== 'APPID_CONTROL' ? 3 : 5);

/** Reads the header variables. */
function hvRead(r) {
  const V = {};
  for (const [t, n] of HV2000) {
    switch (t) {
      case 'B':
        V[n] = r.B();
        break;
      case 'BS':
        V[n] = r.BS();
        break;
      case 'BL':
        V[n] = r.BL();
        break;
      case 'BD':
        V[n] = r.BD();
        break;
      case 'TV':
        V[n] = un1251(r.TV());
        break;
      case 'T2':
        V[n] = [r.BL(), r.BL()];
        break;
      case 'CMC':
        V[n] = r.CMC();
        break;
      case 'H':
        V[n] = r.H().v;
        break;
      case 'P3':
        V[n] = r.BD3();
        break;
      case 'R2':
        V[n] = r.RD2();
        break;
      case '?3':
        if (V.CEPSNTYPE === 3) V[n] = r.H().v;
        break;
    }
  }
  return V;
}
/** Writes the header variables (the writer passes V — every name of the list). */
export function hvWrite(w, V) {
  for (const [t, n] of HV2000) {
    const v = V[n];
    switch (t) {
      case 'B':
        w.B(v);
        break;
      case 'BS':
        w.BS(v || 0);
        break;
      case 'BL':
        w.BL(v || 0);
        break;
      case 'BD':
        w.BD(v || 0);
        break;
      case 'TV':
        w.TV(cp1251(v || ''));
        break;
      case 'T2':
        w.BL((v && v[0]) || 0);
        w.BL((v && v[1]) || 0);
        break;
      case 'CMC':
        w.CMC(v ?? 256);
        break;
      case 'H':
        w.H(HV_CODE(n), v || 0);
        break;
      case 'P3':
        w.BD3(v || [0, 0, 0]);
        break;
      case 'R2':
        w.RD2(v || [0, 0]);
        break;
      case '?3':
        if (V.CEPSNTYPE === 3) w.H(5, v || 0);
        break;
    }
  }
}

/* ---------- object types ---------- */
export const DWG_T = {
  TEXT: 0x01,
  ATTRIB: 0x02,
  ATTDEF: 0x03,
  BLOCK: 0x04,
  ENDBLK: 0x05,
  SEQEND: 0x06,
  INSERT: 0x07,
  VERTEX_2D: 0x0a,
  POLYLINE_2D: 0x0f,
  ARC: 0x11,
  CIRCLE: 0x12,
  LINE: 0x13,
  POINT: 0x1b,
  FACE3D: 0x1c,
  SOLID: 0x1f,
  ELLIPSE: 0x23,
  DICTIONARY: 0x2a,
  MTEXT: 0x2c,
  BLOCK_CONTROL: 0x30,
  BLOCK_HEADER: 0x31,
  LAYER_CONTROL: 0x32,
  LAYER: 0x33,
  STYLE_CONTROL: 0x34,
  STYLE: 0x35,
  LTYPE_CONTROL: 0x38,
  LTYPE: 0x39,
  VIEW_CONTROL: 0x3c,
  UCS_CONTROL: 0x3e,
  VPORT_CONTROL: 0x40,
  VPORT: 0x41,
  APPID_CONTROL: 0x42,
  APPID: 0x43,
  DIMSTYLE_CONTROL: 0x44,
  DIMSTYLE: 0x45,
  VX_CONTROL: 0x46,
  MLINESTYLE: 0x49,
  LWPOLYLINE: 0x4d,
  HATCH: 0x4e,
  PLACEHOLDER: 0x50,
  LAYOUT: 0x52
};
const T_NAME = Object.fromEntries(Object.entries(DWG_T).map(([k, v]) => [v, k]));
/** Class-based types (≥ 500) by their DXF name. */
const CLASS_T = {
  LWPOLYLINE: 'LWPOLYLINE',
  HATCH: 'HATCH',
  LAYOUT: 'LAYOUT',
  ACDBPLACEHOLDER: 'PLACEHOLDER',
  ACDBDICTIONARYWDFLT: 'DICTIONARYWDFLT'
};
const ENT_FIXED = t => (t >= 1 && t <= 0x29) || (t >= 0x2c && t <= 0x2f) || t === 0x4d || t === 0x4e;

/* ---------- object bodies (data part after the common fields) ---------- */
const tblFlags = (r, o) => {
  o.name = cadUnescape(un1251(r.TV()));
  o.f64 = r.B();
  o.xrefi = r.BS();
  o.xdep = r.B();
  o.hq.push('xref');
};
const DEC = {
  TEXT(r, o) {
    const df = r.RC();
    o.elev = df & 1 ? 0 : r.RD();
    o.p = r.RD2();
    o.p2 = df & 2 ? null : [r.DD(o.p[0]), r.DD(o.p[1])];
    o.ext = r.BE();
    o.th = r.BT();
    o.obl = df & 4 ? 0 : r.RD();
    o.rot = df & 8 ? 0 : r.RD();
    o.h = r.RD();
    o.wf = df & 0x10 ? 1 : r.RD();
    o.s = cadUnescape(un1251(r.TV()));
    o.gen = df & 0x20 ? 0 : r.BS();
    o.ha = df & 0x40 ? 0 : r.BS();
    o.va = df & 0x80 ? 0 : r.BS();
    o.hq.push('style');
  },
  BLOCK(r, o) {
    o.name = un1251(r.TV());
  },
  ENDBLK() {},
  SEQEND() {},
  INSERT(r, o) {
    o.p = r.BD3();
    const sf = r.BB();
    if (sf === 3) o.sc = [1, 1, 1];
    else if (sf === 1) o.sc = [1, r.DD(1), r.DD(1)];
    else if (sf === 2) {
      const x = r.RD();
      o.sc = [x, x, x];
    } else {
      const x = r.RD();
      o.sc = [x, r.DD(x), r.DD(x)];
    }
    o.rot = r.BD();
    o.ext = r.BD3();
    o.attr = r.B();
    o.hq.push('block');
    if (o.attr) o.hq.push('firstAttr', 'lastAttr', 'seqend');
  },
  VERTEX_2D(r, o) {
    o.vf = r.RC();
    o.p = r.BD3();
    const sw = r.BD();
    if (sw < 0) o.w = [-sw, -sw];
    else o.w = [sw, r.BD()];
    o.bul = r.BD();
    o.tan = r.BD();
  },
  POLYLINE_2D(r, o) {
    o.pf = r.BS();
    o.curve = r.BS();
    o.w = [r.BD(), r.BD()];
    o.th = r.BT();
    o.elev = r.BD();
    o.ext = r.BE();
    o.hq.push('firstV', 'lastV', 'seqend');
  },
  ARC(r, o) {
    o.c = r.BD3();
    o.r = r.BD();
    o.th = r.BT();
    o.ext = r.BE();
    o.a0 = r.BD();
    o.a1 = r.BD();
  },
  CIRCLE(r, o) {
    o.c = r.BD3();
    o.r = r.BD();
    o.th = r.BT();
    o.ext = r.BE();
  },
  LINE(r, o) {
    const zz = r.B();
    const x0 = r.RD(),
      x1 = r.DD(x0),
      y0 = r.RD(),
      y1 = r.DD(y0);
    let z0 = 0,
      z1 = 0;
    if (!zz) {
      z0 = r.RD();
      z1 = r.DD(z0);
    }
    o.a = [x0, y0, z0];
    o.b = [x1, y1, z1];
    o.th = r.BT();
    o.ext = r.BE();
  },
  POINT(r, o) {
    o.p = [r.BD(), r.BD(), r.BD()];
    o.th = r.BT();
    o.ext = r.BE();
    o.xang = r.BD();
  },
  FACE3D(r, o) {
    const nf = r.B(),
      zz = r.B();
    const c1 = [r.RD(), r.RD(), zz ? 0 : r.RD()];
    const c2 = [r.DD(c1[0]), r.DD(c1[1]), r.DD(c1[2])];
    const c3 = [r.DD(c2[0]), r.DD(c2[1]), r.DD(c2[2])];
    const c4 = [r.DD(c3[0]), r.DD(c3[1]), r.DD(c3[2])];
    o.v = [c1, c2, c3, c4];
    o.inv = nf ? 0 : r.BS();
  },
  SOLID(r, o) {
    o.th = r.BT();
    o.elev = r.BD();
    o.v = [r.RD2(), r.RD2(), r.RD2(), r.RD2()];
    o.ext = r.BE();
  },
  ELLIPSE(r, o) {
    o.c = r.BD3();
    o.ax = r.BD3();
    o.ext = r.BD3();
    o.ratio = r.BD();
    o.t0 = r.BD();
    o.t1 = r.BD();
  },
  MTEXT(r, o) {
    o.p = r.BD3();
    o.ext = r.BD3();
    o.xdir = r.BD3();
    o.rw = r.BD();
    o.h = r.BD();
    o.att = r.BS();
    o.flow = r.BS();
    o.eh = r.BD();
    o.ew = r.BD();
    o.s = un1251(r.TV());
    o.hq.push('style');
    o.lss = r.BS();
    o.lsf = r.BD();
    o.ub = r.B();
  },
  LWPOLYLINE(r, o) {
    const f = r.BS();
    o.lf = f;
    o.cw = f & 4 ? r.BD() : 0;
    o.elev = f & 8 ? r.BD() : 0;
    o.th = f & 2 ? r.BD() : 0;
    o.ext = f & 1 ? r.BD3() : [0, 0, 1];
    const n = r.BL();
    const nb = f & 16 ? r.BL() : 0;
    const nw = f & 32 ? r.BL() : 0;
    o.pts = [];
    for (let i = 0; i < n; i++) {
      if (!i) o.pts.push(r.RD2());
      else {
        const q = o.pts[i - 1];
        o.pts.push([r.DD(q[0]), r.DD(q[1])]);
      }
    }
    o.bul = [];
    for (let i = 0; i < nb; i++) o.bul.push(r.BD());
    for (let i = 0; i < nw; i++) {
      r.BD();
      r.BD();
    }
    o.closed = !!(f & 512);
  },
  HATCH(r, o) {
    o.elev = r.BD();
    o.ext = r.BD3();
    o.pat = un1251(r.TV());
    o.solid = r.B();
    o.assoc = r.B();
    const np = r.BL();
    o.loops = [];
    let derived = false;
    for (let i = 0; i < np; i++) {
      const fl = r.BL();
      if (fl & 4) derived = true;
      const L = [];
      if (!(fl & 2)) {
        const ns = r.BL();
        for (let k = 0; k < ns; k++) {
          const ct = r.RC();
          if (ct === 1) {
            const a = r.RD2(),
              b = r.RD2();
            if (!L.length) L.push(a);
            L.push(b);
          } else if (ct === 2) {
            const c = r.RD2(),
              R = r.BD(),
              s = r.BD(),
              e = r.BD(),
              ccw = r.B();
            let sw = e - s;
            if (sw <= 0) sw += Math.PI * 2;
            const N = Math.max(4, Math.ceil(sw / (Math.PI / 16)));
            for (let q = 0; q <= N; q++) {
              const t = s + (sw * q) / N;
              L.push([c[0] + R * Math.cos(ccw ? t : -t), c[1] + R * Math.sin(ccw ? t : -t)]);
            }
          } else if (ct === 3) {
            const c = r.RD2(),
              ep = r.RD2(),
              ratio = r.BD(),
              s = r.BD(),
              e = r.BD();
            r.B();
            const N = 24;
            const ml = Math.hypot(ep[0], ep[1]),
              ux = ep[0] / ml,
              uy = ep[1] / ml;
            for (let q = 0; q <= N; q++) {
              const t = s + ((e - s) * q) / N;
              const a = ml * Math.cos(t),
                b = ml * ratio * Math.sin(t);
              L.push([c[0] + a * ux - b * uy, c[1] + a * uy + b * ux]);
            }
          } else if (ct === 4) {
            r.BL();
            const rat = r.B();
            r.B();
            const nk = r.BL(),
              nc = r.BL();
            for (let q = 0; q < nk; q++) r.BD();
            for (let q = 0; q < nc; q++) {
              L.push(r.RD2());
              if (rat) r.BD();
            }
          }
        }
      } else {
        const hb = r.B();
        r.B();
        const nv = r.BL();
        for (let k = 0; k < nv; k++) {
          L.push(r.RD2());
          if (hb) r.BD();
        }
      }
      const nbh = r.BL();
      for (let k = 0; k < nbh; k++) o.hq.push('bnd');
      o.loops.push(L);
    }
    o.style = r.BS();
    o.ptype = r.BS();
    if (!o.solid) {
      o.ang = r.BD();
      o.scl = r.BD();
      r.B();
      const nd = r.BS();
      for (let i = 0; i < nd; i++) {
        r.BD();
        r.BD();
        r.BD();
        r.BD();
        r.BD();
        const nds = r.BS();
        for (let k = 0; k < nds; k++) r.BD();
      }
    }
    if (derived) r.BD();
    const ns = r.BL();
    for (let i = 0; i < ns; i++) r.RD2();
  },
  DICTIONARY(r, o) {
    const n = r.BL();
    o.cloning = r.BS();
    o.hard = r.RC();
    o.keys = [];
    for (let i = 0; i < n; i++) o.keys.push(un1251(r.TV()));
    for (let i = 0; i < n; i++) o.hq.push('item');
  },
  DICTIONARYWDFLT(r, o) {
    DEC.DICTIONARY(r, o);
    o.hq.push('default');
  },
  PLACEHOLDER() {},
  CONTROL(r, o, extra) {
    const n = extra === 'BS' ? r.BS() : r.BL();
    o.n = n;
    if (o.tn === 'DIMSTYLE_CONTROL') o.more = r.RC();
    for (let i = 0; i < n; i++) o.hq.push('entry');
    if (o.tn === 'BLOCK_CONTROL') o.hq.push('model', 'paper');
    if (o.tn === 'LTYPE_CONTROL') o.hq.push('byblock', 'bylayer');
    if (o.tn === 'DIMSTYLE_CONTROL') for (let i = 0; i < o.more; i++) o.hq.push('more');
  },
  BLOCK_HEADER(r, o) {
    tblFlags(r, o);
    o.anon = r.B();
    o.hasatt = r.B();
    o.isxref = r.B();
    o.overlaid = r.B();
    o.xloaded = r.B();
    o.base = r.BD3();
    o.xpath = un1251(r.TV());
    let ni = 0;
    while (r.RC()) ni++;
    o.ninserts = ni;
    o.desc = un1251(r.TV());
    const ps = r.BL();
    for (let i = 0; i < ps; i++) r.RC();
    o.hq.push('blockEnt');
    if (!o.isxref && !o.overlaid) o.hq.push('first', 'last');
    o.hq.push('endblk');
    for (let i = 0; i < ni; i++) o.hq.push('insert');
    o.hq.push('layout');
  },
  LAYER(r, o) {
    tblFlags(r, o);
    const f = r.BS();
    o.frozen = f & 1;
    o.off = !!(f & 2);
    o.locked = !!(f & 8);
    o.lw = lwValue((f >> 5) & 31);
    o.color = r.CMC();
    o.hq.push('plotstyle', 'ltype');
  },
  STYLE(r, o) {
    tblFlags(r, o);
    o.shape = r.B();
    o.vert = r.B();
    o.size = r.BD();
    o.wf = r.BD();
    o.obl = r.BD();
    o.gen = r.RC();
    o.last = r.BD();
    o.font = un1251(r.TV());
    o.big = un1251(r.TV());
  },
  LTYPE(r, o) {
    tblFlags(r, o);
    o.desc = un1251(r.TV());
    o.len = r.BD();
    o.align = r.RC();
    const n = r.RC();
    o.dashes = [];
    for (let i = 0; i < n; i++) {
      const d = { len: r.BD(), code: r.BS() };
      o.hq.push('dstyle');
      d.dx = r.RD();
      d.dy = r.RD();
      d.sc = r.BD();
      d.rot = r.BD();
      d.sf = r.BS();
      o.dashes.push(d);
    }
    for (let i = 0; i < 256; i++) r.RC();
  },
  VPORT(r, o) {
    tblFlags(r, o);
    o.vh = r.BD();
    o.vw = r.BD();
    o.ctr = r.RD2();
    o.tgt = r.BD3();
    o.dir = r.BD3();
    o.twist = r.BD();
    o.lens = r.BD();
    o.front = r.BD();
    o.back = r.BD();
    o.vmode = r.bits(4);
    o.rmode = r.RC();
    o.ll = r.RD2();
    o.ur = r.RD2();
    o.ucsf = r.B();
    o.cz = r.BS();
    o.fz = r.B();
    o.ucsicon = r.BB();
    o.grid = r.B();
    o.gunit = r.RD2();
    o.snap = r.B();
    o.sstyle = r.B();
    o.siso = r.BS();
    o.sang = r.BD();
    o.sbase = r.RD2();
    o.sunit = r.RD2();
    o.ucsAtOrigin = r.B();
    o.ucsvp = r.B();
    o.uorg = r.BD3();
    o.ux = r.BD3();
    o.uy = r.BD3();
    o.uel = r.BD();
    o.uov = r.BS();
    o.hq.push('namedUcs', 'baseUcs');
  },
  APPID(r, o) {
    tblFlags(r, o);
    o.unk = r.RC();
  },
  DIMSTYLE(r, o) {
    tblFlags(r, o);
    o.post = un1251(r.TV());
    o.apost = un1251(r.TV());
    for (let i = 0; i < 9; i++) r.BD();
    for (let i = 0; i < 6; i++) r.B();
    for (let i = 0; i < 3; i++) r.BS();
    for (let i = 0; i < 9; i++) r.BD();
    r.B();
    r.BS();
    for (let i = 0; i < 4; i++) r.B();
    for (let i = 0; i < 3; i++) r.CMC();
    for (let i = 0; i < 11; i++) r.BS();
    r.B();
    r.B();
    for (let i = 0; i < 4; i++) r.BS();
    r.B();
    r.BS();
    o.hq.push('txsty');
    r.BS();
    r.BS();
    o.f0 = r.B();
    o.hq.push('ldrblk', 'blk', 'blk1', 'blk2');
  },
  MLINESTYLE(r, o) {
    o.name = un1251(r.TV());
    o.desc = un1251(r.TV());
    o.flag = r.BS();
    o.fill = r.CMC();
    o.sa = r.BD();
    o.ea = r.BD();
    const n = r.RC();
    o.lines = [];
    for (let i = 0; i < n; i++) o.lines.push({ off: r.BD(), col: r.CMC(), lt: r.BSs() });
  },
  LAYOUT(r, o) {
    o.cfg = un1251(r.TV());
    o.paper = un1251(r.TV());
    o.pflags = r.BS();
    o.margins = [r.BD(), r.BD(), r.BD(), r.BD()];
    o.pw = r.BD();
    o.ph = r.BD();
    o.media = un1251(r.TV());
    o.porig = r.BD2();
    o.punit = r.BS();
    o.prot = r.BS();
    o.ptype = r.BS();
    o.wll = r.BD2();
    o.wur = r.BD2();
    o.pview = un1251(r.TV());
    o.pu = r.BD();
    o.du = r.BD();
    o.sheet = un1251(r.TV());
    o.sst = r.BS();
    o.ssf = r.BD();
    o.pio = r.BD2();
    o.lname = un1251(r.TV());
    o.tab = r.BS();
    o.lflags = r.BS();
    o.ins = r.BD3();
    o.lmin = r.RD2();
    o.lmax = r.RD2();
    o.uorg = r.BD3();
    o.ux = r.BD3();
    o.uy = r.BD3();
    o.uel = r.BD();
    o.uov = r.BS();
    o.emin = r.BD3();
    o.emax = r.BD3();
    o.hq.push('block', 'activeVp', 'baseUcs', 'namedUcs');
  }
};
const CONTROL_BS = new Set([
  'LTYPE_CONTROL',
  'VPORT_CONTROL',
  'APPID_CONTROL',
  'DIMSTYLE_CONTROL',
  'VX_CONTROL',
  'VIEW_CONTROL',
  'UCS_CONTROL'
]);

/** Decodes one object at a file offset. Returns the object or throws. */
function decObject(B, addr, classes) {
  const r = new BitR(B, addr);
  const size = r.MS();
  const start = r.byte;
  const crcPos = start + size;
  const o = { addr, size, issues: [], hq: [] };
  if (crcPos + 2 > B.length) throw new Error('объект выходит за конец файла');
  const crc = B[crcPos] | (B[crcPos + 1] << 8);
  if (dwgCrc(0xc0c1, B, addr, crcPos) !== crc) o.issues.push('CRC объекта');
  o.type = r.BS();
  o.bitsize = r.RL();
  o.handle = r.H().v;
  let tn = T_NAME[o.type];
  let isEnt = ENT_FIXED(o.type);
  if (o.type >= 500) {
    const k = classes.find(c => c.num === o.type);
    if (k) {
      tn = CLASS_T[k.dxf] || k.dxf;
      isEnt = k.ent === 0x1f2;
    }
  }
  o.tn = tn || 'T' + o.type;
  o.ent = isEnt;
  // extended data
  o.eed = [];
  for (let sz = r.BS(); sz; sz = r.BS()) {
    const app = r.H().v;
    const d = [];
    for (let i = 0; i < sz; i++) d.push(r.RC());
    o.eed.push({ app, d });
  }
  if (isEnt) {
    if (r.B()) {
      const ps = r.RL();
      for (let i = 0; i < ps; i++) r.RC();
    }
    o.entmode = r.BB();
    o.nreact = r.BL();
    o.nolinks = r.B();
    o.color = r.CMC();
    o.lts = r.BD();
    o.ltf = r.BB();
    o.psf = r.BB();
    o.invis = r.BS();
    o.lw = lwValue(r.RC());
  } else o.nreact = r.BL();
  const fn = DEC[tn] || (/_CONTROL$/.test(tn) ? 'CONTROL' : null);
  if (!fn) {
    o.unknown = true;
    return o;
  }
  if (fn === 'CONTROL') DEC.CONTROL(r, o, CONTROL_BS.has(tn) ? 'BS' : 'BL');
  else fn(r, o);
  const endData = start * 8 + o.bitsize;
  if (r.p !== endData) o.issues.push(`данные ${o.tn}: ${r.p - start * 8} бит, а заявлено ${o.bitsize}`);
  // handle stream
  const h = new BitR(B);
  h.p = endData;
  const H = (o.H = {});
  // relative references: 6 → +1, 8 → −1, 0xA → +offset, 0xC → −offset (from this object's handle)
  const take = k => {
    const hr = h.H();
    const v =
      hr.code === 6
        ? o.handle + 1
        : hr.code === 8
          ? o.handle - 1
          : hr.code === 0xa
            ? o.handle + hr.v
            : hr.code === 0xc
              ? o.handle - hr.v
              : hr.v;
    if (H[k] == null) H[k] = v;
    else (Array.isArray(H[k]) ? H[k] : (H[k] = [H[k]])).push(v);
    return v;
  };
  if (isEnt) {
    if (o.entmode === 0) take('owner');
    for (let i = 0; i < o.nreact; i++) take('reactor');
    take('xdic');
    if (!o.nolinks) {
      take('prev');
      take('next');
    }
    take('layer');
    if (o.ltf === 3) take('ltype');
    if (o.psf === 3) take('plotstyle');
  } else {
    take('owner');
    for (let i = 0; i < o.nreact; i++) take('reactor');
    take('xdic');
  }
  o.entries = [];
  o.items = [];
  for (const k of o.hq) {
    const v = take(k);
    if (k === 'entry') o.entries.push(v);
    if (k === 'item') o.items.push(v);
  }
  if (h.p > crcPos * 8) o.issues.push(`ссылки ${o.tn} выходят за объект`);
  if (crcPos * 8 - h.p >= 8 && !o.unknown) o.issues.push(`после ссылок ${o.tn} остались ${crcPos * 8 - h.p} бит`);
  return o;
}

/** Reads a whole R2000 DWG. Returns { ver, codepage, sections, V, classes, objs: Map(handle → object), issues }. */
export function dwgRead(B) {
  if (!(B instanceof Uint8Array)) B = new Uint8Array(B);
  const ver = String.fromCharCode(...B.slice(0, 6));
  if (ver !== 'AC1015') {
    const e = new Error('Версия DWG ' + ver + ' читается модулем LibreDWG');
    e.ver = ver;
    throw e;
  }
  const issues = [];
  const r = new BitR(B, 13);
  const thumb = r.RL();
  r.RC();
  r.RC();
  const codepage = r.RS();
  const ns = r.RL();
  const secs = [];
  for (let i = 0; i < ns; i++) secs.push({ no: r.RC(), addr: r.RL(), size: r.RL() });
  const hcrc = dwgCrc(0xc0c1, B, 0, r.byte);
  if (r.RS() !== hcrc) issues.push('CRC заголовка файла');
  for (let i = 0; i < 16; i++)
    if (B[r.byte + i] !== DWG_SENT.hdrEnd[i]) {
      issues.push('сигнатура конца заголовка');
      break;
    }
  const sec = n => secs.find(s => s.no === n);
  // header variables
  const s0 = sec(0);
  const hv = new BitR(B, s0.addr + 16);
  const hsize = hv.RL();
  const V = hvRead(hv);
  const hend = s0.addr + 20 + hsize;
  if (hv.byte > hend || hend - hv.byte > 1)
    issues.push(`переменные заголовка: прочитано ${hv.byte - s0.addr - 20} байт из ${hsize}`);
  if (dwgCrc(0xc0c1, B, s0.addr + 16, hend) !== (B[hend] | (B[hend + 1] << 8))) issues.push('CRC переменных заголовка');
  // classes
  const s1 = sec(1);
  const cr = new BitR(B, s1.addr + 16);
  const csize = cr.RL();
  const cend = s1.addr + 20 + csize;
  const classes = [];
  while (cr.p < cend * 8 - 8) {
    const c = {
      num: cr.BS(),
      proxy: cr.BS(),
      app: un1251(cr.TV()),
      cpp: un1251(cr.TV()),
      dxf: un1251(cr.TV()),
      zombie: cr.B(),
      ent: cr.BS()
    };
    classes.push(c);
  }
  if (dwgCrc(0xc0c1, B, s1.addr + 16, cend) !== (B[cend] | (B[cend + 1] << 8))) issues.push('CRC классов');
  // object map
  const s2 = sec(2);
  const map = [];
  let p = s2.addr;
  for (let guard = 0; guard < 100000; guard++) {
    const psize = (B[p] << 8) | B[p + 1];
    if (psize <= 2) break;
    const m = new BitR(B, p + 2);
    let hnd = 0,
      loc = 0;
    while (m.byte < p + psize) {
      hnd += m.UMC();
      loc += m.MC();
      map.push([hnd, loc]);
    }
    const crc = (B[p + psize] << 8) | B[p + psize + 1];
    if (dwgCrc(0xc0c1, B, p, p + psize) !== crc) issues.push('CRC карты объектов');
    p += psize + 2;
  }
  const objs = new Map();
  for (const [hnd, loc] of map) {
    try {
      const o = decObject(B, loc, classes);
      if (o.handle !== hnd) o.issues.push(`дескриптор ${o.handle} ≠ ${hnd} в карте`);
      objs.set(hnd, o);
      for (const s of o.issues) issues.push(`#${hnd.toString(16)} ${o.tn}: ${s}`);
    } catch (err) {
      issues.push(`#${hnd.toString(16)}: ${err.message}`);
    }
  }
  return { ver, codepage, thumb, secs, V, classes, objs, issues };
}

/* ---------- DWG → neutral CAD document ---------- */
/** Model space (and the blocks it inserts) of a decoded DWG as a CAD document. */
export function dwgToCad(D) {
  const cad = cadNew();
  const O = D.objs;
  const nm = h => (O.get(h) || {}).name;
  for (const o of O.values())
    if (o.tn === 'LAYER') cadLayer(cad, o.name, { color: Math.abs(o.color) || 7, lw: o.lw, off: o.off || o.color < 0 });
  const msp = D.V.BLOCK_RECORD_MSPACE;
  // entities by owner block
  const byOwner = new Map();
  for (const o of O.values()) {
    if (!o.ent || o.unknown) continue;
    const own = o.entmode === 2 ? msp : o.entmode === 1 ? D.V.BLOCK_RECORD_PSPACE : o.H.owner;
    if (!byOwner.has(own)) byOwner.set(own, []);
    byOwner.get(own).push(o);
  }
  for (const L of byOwner.values()) L.sort((a, b) => a.handle - b.handle);
  const emit = (o, X, depth) => {
    const layer = nm(o.H.layer) || '0';
    const base = { layer };
    if (o.color > 0 && o.color < 256) base.color = o.color;
    if (o.lw >= 0) base.lw = o.lw;
    const ocs = p => (o.ext && o.ext[2] < 0 ? [-p[0], p[1], p[2] || 0] : p);
    switch (o.tn) {
      case 'LINE':
        X.line(o.a, o.b, base);
        break;
      case 'CIRCLE':
        X.circle(ocs(o.c), o.r, base);
        break;
      case 'ARC': {
        let a0 = (o.a0 * 180) / Math.PI,
          a1 = (o.a1 * 180) / Math.PI;
        if (o.ext && o.ext[2] < 0) [a0, a1] = [180 - a1, 180 - a0];
        X.arc(ocs(o.c), o.r, a0, a1, base);
        break;
      }
      case 'LWPOLYLINE': {
        const neg = o.ext && o.ext[2] < 0;
        X.pline(
          o.pts.map(p => (neg ? [-p[0], p[1]] : p)),
          o.bul.length ? o.bul.map(b => (neg ? -b : b)) : null,
          o.closed,
          base
        );
        break;
      }
      case 'POLYLINE_2D': {
        const vs = [];
        let h = o.H.firstV;
        for (let g = 0; h && g < 100000; g++) {
          const v = O.get(h);
          if (!v) break;
          if (v.tn === 'VERTEX_2D') vs.push(v);
          if (h === o.H.lastV) break;
          h = v.nolinks ? h + 1 : v.H.next;
        }
        X.pline(
          vs.map(v => ocs(v.p)),
          vs.map(v => v.bul || 0),
          !!(o.pf & 1),
          base
        );
        break;
      }
      case 'TEXT':
        X.text(o.p2 && (o.ha || o.va) ? o.p2 : o.p, o.h, o.s, (o.rot * 180) / Math.PI, o.ha, o.va, o.wf, base);
        break;
      case 'MTEXT': {
        const rot = (Math.atan2(o.xdir[1], o.xdir[0]) * 180) / Math.PI;
        const lines = cadUnescape(o.s, true).split('\n');
        const ha = [0, 0, 1, 2, 0, 1, 2, 0, 1, 2][o.att] || 0;
        const row = Math.floor((o.att - 1) / 3);
        lines.forEach((s, i) => {
          const dy =
            -(o.h * 1.6667 * i) +
            (row === 1 ? (o.h * 1.6667 * (lines.length - 1)) / 2 : row === 2 ? o.h * 1.6667 * (lines.length - 1) : 0);
          const c = Math.cos((rot * Math.PI) / 180),
            sn = Math.sin((rot * Math.PI) / 180);
          X.text([o.p[0] - dy * sn, o.p[1] + dy * c], o.h, s, rot, ha, row === 0 ? 3 : row === 1 ? 2 : 1, 1, base);
        });
        break;
      }
      case 'POINT':
        X.point(o.p, base);
        break;
      case 'SOLID':
        X.hatch([[o.v[0], o.v[1], o.v[3], o.v[2]].map(ocs)], base);
        break;
      case 'HATCH':
        if (o.solid) X.hatch(o.loops, base);
        else for (const L of o.loops) X.pline(L, null, true, base);
        break;
      case 'FACE3D':
        X.face(o.v, base);
        break;
      case 'ELLIPSE': {
        const ml = Math.hypot(o.ax[0], o.ax[1]),
          ux = o.ax[0] / ml,
          uy = o.ax[1] / ml;
        let t1 = o.t1;
        if (t1 <= o.t0) t1 += Math.PI * 2;
        const N = Math.max(12, Math.ceil(((t1 - o.t0) / (Math.PI * 2)) * 72));
        const pts = [];
        for (let q = 0; q <= N; q++) {
          const t = o.t0 + ((t1 - o.t0) * q) / N;
          const a = ml * Math.cos(t),
            b = ml * o.ratio * Math.sin(t);
          pts.push([o.c[0] + a * ux - b * uy, o.c[1] + a * uy + b * ux]);
        }
        X.pline(pts, null, false, base);
        break;
      }
      case 'INSERT': {
        if (depth > 8) break;
        const br = O.get(o.H.block);
        if (!br) break;
        const ents = byOwner.get(br.handle) || [];
        const b0 = br.base || [0, 0, 0];
        const X2 = xformSink(X, o.p, o.sc, o.rot, b0, layer);
        for (const e of ents) emit(e, X2, depth + 1);
        break;
      }
    }
  };
  const sink = cadSink(cad);
  for (const o of byOwner.get(msp) || []) emit(o, sink, 0);
  return cad;
}
/** Entity sink writing into a CAD document. */
export function cadSink(cad) {
  const add = (e, b) => cadAdd(cad, { ...e, ...b });
  return {
    line: (a, b, o) => add({ t: 'line', a: [a[0], a[1]], b: [b[0], b[1]] }, o),
    circle: (c, r, o) => add({ t: 'circle', c: [c[0], c[1]], r }, o),
    arc: (c, r, a0, a1, o) => add({ t: 'arc', c: [c[0], c[1]], r, a0, a1 }, o),
    pline: (pts, bul, closed, o) => add({ t: 'pline', pts: pts.map(p => [p[0], p[1]]), bul, closed }, o),
    text: (p, h, s, rot, ha, va, wf, o) => add({ t: 'text', p: [p[0], p[1]], h, s, rot, ha, va, wf }, o),
    point: (p, o) => add({ t: 'point', p: [p[0], p[1]] }, o),
    hatch: (loops, o) => add({ t: 'hatch', loops: loops.map(L => L.map(p => [p[0], p[1]])) }, o),
    face: (v, o) => add({ t: 'face', v: v.map(p => [p[0], p[1], p[2] || 0]) }, o)
  };
}
/** Sink that transforms through an insertion (scale, rotation, base point); layer 0 takes the insert's layer. */
export function xformSink(X, ins, sc, rot, base, insLayer) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  const T = p => {
    const x = (p[0] - base[0]) * sc[0],
      y = (p[1] - base[1]) * sc[1];
    return [ins[0] + x * c - y * s, ins[1] + x * s + y * c, (p[2] || 0) * (sc[2] || 1) + (ins[2] || 0)];
  };
  const uni = Math.abs(Math.abs(sc[0]) - Math.abs(sc[1])) < 1e-9;
  const mir = sc[0] * sc[1] < 0;
  const L = o => (o.layer === '0' ? { ...o, layer: insLayer } : o);
  const k = Math.abs(sc[0]);
  const deg = (rot * 180) / Math.PI;
  const arcPts = (cc, r, a0, a1) => {
    let sw = a1 - a0;
    if (sw <= 0) sw += 360;
    const N = Math.max(8, Math.ceil(sw / 7.5));
    return Array.from({ length: N + 1 }, (_, i) => {
      const t = ((a0 + (sw * i) / N) * Math.PI) / 180;
      return [cc[0] + r * Math.cos(t), cc[1] + r * Math.sin(t)];
    });
  };
  return {
    line: (a, b, o) => X.line(T(a), T(b), L(o)),
    circle: (cc, r, o) =>
      uni ? X.circle(T(cc), r * k, L(o)) : X.pline(arcPts(cc, r, 0, 360).map(T), null, true, L(o)),
    arc: (cc, r, a0, a1, o) => {
      if (!uni) return X.pline(arcPts(cc, r, a0, a1).map(T), null, false, L(o));
      if (mir) X.arc(T(cc), r * k, 180 - a1 + deg, 180 - a0 + deg, L(o));
      else X.arc(T(cc), r * k, a0 + deg, a1 + deg, L(o));
    },
    pline: (pts, bul, closed, o) => X.pline(pts.map(T), bul && uni ? bul.map(b => (mir ? -b : b)) : null, closed, L(o)),
    text: (p, h, str, r, ha, va, wf, o) =>
      X.text(T(p), h * Math.abs(sc[1]), str, r + deg, ha, va, wf * (Math.abs(sc[0]) / Math.abs(sc[1] || 1)), L(o)),
    point: (p, o) => X.point(T(p), L(o)),
    hatch: (loops, o) =>
      X.hatch(
        loops.map(l => l.map(T)),
        L(o)
      ),
    face: (v, o) => X.face(v.map(T), L(o))
  };
}

