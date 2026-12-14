/**
 * io/import.js
 *
 * Import dialog and file reading (IFC, glTF/GLB, OBJ).
 */
import { CATS, ensureLayer, uid } from '../../core/document.js';
import { $, HAS3, cin } from '../../core/env.js';
import { P, clamp } from '../../core/geom.js';
import { changed, dropBadEnts, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { entsPush, newId } from '../../core/model-api.js';
import { numSane } from '../../core/sanity.js';
import { makeThumb, openCatalog } from '../../ui/catalog.js';
import { ASSETS, assetGeomInfo, idb, normalizeAsset, saveAsset } from '../catalog/index.js';
import { mkInsert, startCmd } from '../commands/index.js';
import { esc, log, openWindow, progressStart } from '../uikit/index.js';
import { zoomExtents } from '../view2d/index.js';
import { camTo, is3D } from '../view3d/index.js';
import { openCadImport } from './cad-export.js';
import { ifcToProject } from './ifc-native.js';
import { parseIFC, unzipIFC } from './ifc.js';
import { KON_SIG, openJson, openKontur } from './kontur-format.js';

/* importers */
let pendingFile = null,
  impTarget = null;
export function pickFile(accept, target) {
  impTarget = target || null;
  const fi = $('#fileIn');
  fi.accept = accept || '.kontur,.txt,.ifc,.ifczip,.glb,.gltf,.obj,.json';
  fi.value = '';
  fi.click();
}
/** The operation of the indicator opened by `busy` (one at a time). */
let busyJob = null;
/**
 * Shows the indicator of a heavy operation with the text t (an empty text ends it); onCancel adds the «Отмена» button,
 * `frac` (0…1) — the share done, `label` — the line under the name. A thin wrapper over the common indicator `progressStart` (uikit/progress.js): it appears
 * only when the operation lasts longer than PROG_DELAY.
 */
export function busy(t, onCancel, frac, label) {
  if (!t) {
    if (busyJob) busyJob.done();
    busyJob = null;
    return;
  }
  if (!busyJob || !busyJob.open) busyJob = progressStart(t, { cancel: onCancel });
  else {
    busyJob.cancel = onCancel || null;
    busyJob.title(t);
  }
  busyJob.step(frac == null ? null : frac, label == null ? '' : label);
}
/** Opens (rebuilds) the import window #impdlg: the title, the form body, «Импортировать» (runs `go`) and «Отмена» in the footer; returns the window handle. */
export function openImportWindow(title, body, go) {
  const w = openWindow({
    id: 'impdlg',
    title,
    size: 's',
    closeId: 'impClose',
    body: `<div class="win-form" id="impBody">${body}</div>`,
    footer: [
      { n: 'Импортировать', id: 'impGo', pri: true, a: () => go() },
      { n: 'Отмена', id: 'impCancel', a: x => x.close() }
    ]
  });
  w.el.querySelector('.win-head h3').id = 'impTitle';
  return w;
}
function openImport(f) {
  pendingFile = f;
  const ext = f.name.split('.').pop().toLowerCase();
  if (ext === 'json') {
    openJson(f);
    return;
  }
  if (ext === 'dwg' || ext === 'dxf') {
    openCadImport(f);
    return;
  }
  if (ext === 'kontur' || /\.kontur\.txt$/i.test(f.name)) {
    openKontur(f);
    return;
  }
  if (ext === 'txt') {
    f.slice(0, 12)
      .arrayBuffer()
      .then(b => {
        const u = new Uint8Array(b);
        if (KON_SIG.every((x, i) => u[i] === x) || u.slice(0, 9).every((x, i) => x === 'KONTURENC'.charCodeAt(i)))
          openKontur(f);
        else log('Это не файл проекта Контура', true);
      });
    return;
  }
  if (!HAS3()) {
    log('Импорт моделей требует 3D-библиотеку, а она не загрузилась. Обновите страницу.', true);
    return;
  }
  const base = f.name.replace(/\.[^.]+$/, '');
  const isIfc = ext === 'ifc' || ext === 'ifczip';
  const toCat = impTarget === 'catalog';
  openImportWindow(
    'Импорт · ' + f.name,
    `
    <div>
    <label class="radio"><input type="radio" name="imode" value="project" ${!toCat ? 'checked' : ''}> ${isIfc ? 'В проект, по элементам (стены, двери, мебель…)' : 'В проект, одним объектом'}</label>
    <label class="radio"><input type="radio" name="imode" value="catalog" ${toCat ? 'checked' : ''}> В каталог, одним объектом</label>
    </div>
    <label>Название<input type="text" id="impName" value="${esc(base)}"></label>
    <div class="two"><label>Категория${isIfc ? ' (для режима «в каталог»)' : ''}<select id="impCat">${CATS.map(c => `<option ${c[0] === 'Мебель' ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>
    ${isIfc ? '<div></div>' : `<label>Единицы файла<select id="impUnit"><option value="1000" ${ext !== 'obj' ? 'selected' : ''}>метры</option><option value="10">сантиметры</option><option value="1" ${ext === 'obj' ? 'selected' : ''}>миллиметры</option></select></label>`}</div>
    ${isIfc ? `<label class="chk"><input type="checkbox" id="impLv" checked> Этажи IFC → уровни проекта (по отметкам)</label><label class="chk"><input type="checkbox" id="impNat" checked> Стены, двери и окна — элементами Контура (редактируются, считаются в спецификациях)</label>` : ''}
    ${isIfc ? '' : `<label>Вертикальная ось<select id="impUp"><option value="y" selected>Y (glTF, большинство программ)</option><option value="z">Z (Revit, 3ds Max, SketchUp)</option></select></label>`}
    <div class="note">${isIfc ? 'Прямые стены становятся стенами Контура с типом нужной толщины, двери и окна встают в них проёмами. Остальное (перекрытия, лестницы, мебель, инженерия) — объектами по категориям IFC с параметрами (Pset) и типом. Стены сложной формы остаются объектами.' : 'Текстуры не переносятся, цвета материалов сохраняются. Из Revit удобнее выгружать IFC; GLB подходит для мебели и декора из других программ.'}</div>`,
    runImport
  );
}
export function readFile(f, asText) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    asText ? r.readAsText(f) : r.readAsArrayBuffer(f);
  });
}
function meshesFromObject(root, up, sc) {
  root.updateMatrixWorld(true);
  const mb = MB();
  const v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    let g = o.geometry;
    if (g.index) g = g.toNonIndexed();
    const pos = g.attributes.position;
    if (!pos) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups =
      g.groups && g.groups.length && mats.length > 1 ? g.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
    for (const gr of groups) {
      const m = mats[gr.materialIndex] || mats[0];
      const col = m && m.color ? m.color.clone().convertLinearToSRGB() : new THREE.Color(0.8, 0.8, 0.8);
      const op = m && m.transparent ? clamp(m.opacity, 0.15, 1) : 1;
      const arr = new Float32Array(gr.count * 3);
      for (let i = 0; i < gr.count; i++) {
        v.fromBufferAttribute(pos, gr.start + i).applyMatrix4(o.matrixWorld);
        let x = v.x,
          y = v.y,
          z = v.z;
        if (up === 'y') {
          const t = y;
          y = -z;
          z = t;
        }
        arr[i * 3] = x * sc;
        arr[i * 3 + 1] = y * sc;
        arr[i * 3 + 2] = z * sc;
      }
      mb.raw(
        [col.r, col.g, col.b].map(c => Math.round(c * 1000) / 1000),
        op,
        arr
      );
    }
  });
  return mb.meshes();
}
async function runImport() {
  const f = pendingFile;
  if (!f) return;
  const ext = f.name.split('.').pop().toLowerCase();
  const mode = document.querySelector('input[name=imode]:checked').value;
  const name = $('#impName').value.trim() || f.name;
  const cat = $('#impCat').value;
  const sc = $('#impUnit') ? parseFloat($('#impUnit').value) : 1000;
  const upAx = $('#impUp') ? $('#impUp').value : 'y';
  $('#impdlg').hidden = true;
  busy('Читаю файл…');
  try {
    if (ext === 'ifc' || ext === 'ifczip') {
      const text = ext === 'ifczip' ? await unzipIFC(await readFile(f, false)) : await readFile(f, true);
      busy('Разбираю IFC…');
      const els = await parseIFC(text, (t, f) => busy('Разбираю IFC…', null, f, t));
      if (!els.length) throw new Error('В файле не нашлось элементов с геометрией, которую умеет читать импорт.');
      if (mode === 'project') {
        const all = els.filter(e => !e.void).flatMap(e => e.meshes);
        let mn = [Infinity, Infinity],
          mx = [-Infinity, -Infinity];
        for (const m of all)
          for (let i = 0; i < m.pos.length; i += 3) {
            mn[0] = Math.min(mn[0], m.pos[i]);
            mn[1] = Math.min(mn[1], m.pos[i + 1]);
            mx[0] = Math.max(mx[0], m.pos[i]);
            mx[1] = Math.max(mx[1], m.pos[i + 1]);
          }
        const cx = (mn[0] + mx[0]) / 2,
          cy = (mn[1] + mx[1]) / 2;
        const shift = Math.hypot(cx, cy) > 200000 ? P(-cx, -cy) : P(0, 0);
        const opts = { levels: !!($('#impLv') || {}).checked, native: !!($('#impNat') || {}).checked };
        pushUndo();
        const assets = [];
        const mkInst = el => {
          const a = assetGeomInfo({
            id: uid(),
            name: el.name || el.cls,
            cat: el.cat,
            tags: [],
            props: {},
            source: 'ifc',
            meshes: el.meshes,
            inCatalog: false,
            created: Date.now(),
            ifc: { cls: el.cls, guid: el.guid, type: el.type, level: el.level, psets: el.psets }
          });
          ASSETS.set(a.id, a);
          assets.push(a);
          ensureLayer(el.cat);
          entsPush({
            id: newId(),
            type: 'inst',
            asset: a.id,
            p: shift,
            rot: 0,
            z: 0,
            layer: el.cat,
            name: el.name || ''
          });
        };
        const res = ifcToProject(els, opts, shift, mkInst);
        dropBadEnts();
        busy('Сохраняю элементы…');
        await idb.putMany('assets', assets);
        changed();
        zoomExtents();
        if (is3D()) setTimeout(() => camTo('iso'), 80);
        const nat = res.walls + res.doors + res.windows + res.openings;
        log(
          `IFC: ${nat ? `стен ${res.walls}, дверей ${res.doors}, окон ${res.windows}${res.openings ? `, проёмов ${res.openings}` : ''} — элементами Контура; ` : ''}объектов ${res.meshes}${res.levels ? `; этажей ${res.levels}${res.newLevels ? ` (новых ${res.newLevels})` : ''}` : ''}${shift.x ? '; модель сдвинута к началу координат' : ''}`
        );
      } else {
        const mb = MB();
        for (const el of els) if (!el.void) for (const m of el.meshes) mb.raw(m.color, m.op, m.pos);
        const a = normalizeAsset({
          id: uid(),
          name,
          cat,
          tags: ['ifc'],
          props: {},
          source: 'ifc',
          meshes: mb.meshes(),
          inCatalog: true,
          created: Date.now()
        });
        a.thumb = makeThumb(a);
        await saveAsset(a);
        openCatalog(a.id);
        log(`«${name}» добавлен в каталог`);
      }
    } else {
      let root;
      if (ext === 'obj') {
        const t = await readFile(f, true);
        root = new THREE.OBJLoader().parse(t);
      } else {
        const buf = await readFile(f, false);
        root = await new Promise((res, rej) => {
          const l = new THREE.GLTFLoader();
          if (l.register)
            l.register(parser => {
              parser.loadTexture = () => Promise.resolve(new THREE.Texture());
              return { name: 'kontur_notex' };
            });
          const data = ext === 'gltf' ? new TextDecoder().decode(buf) : buf;
          l.parse(
            data,
            '',
            g => res(g.scene),
            err => rej(err)
          );
        });
      }
      const meshes = meshesFromObject(root, upAx, sc).filter(
        m => m.pos && m.pos.length >= 9 && m.pos.every(v => numSane(v))
      );
      if (!meshes.length)
        throw new Error('В файле нет полигональной геометрии (или координаты вне допустимых пределов).');
      const a = normalizeAsset({
        id: uid(),
        name,
        cat,
        tags: [ext],
        props: {},
        source: 'model',
        meshes,
        inCatalog: mode === 'catalog',
        created: Date.now()
      });
      a.thumb = makeThumb(a);
      await saveAsset(a);
      if (mode === 'catalog') {
        openCatalog(a.id);
        log(`«${name}» добавлен в каталог`);
      } else {
        a.inCatalog = true;
        await saveAsset(a);
        busy('');
        startCmd('insert', mkInsert(a.id));
        log(`«${name}» добавлен в каталог. Укажите точку вставки.`);
      }
    }
  } catch (err) {
    // the text of an exception of a parser («Offset is outside the bounds of the DataView») is not for the user
    const msg = err && err.message ? err.message : String(err);
    const raw =
      !msg ||
      /DataView|bounds|Cannot read|undefined|is not a function|is not defined|Unexpected|JSON|\[object/i.test(msg);
    log('Импорт не удался: ' + (raw ? `файл повреждён или не поддерживается (${ext.toUpperCase()})` : msg), true);
  }
  busy('');
  cin.focus({ preventScroll: true });
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initImport() {
  $('#fileIn').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (f) openImport(f);
  });
}
