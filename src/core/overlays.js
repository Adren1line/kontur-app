/**
 * core/overlays.js
 *
 * Registry of the «расчётные наложения» of the plan: what the program draws over the model as a result of a calculation or
 * as service marking, not as an element (the light calculation, the Wi-Fi coverage, the check marks, the captions of
 * ceilings, floors, radiators, pipes…). Data only; the helper that answers «shown / dim / hidden» is overlayVis in
 * core/document.js. A new overlay = one record here + one overlayVis / ovDraw call where it is drawn
 * (or `ovl: '<id>'` in the record XT.<type> for an element that is nothing but such an overlay).
 *
 * State: the model — S.x.ovl { id: 'dim' | 'off' } (absent = shown); a sheet viewport — it.ovl { id: 'on' | 'dim' | 'off' }
 * (absent = «как в модели»).
 */
/** The three states of an overlay. */
export const OV_STATES = ['on', 'dim', 'off'];
/** Labels of the states and of the viewport-only «как в модели». */
export const OV_LABEL = { on: 'видно', dim: 'тускло', off: 'нет', model: 'как в модели' };
/** Groups of the registry: [id, title]. */
export const OV_GROUPS = [
  ['calc', 'Расчёты'],
  ['eng', 'Подписи инженерии'],
  ['zone', 'Зоны'],
  ['room', 'Подписи помещений'],
  ['mark', 'Метки и разметка']
];
/**
 * The one rule of the dim state (numbers are here and nowhere else): alpha — the whole drawing is multiplied by it
 * (paler), line — the pen is thinner, fill — the density of fills (heat maps and the like), dxf — the layer and the AutoCAD
 * colour index of the dimmed overlays in DXF / DWG.
 */
export const OV_DIM = { alpha: 0.3, line: 0.6, fill: 0.5, dxf: 'Расчёты (тускло)', aci: 8 };
/** The registry: { id, title, group }. */
export const OVERLAYS = [
  { id: 'lux', title: 'Расчёт освещённости (карта, числа люкс, итог)', group: 'calc' },
  { id: 'wifi', title: 'Покрытие Wi-Fi (карта, числа, итог)', group: 'calc' },
  { id: 'air', title: 'Воздух помещения (скорости, струи, воздухообмен)', group: 'calc' },
  { id: 'radq', title: 'Мощность радиаторов, Вт', group: 'calc' },
  { id: 'slope', title: 'Уклоны канализации и дренажа', group: 'calc' },
  { id: 'ductq', title: 'Расходы и скорости воздуха (воздуховоды, патрубки)', group: 'calc' },
  { id: 'pipe', title: 'Подписи труб (система, Ø, уклон, длина)', group: 'eng' },
  { id: 'cable', title: 'Подписи кабеля и групп («гр.3 · 3×2,5 · 10,8 м», номера групп)', group: 'eng' },
  { id: 'duct', title: 'Подписи воздуховодов и вентиляции (сечение, система, марка)', group: 'eng' },
  { id: 'freon', title: 'Подписи фреоновых трасс («Ф 6,35+9,52»)', group: 'eng' },
  { id: 'ufh', title: 'Подписи тёплого пола и кондиционеров (тип, шаг, Вт/м², кВт, трасса)', group: 'eng' },
  { id: 'led', title: 'Обозначение LED-ленты (засечки концов, знак подвода питания)', group: 'eng' },
  { id: 'len', title: 'Подписи длин (LED-линии, плинтусы и раскладки)', group: 'eng' },
  { id: 'swing', title: 'Зоны открывания дверей и створок (дуги)', group: 'zone' },
  { id: 'ceil', title: 'Подписи потолков («Натяжной · матовое, низ +2700»)', group: 'room' },
  { id: 'roomlbl', title: 'Подписи помещений («Кухня-гостиная: покрытие, отметка · пирог · стяжка»)', group: 'room' },
  { id: 'floor', title: 'Уклоны и отметки пола (стрелки, i=…)', group: 'room' },
  { id: 'ceilgrid', title: 'Раскладка потолка: профили, площадки, пятна светильников', group: 'mark' },
  { id: 'marks', title: 'Значки проверок (треугольники замечаний)', group: 'mark' }
];
const OV_IDX = new Map(OVERLAYS.map(o => [o.id, o]));
/** Record of an overlay by id (undefined for an unknown one). */
const ovFind = id => OV_IDX.get(id);
/**
 * The state of an overlay: the viewport's own (when it is not «model»), else the model's, else 'on'.
 * vp — a viewport item or null, x — the settings of the document (S.x).
 */
export function ovResolve(id, vp, x) {
  const own = vp && vp.ovl && vp.ovl[id];
  if (own && own !== 'model' && OV_STATES.includes(own)) return own;
  const m = x && x.ovl && x.ovl[id];
  return OV_STATES.includes(m) ? m : 'on';
}
