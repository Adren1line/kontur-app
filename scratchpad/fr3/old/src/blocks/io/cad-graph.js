/**
 * io/cad-graph.js
 *
 * Object graph of a drawing database built from a neutral CAD document (io/cad-doc.js):
 * every table, record, dictionary, layout and entity gets a handle and an owner.
 * Both writers (DXF, DWG) serialise this one graph, so the two files describe the same database.
 */
/** Builds the graph. Returns { H: {name → handle}, tables, blocks, objects, ents, seed, ext }. */
export function cadGraph(cad) {
  let next = 1;
  const nh = () => next++;
  const H = {
    blockCtl: nh(),
    layerCtl: nh(),
    styleCtl: nh(),
    ltypeCtl: nh(),
    viewCtl: nh(),
    ucsCtl: nh(),
    vportCtl: nh(),
    appidCtl: nh(),
    dimCtl: nh(),
    vxCtl: nh(),
    nod: nh(),
    dGroup: nh(),
    dLayout: nh(),
    dMline: nh(),
    dPlotSet: nh(),
    dPlotStyle: nh(),
    mlStd: nh(),
    phNormal: nh(),
    ltByBlock: nh(),
    ltByLayer: nh(),
    ltCont: nh(),
    styleStd: nh(),
    appAcad: nh(),
    dimStd: nh(),
    vpActive: nh(),
    brModel: nh(),
    brPaper: nh(),
    blkModel: nh(),
    endModel: nh(),
    blkPaper: nh(),
    endPaper: nh(),
    layoutModel: nh(),
    layoutPaper: nh()
  };
  const ltypes = [
    { h: H.ltByBlock, name: 'ByBlock', desc: '', pat: [] },
    { h: H.ltByLayer, name: 'ByLayer', desc: '', pat: [] },
    { h: H.ltCont, name: 'Continuous', desc: 'Solid line', pat: [] }
  ];
  for (const t of cad.ltypes.values()) ltypes.push({ ...t, h: nh() });
  const ltH = n => {
    const k = String(n || 'ByLayer').toUpperCase();
    const t = ltypes.find(x => x.name.toUpperCase() === k);
    return t ? t.h : H.ltByLayer;
  };
  const layers = [];
  for (const L of cad.layers.values())
    layers.push({ ...L, h: L.name === '0' ? nh() : nh(), lth: ltH(L.lt || 'Continuous') });
  const layH = n => {
    const k = String(n || '0').toUpperCase();
    const L = layers.find(x => x.name.toUpperCase() === k);
    return L ? L.h : layers[0].h;
  };
  const styles = [{ h: H.styleStd, name: 'Standard', font: 'arial.ttf', wf: 1 }];
  /** The text style of a font family (made on first use): the name of the font goes into the file. */
  const styOf = fam => {
    if (!fam || /^(arial|sans-serif|system-ui|ibm plex sans)$/i.test(fam)) return styles[0];
    const nm = String(fam)
      .replace(/[^\w\u0400-\u04FF -]/g, '_')
      .slice(0, 60);
    let s = styles.find(x => x.family === fam);
    if (!s) styles.push((s = { h: nh(), name: nm, font: cadFontFile(fam), family: fam, wf: 1 }));
    return s;
  };
  // user blocks
  const blocks = [];
  for (const b of cad.blocks.values())
    blocks.push({ name: b.name, base: b.base || [0, 0], br: nh(), blk: nh(), end: nh(), src: b.ents });
  const brOf = n => {
    const b = blocks.find(x => x.name.toUpperCase() === String(n).toUpperCase());
    return b ? b.br : 0;
  };
  const wrap = (e, owner) => ({
    ...e,
    hd: nh(),
    owner,
    lay: layH(e.layer),
    lth: e.lt && e.lt !== 'ByLayer' ? ltH(e.lt) : 0,
    blockBr: e.t === 'insert' ? brOf(e.name) : 0,
    ...(e.t === 'text' ? { sty: styOf(e.font).h, styName: styOf(e.font).name } : {})
  });
  for (const b of blocks) b.ents = b.src.map(e => wrap(e, b.br));
  const ents = cad.ents.map(e => wrap(e, H.brModel));
  const E = cad.ext;
  const ext = E.x0 <= E.x1 ? E : { x0: 0, y0: 0, x1: 420, y1: 297 };
  return { H, ltypes, layers, styles, blocks, ents, ext, seed: next, ltscale: cad.ltscale || 1 };
}

/** File names of the TrueType fonts that AutoCAD looks for by the style of a text (Windows fonts; others by the family name). */
const CAD_FONT_FILES = {
  Arial: 'arial.ttf',
  'Arial Narrow': 'arialn.ttf',
  Calibri: 'calibri.ttf',
  Cambria: 'cambria.ttc',
  Consolas: 'consola.ttf',
  'Courier New': 'cour.ttf',
  Georgia: 'georgia.ttf',
  'Segoe UI': 'segoeui.ttf',
  Tahoma: 'tahoma.ttf',
  'Times New Roman': 'times.ttf',
  'Trebuchet MS': 'trebuc.ttf',
  Verdana: 'verdana.ttf',
  Montserrat: 'Montserrat-Regular.ttf',
  'GOST type A': 'gost_a.ttf',
  'GOST type B': 'gost_b.ttf'
};
/** File name of a font family for the table of text styles. */
const cadFontFile = fam => CAD_FONT_FILES[fam] || `${fam}.ttf`;

/** Handle as upper-case hex (DXF). */
export const hx = h => (h >>> 0).toString(16).toUpperCase();
