/**
 * core/xt.js
 *
 * XT — registry of element types (each type provides prims, draw, build3, panel, spec …), Russian type names (TN),
 * network-view flags and the default extension data of a project.
 */
/**
 * @typedef {object} ElementType  Contract of an element type registered as XT[type]. Every member is optional
 * unless noted; the generic code (picking, snapping, rendering, 3D, properties, specification, checks) calls
 * whatever the type provides.
 *
 * Geometry on the plan
 * @property {string|null} layer          default layer of new elements of this type
 * @property {(e)=>Prim[]} prims          plan primitives ({t:'s',a,b} segments, arcs) for picking, snapping, trim
 * @property {(e,p)=>number|null} dist    distance from point p to the element (negative = inside), null = not hit
 * @property {(e,p)=>boolean} inside      point-in-element test for window/crossing selection
 * @property {(e)=>{p,k,area?}[]} keys   snap key points (k: 'end' | 'mid' | 'ins' | 'cen' | 'quad' | …; area — capture radius of a 'cen' around the point, mm)
 * @property {string} ovl              the calculation overlay this element is (id of core/overlays.js): in the state «нет» it is not drawn, not picked, gives no snaps (it is still calculated); «тускло» — drawn paler
 * @property {(e)=>boolean} snapOnly      the snaps of this element are only its keys: no «Ближайшая» / «Нормаль» / «Пересечение» by its prims and no snaps to the edges of its 3D (lights)
 * @property {(e)=>Point[]} sample        points that represent the element (zoom extents, box selection)
 * @property {(n,e,f,dA)=>void} map       copy geometry of e into n mapped by f (move/rotate/mirror/scale), dA = rotation
 * @property {(n,e,f,th)=>void} mirror    called after map when the element is mirrored (f = reflection, th = mirror angle): fixes what a plain map cannot (a wall swaps its ends)
 * @property {(e,set)=>Grip[]} grips      editable grips: [{p, apply: set((n, p) => …)}]
 * @property {(e,color,o,ghost,col)=>void} draw  draw on the plan (ctx, w2s, view.k); o = {sel, hover}
 * 3D
 * @property {(e)=>any} k3                cache key: the 3D model is rebuilt only when JSON(k3) changes; null = no 3D
 * @property {boolean} k3own              k3 returns the whole key (the key is JSON(k3)); otherwise the key is JSON([e, k3(e)])
 * @property {(e)=>string} k3tail         string appended to the cache key (what the model depends on besides k3: cables ending in a box, hops of a wire); '' = nothing
 * @property {(e)=>THREE.Object3D} build3 3D model (usually MB → meshGroup)
 * @property {(e)=>THREE.Object3D} parts3 exploded / "parts" model for the object dialog and views
 * Properties and data
 * @property {(e)=>string} group          one-line description for the project browser
 * @property {(e)=>string} name           name of the element in the «Выбрано» line of the properties panel (default: TN[type])
 * @property {(e)=>string} panel          HTML of the properties panel (use xGroups / xRows from ui/forms.js)
 * @property {(e)=>string} panelAfter     HTML under the properties table (button rows): after «Параметры объекта…», before the issues
 * @property {(e)=>string} dialogPanel    HTML of the form in the object dialog when it differs from `panel` (default: panel)
 * @property {(e)=>'el'|'vt'} mepTab      tab of the engineering dialog opened by the button #bMEPopen (default: 'vt' when net === 'vt', else 'el')
 * @property {(e)=>Field[]} fields        simple fields for the generic properties table
 * @property {string[]} basic            keys of `fields` that the phone panel shows at once (the rest — under «Дополнительно»; a field may also carry `adv: true|false`); default: the first six and the plain sizes
 * @property {(e,k)=>any} get             value of a simple field (see `fields`) when it differs from e[k] (a default); undefined = read e[k]
 * @property {(e,k,raw)=>boolean} set    a simple field with its own rule (fieldSet asks the type first): true = handled here, the generic code does not write it
 * @property {(e)=>number} zMax           the highest axis height the element may be given (the underside of the slab over it minus its own half-height): the fields «Отметка …» are held under it
 * @property {(e,key,value)=>({lo?:number,hi?:number,why?:string,whyLo?:string}|null)} zLim the range of the typed value of the height field `key` (v59.164): the form and `fieldSet` hold the value inside it with a note in the log, the getter that draws it uses `heldZ` (building/slabs/z-limit.js); null — the field is not limited
 * @property {(e)=>({x0:number,y0:number,x1:number,y1:number}|Array<{x0:number,y0:number,x1:number,y1:number}>|null)} labelBox  the screen box(es) of the caption the element draws on the plan (px; the same text, font and point as the draw, via view2d captionBox); null or [] — no caption drawn now. The LED callouts (electrical/led-lines) keep off these boxes
 * @property {(e,path,value)=>void} onSet called after a form field changed (derived values, normalisation)
 * @property {(el,e,changed)=>void} bind     binds the controls of the panel after it was rendered (buttons, selects of its own)
 * @property {(e,action,el,button)=>void} action  buttons with data-xa="action" in the panel
 * @property {(e,row,ctx)=>any} specThumb  miniature of a specification row (ui/spec-thumbs.js): true — the object itself (build3 alone), false — nothing, { lib: id } — a model of the library, { sample: {k:'swatch', col, tile} } — a plate of a finish; undefined — the default rules; ctx = { first, primary } (primary: the row is the first row of every element it lists)
 * @property {(e)=>(null|{W:number,V:number,name:string})} elecLoad  a 230 V consumer that the element carries and that needs a socket next to it (furniture with SERVO-DRIVE: the power supply, 72 W); the electrical check «Нет розетки у мебели» reads it, the element is measured by its `dist`
 * @property {(e,put)=>void} spec         specification rows: put(section, key, {name, u}, row => {row.q += …})
 * @property {(e,cat)=>[string,string,string|null]} ifc  IFC export: [class, predefined type, property set]
 * @property {(a,b)=>boolean} like      are two elements of this type «alike» for the tool «Копирование свойств» (default: the same `kind`; dim — always, pipe — the same family of systems)
 * @property {boolean} matchStyle        all properties of the type are one group «Стиль текста / размера» for «Копирование свойств»
 * @property {string[]} matchSkip         keys of the panel that «Копирование свойств» never copies for this type (links, a text that belongs to the object)
 * @property {(e)=>MatchItem[]} matchExtra  properties the panel shows by its own controls: [{k, l, g, put(dst)}] — put writes the property of e into dst
 * @property {(e)=>null|IfcSolid[]} ifcSolids  IFC export: the element as solids instead of the triangles of its mesh — { k:'disk', pts:[[x,y,z]], r, col } (a disk swept along a polyline), { k:'bar', a, b, w, h, col } (a rectangular bar between two points), { k:'ext', pts:[[x,y]], holes?, z0, depth, col } (a prism over a plan outline); null — use the mesh
 * Behaviour flags and hooks
 * @property {boolean} hosted             lives on a host element (e.host): moved/copied/deleted with it
 * @property {string|((e)=>string)} net   engineering network for the network view ('el', 'water', …)
 * @property {string} topKind            the switch of «Потолок» in 3D that hides the element ('beam' — «Ригели»; the other kinds are decided by view3d/cutaway.js)
 * @property {boolean} struct             load-bearing structure
 * @property {boolean} anno               annotation (not part of the model)
 * @property {(e)=>string|null} needsAccess  why the element needs a revision hatch (blocks/building/structure/revision-hatches.js)
 * @property {(e)=>boolean} hasCabinet   the fixture has its own service cabinet, so a concealed one needs no hatch (a manifold node)
 * @property {(e)=>{poly:Point[],top:number}[]} surf  surfaces that things can be placed over (tables, counters): plan polygon and height of the top above the floor, mm (the height checks of pendant lights)
 * @property {(e)=>{p,z}[]} accessPoints  points a revision hatch must reach
 */

/** @type {Record<string, ElementType>} Registry of element types; each feature module adds its own: XT.track = {…}. */
export const XT = {};
/** Russian names of element types (project browser, properties); feature modules add their own: TN.glass = '…'. */
export const TN = {
  line: 'Отрезок',
  pline: 'Полилиния',
  circle: 'Круг',
  arc: 'Дуга',
  dim: 'Размер',
  text: 'Текст',
  wall: 'Стена',
  door: 'Дверь',
  window: 'Окно',
  slab: 'Перекрытие',
  inst: 'Объект',
  dev: 'Устройство',
  wire: 'Кабельная трасса',
  duct: 'Воздуховод',
  ceil: 'Потолок',
  trim: 'Переходный элемент',
  col: 'Колонна',
  beam: 'Ригель',
  gbody: 'Тело из ГКЛ (старое)',
  solid: 'Тело',
  reinf: 'Усиление',
  load: 'Нагрузка',
  pipe: 'Трубопровод',
  fix: 'Сантехприбор',
  note: 'Выноска',
  sect: 'Разрез',
  node: 'Узел'
};
/** Starting value of S.x of a new project; fv — version of the fonts of the drawing text: 2 = Montserrat by default (an older project has no fv and keeps IBM Plex Sans, see docFont). */
export function defaultX(fv = 2) {
  return {
    fv,
    ascale: 50,
    panel: { auto: true, mods: [], box: 0, head: { relay: true, surge: false, uzoF: true, meter: false } },
    coll: {
      auto: true,
      outs: { hvs: [], gvs: [] },
      ex: { valves: true, filter: true, reducer: true, meter: true, aquastop: false }
    },
    clip: null,
    cut: { mode: 'off', h: 400 },
    top: {},
    screed: 60
  };
}
export const NV = {
  on: false,
  f: { el: true, low: true, hvs: true, gvs: true, k: true, ot: true, vt: true, str: true }
};
export const NVN = {
  el: ['Электрика', '#c97cf0'],
  low: ['Слаботочка', '#62c7f0'],
  hvs: ['ХВС', '#4a8ef0'],
  gvs: ['ГВС', '#e8584f'],
  k: ['Канализация', '#a08060'],
  ot: ['Отопление', '#d36ac9'],
  vt: ['Вентиляция', '#5b8def'],
  str: ['Усиления', '#e07a5f']
};
