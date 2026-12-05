/**
 * io/dxf-write.js
 *
 * DXF writer, AutoCAD 2000 (AC1015) with the full set of tables, dictionaries and layouts,
 * so the file opens without repair in AutoCAD, nanoCAD, BricsCAD, Компас, LibreCAD.
 * Text is pure ASCII: non-Latin characters are written as \U+XXXX.
 */
import { cadAscii, cadSym } from './cad-doc.js';
import { cadGraph, hx } from './cad-graph.js';

/** Neutral CAD document → DXF text. */
export function writeDXF(cad) {
  const G = cadGraph(cad);
  const { H } = G;
  const o = [];
  const w = (c, v) => {
    o.push(String(c).padStart(3, ' '), v);
  };
  const n = v => {
    if (!Number.isFinite(v)) v = 0;
    let s = (Math.round(v * 1e6) / 1e6).toString();
    if (s.indexOf('e') >= 0) s = v.toFixed(6);
    return s.indexOf('.') < 0 ? s + '.0' : s;
  };
  const xy = (c, p, z) => {
    w(c, n(p[0]));
    w(c + 10, n(p[1]));
    w(c + 20, n(z ?? p[2] ?? 0));
  };
  const str = s => cadAscii(s);
  const sec = name => {
    w(0, 'SECTION');
    w(2, name);
  };
  const end = () => w(0, 'ENDSEC');
  const hv = (c, h) => w(c, hx(h));

  /* HEADER */
  sec('HEADER');
  const hdr = (k, c, v) => {
    w(9, k);
    if (Array.isArray(v)) {
      w(10, n(v[0]));
      w(20, n(v[1]));
      if (v.length > 2) w(30, n(v[2]));
    } else w(c, v);
  };
  hdr('$ACADVER', 1, 'AC1015');
  hdr('$ACADMAINTVER', 70, '6');
  hdr('$DWGCODEPAGE', 3, 'ANSI_1251');
  hdr('$INSBASE', 0, [0, 0, 0]);
  hdr('$EXTMIN', 0, [G.ext.x0, G.ext.y0, 0]);
  hdr('$EXTMAX', 0, [G.ext.x1, G.ext.y1, 0]);
  hdr('$LIMMIN', 0, [0, 0]);
  hdr('$LIMMAX', 0, [420, 297]);
  hdr('$ORTHOMODE', 70, '0');
  hdr('$LTSCALE', 40, n(G.ltscale));
  hdr('$TEXTSIZE', 40, '2.5');
  hdr('$TEXTSTYLE', 7, 'Standard');
  hdr('$CLAYER', 8, '0');
  hdr('$CELTYPE', 6, 'ByLayer');
  hdr('$CECOLOR', 62, '256');
  hdr('$CELTSCALE', 40, '1.0');
  hdr('$CELWEIGHT', 370, '-1');
  hdr('$DIMSTYLE', 2, 'Standard');
  hdr('$LUNITS', 70, '2');
  hdr('$LUPREC', 70, '1');
  hdr('$AUNITS', 70, '0');
  hdr('$AUPREC', 70, '0');
  hdr('$INSUNITS', 70, '4');
  hdr('$MEASUREMENT', 70, '1');
  hdr('$LWDISPLAY', 290, '1');
  hdr('$PSLTSCALE', 70, '1');
  hdr('$PSTYLEMODE', 290, '1');
  hdr('$HANDSEED', 5, hx(G.seed + 16));
  end();

  /* CLASSES */
  sec('CLASSES');
  const cls = (dxf, cpp, app, flags, ent) => {
    w(0, 'CLASS');
    w(1, dxf);
    w(2, cpp);
    w(3, app);
    w(90, String(flags));
    w(280, '0');
    w(281, ent ? '1' : '0');
  };
  cls('ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault', 'ObjectDBX Classes', 0, false);
  cls('ACDBPLACEHOLDER', 'AcDbPlaceHolder', 'ObjectDBX Classes', 0, false);
  cls('LAYOUT', 'AcDbLayout', 'ObjectDBX Classes', 0, false);
  end();

  /* TABLES */
  sec('TABLES');
  const table = (name, h, count, body, sub) => {
    w(0, 'TABLE');
    w(2, name);
    hv(5, h);
    w(330, '0');
    w(100, 'AcDbSymbolTable');
    w(70, String(count));
    if (sub) w(100, sub);
    body();
    w(0, 'ENDTAB');
  };
  const rec = (type, h, owner, sub, name, flags = 0, hcode = 5) => {
    w(0, type);
    hv(hcode, h);
    hv(330, owner);
    w(100, 'AcDbSymbolTableRecord');
    w(100, sub);
    w(2, name);
    w(70, String(flags));
  };
  table('VPORT', H.vportCtl, 1, () => {
    rec('VPORT', H.vpActive, H.vportCtl, 'AcDbViewportTableRecord', '*Active');
    const cx = (G.ext.x0 + G.ext.x1) / 2,
      cy = (G.ext.y0 + G.ext.y1) / 2,
      hh = Math.max(1, (G.ext.y1 - G.ext.y0) * 1.1, ((G.ext.x1 - G.ext.x0) * 1.1) / 1.6);
    const kv = [
      [10, '0.0'],
      [20, '0.0'],
      [11, '1.0'],
      [21, '1.0'],
      [12, n(cx)],
      [22, n(cy)],
      [13, '0.0'],
      [23, '0.0'],
      [14, '10.0'],
      [24, '10.0'],
      [15, '10.0'],
      [25, '10.0'],
      [16, '0.0'],
      [26, '0.0'],
      [36, '1.0'],
      [17, '0.0'],
      [27, '0.0'],
      [37, '0.0'],
      [40, n(hh)],
      [41, '1.6'],
      [42, '50.0'],
      [43, '0.0'],
      [44, '0.0'],
      [50, '0.0'],
      [51, '0.0'],
      [71, '0'],
      [72, '1000'],
      [73, '1'],
      [74, '3'],
      [75, '0'],
      [76, '0'],
      [77, '0'],
      [78, '0'],
      [281, '0'],
      [65, '1'],
      [110, '0.0'],
      [120, '0.0'],
      [130, '0.0'],
      [111, '1.0'],
      [121, '0.0'],
      [131, '0.0'],
      [112, '0.0'],
      [122, '1.0'],
      [132, '0.0'],
      [79, '0'],
      [146, '0.0']
    ];
    for (const [c, v] of kv) w(c, v);
  });
  table('LTYPE', H.ltypeCtl, G.ltypes.length, () => {
    for (const t of G.ltypes) {
      rec('LTYPE', t.h, H.ltypeCtl, 'AcDbLinetypeTableRecord', t.name);
      w(3, str(t.desc || ''));
      w(72, '65');
      w(73, String(t.pat.length));
      w(40, n(t.pat.reduce((s, v) => s + Math.abs(v), 0)));
      for (const d of t.pat) {
        w(49, n(d));
        w(74, '0');
      }
    }
  });
  table('LAYER', H.layerCtl, G.layers.length, () => {
    for (const L of G.layers) {
      rec('LAYER', L.h, H.layerCtl, 'AcDbLayerTableRecord', str(L.name));
      w(62, String(L.off ? -L.color : L.color));
      w(6, G.ltypes.find(t => t.h === L.lth).name);
      w(370, String(L.lw ?? -3));
      hv(390, H.phNormal);
    }
  });
  table('STYLE', H.styleCtl, G.styles.length, () => {
    for (const s of G.styles) {
      rec('STYLE', s.h, H.styleCtl, 'AcDbTextStyleTableRecord', s.name);
      w(40, '0.0');
      w(41, n(s.wf));
      w(50, '0.0');
      w(71, '0');
      w(42, '2.5');
      w(3, s.font);
      w(4, '');
      // the family of a TrueType font (AutoCAD finds the font by it even without the file name)
      if (s.family) {
        w(1001, 'ACAD');
        w(1000, s.family);
        w(1071, '34');
      }
    }
  });
  table('VIEW', H.viewCtl, 0, () => {});
  table('UCS', H.ucsCtl, 0, () => {});
  table('APPID', H.appidCtl, 1, () => rec('APPID', H.appAcad, H.appidCtl, 'AcDbRegAppTableRecord', 'ACAD'));
  table(
    'DIMSTYLE',
    H.dimCtl,
    1,
    () => {
      rec('DIMSTYLE', H.dimStd, H.dimCtl, 'AcDbDimStyleTableRecord', 'Standard', 0, 105);
      w(40, '1.0');
      w(41, '2.5');
      w(42, '0.625');
      w(43, '3.75');
      w(44, '1.25');
      w(140, '2.5');
      w(141, '2.5');
      w(147, '0.625');
      w(77, '1');
      w(271, '0');
      hv(340, H.styleStd);
    },
    'AcDbDimStyleTable'
  );
  table('BLOCK_RECORD', H.blockCtl, 2 + G.blocks.length, () => {
    rec('BLOCK_RECORD', H.brModel, H.blockCtl, 'AcDbBlockTableRecord', '*Model_Space');
    hv(340, H.layoutModel);
    rec('BLOCK_RECORD', H.brPaper, H.blockCtl, 'AcDbBlockTableRecord', '*Paper_Space');
    hv(340, H.layoutPaper);
    for (const b of G.blocks) {
      rec('BLOCK_RECORD', b.br, H.blockCtl, 'AcDbBlockTableRecord', str(b.name));
      w(340, '0');
    }
  });
  end();

  /* entities */
  const ent = (type, e, sub) => {
    w(0, type);
    hv(5, e.hd);
    hv(330, e.owner);
    w(100, 'AcDbEntity');
    w(8, str(e.layer || '0'));
    if (e.lth) w(6, G.ltypes.find(t => t.h === e.lth).name);
    if (e.color != null && e.color !== 256) w(62, String(e.color));
    if (e.lw != null && e.lw !== -1) w(370, String(e.lw));
    if (e.lts && e.lts !== 1) w(48, n(e.lts));
    w(100, sub);
  };
  const entity = e => {
    switch (e.t) {
      case 'line':
        ent('LINE', e, 'AcDbLine');
        xy(10, e.a);
        xy(11, e.b);
        break;
      case 'pline': {
        ent('LWPOLYLINE', e, 'AcDbPolyline');
        w(90, String(e.pts.length));
        w(70, String((e.closed ? 1 : 0) | 128));
        w(43, '0.0');
        e.pts.forEach((p, i) => {
          w(10, n(p[0]));
          w(20, n(p[1]));
          const b = e.bul && e.bul[i];
          if (b) w(42, n(b));
        });
        break;
      }
      case 'circle':
        ent('CIRCLE', e, 'AcDbCircle');
        xy(10, e.c);
        w(40, n(e.r));
        break;
      case 'arc':
        ent('ARC', e, 'AcDbCircle');
        xy(10, e.c);
        w(40, n(e.r));
        w(100, 'AcDbArc');
        w(50, n(e.a0));
        w(51, n(e.a1));
        break;
      case 'point':
        ent('POINT', e, 'AcDbPoint');
        xy(10, e.p);
        break;
      case 'text': {
        ent('TEXT', e, 'AcDbText');
        xy(10, e.p);
        w(40, n(e.h));
        w(1, str(cadSym(e.s)));
        if (e.rot) w(50, n(e.rot));
        if (e.wf && e.wf !== 1) w(41, n(e.wf));
        w(7, e.styName || 'Standard');
        const ha = e.ha || 0,
          va = e.va || 0;
        if (ha) w(72, String(ha));
        if (ha || va) xy(11, e.p);
        w(100, 'AcDbText');
        if (va) w(73, String(va));
        break;
      }
      case 'hatch': {
        ent('HATCH', e, 'AcDbHatch');
        xy(10, [0, 0]);
        w(210, '0.0');
        w(220, '0.0');
        w(230, '1.0');
        w(2, 'SOLID');
        w(70, '1');
        w(71, '0');
        w(91, String(e.loops.length));
        for (const L of e.loops) {
          w(92, '3');
          w(72, '0');
          w(73, '1');
          w(93, String(L.length));
          for (const p of L) {
            w(10, n(p[0]));
            w(20, n(p[1]));
          }
          w(97, '0');
        }
        w(75, '0');
        w(76, '1');
        w(98, '0');
        break;
      }
      case 'face':
        ent('3DFACE', e, 'AcDbFace');
        for (let i = 0; i < 4; i++) xy(10 + i, e.v[Math.min(i, e.v.length - 1)]);
        w(70, '0');
        break;
      case 'insert':
        ent('INSERT', e, 'AcDbBlockReference');
        w(2, str(e.name));
        xy(10, e.p);
        if ((e.sx ?? 1) !== 1) w(41, n(e.sx));
        if ((e.sy ?? 1) !== 1) w(42, n(e.sy));
        if (e.rot) w(50, n(e.rot));
        break;
    }
  };

  /* BLOCKS */
  sec('BLOCKS');
  const block = (name, br, hb, he, base, ents, paper) => {
    w(0, 'BLOCK');
    hv(5, hb);
    hv(330, br);
    w(100, 'AcDbEntity');
    if (paper) w(67, '1');
    w(8, '0');
    w(100, 'AcDbBlockBegin');
    w(2, name);
    w(70, '0');
    xy(10, base);
    w(3, name);
    w(1, '');
    for (const e of ents) entity(e);
    w(0, 'ENDBLK');
    hv(5, he);
    hv(330, br);
    w(100, 'AcDbEntity');
    if (paper) w(67, '1');
    w(8, '0');
    w(100, 'AcDbBlockEnd');
  };
  block('*Model_Space', H.brModel, H.blkModel, H.endModel, [0, 0], []);
  block('*Paper_Space', H.brPaper, H.blkPaper, H.endPaper, [0, 0], [], true);
  for (const b of G.blocks) block(str(b.name), b.br, b.blk, b.end, b.base, b.ents);
  end();

  /* ENTITIES */
  sec('ENTITIES');
  for (const e of G.ents) entity(e);
  end();

  /* OBJECTS */
  sec('OBJECTS');
  const dict = (h, owner, items, hard = true) => {
    w(0, 'DICTIONARY');
    hv(5, h);
    hv(330, owner);
    w(100, 'AcDbDictionary');
    if (hard) w(281, '1');
    for (const [k, v] of items) {
      w(3, k);
      hv(350, v);
    }
  };
  dict(H.nod, 0, [
    ['ACAD_GROUP', H.dGroup],
    ['ACAD_LAYOUT', H.dLayout],
    ['ACAD_MLINESTYLE', H.dMline],
    ['ACAD_PLOTSETTINGS', H.dPlotSet],
    ['ACAD_PLOTSTYLENAME', H.dPlotStyle]
  ]);
  dict(H.dGroup, H.nod, []);
  dict(H.dLayout, H.nod, [
    ['Layout1', H.layoutPaper],
    ['Model', H.layoutModel]
  ]);
  dict(H.dMline, H.nod, [['Standard', H.mlStd]]);
  dict(H.dPlotSet, H.nod, []);
  // plot style names: a dictionary with a default entry
  w(0, 'ACDBDICTIONARYWDFLT');
  hv(5, H.dPlotStyle);
  hv(330, H.nod);
  w(100, 'AcDbDictionary');
  w(281, '1');
  w(3, 'Normal');
  hv(350, H.phNormal);
  w(100, 'AcDbDictionaryWithDefault');
  hv(340, H.phNormal);
  w(0, 'ACDBPLACEHOLDER');
  hv(5, H.phNormal);
  hv(330, H.dPlotStyle);
  w(0, 'MLINESTYLE');
  hv(5, H.mlStd);
  hv(330, H.dMline);
  w(100, 'AcDbMlineStyle');
  w(2, 'Standard');
  w(70, '0');
  w(3, '');
  w(62, '256');
  w(51, '90.0');
  w(52, '90.0');
  w(71, '2');
  w(49, '0.5');
  w(62, '256');
  w(6, 'BYLAYER');
  w(49, '-0.5');
  w(62, '256');
  w(6, 'BYLAYER');
  const layout = (h, name, br, tab, model) => {
    w(0, 'LAYOUT');
    hv(5, h);
    hv(330, H.dLayout);
    w(100, 'AcDbPlotSettings');
    w(1, '');
    w(2, 'none_device');
    w(4, model ? '' : 'ISO_A3_(420.00_x_297.00_MM)');
    w(6, '');
    for (const c of [40, 41, 42, 43]) w(c, '0.0');
    w(44, model ? '0.0' : '420.0');
    w(45, model ? '0.0' : '297.0');
    for (const c of [46, 47, 48, 49, 140, 141]) w(c, '0.0');
    w(142, '1.0');
    w(143, '1.0');
    w(70, model ? '1712' : '688');
    w(72, '1');
    w(73, '0');
    w(74, model ? '0' : '5');
    w(7, '');
    w(75, '16');
    w(147, '1.0');
    w(148, '0.0');
    w(149, '0.0');
    w(100, 'AcDbLayout');
    w(1, name);
    w(70, '1');
    w(71, String(tab));
    xy(10, [0, 0]);
    w(11, '420.0');
    w(21, '297.0');
    xy(12, [0, 0, 0]);
    xy(14, [G.ext.x0, G.ext.y0, 0]);
    xy(15, [G.ext.x1, G.ext.y1, 0]);
    w(146, '0.0');
    xy(13, [0, 0, 0]);
    xy(16, [1, 0, 0]);
    xy(17, [0, 1, 0]);
    w(76, '0');
    hv(330, br);
  };
  layout(H.layoutModel, 'Model', H.brModel, 0, true);
  layout(H.layoutPaper, 'Layout1', H.brPaper, 1, false);
  end();
  w(0, 'EOF');
  return o.join('\r\n') + '\r\n';
}
