/**
 * io/files.js
 *
 * Export/import of the project and catalogue as JSON.
 */
import { assetSanitize } from '../../core/doc-sanitize.js';
import { S } from '../../core/document.js';
import { fileMarkSaved } from '../../core/history.js';
import { catalogItems } from '../../ui/catalog.js';
import { ASSETS, vaultFileOn } from '../catalog/index.js';
import { log } from '../uikit/index.js';
import { busy } from './import.js';
import { saveAsk, saveSnapshot } from './save-contents.js';

/* files: export / open */
function b64(arr) {
  const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s) {
  const b = atob(s);
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Float32Array(u.buffer, 0, u.length >> 2);
}
export const packAsset = a =>
  a.meshes ? { ...a, meshes: a.meshes.map(m => ({ color: m.color, op: m.op, pos: b64(m.pos), tag: m.tag })) } : a;
/** A model from a file (meshes as base64) → model in memory; checked by assetSanitize first: null when it is unusable. */
export function unpackAsset(a0) {
  const a = assetSanitize(a0);
  if (!a) return null;
  return a.meshes
    ? {
        ...a,
        meshes: a.meshes.map(m => ({
          color: m.color,
          op: m.op,
          pos: typeof m.pos === 'string' ? unb64(m.pos) : new Float32Array(0),
          tag: m.tag
        }))
      }
    : a;
}
/** Mutable state of this module that other modules read or change. */
export const filesState = {
  downloads: null
};
/**
 * Saves `obj` as a JSON file: through the host's downloads (claude.ai) or, outside it, through a normal browser download
 * (<a download>). Returns true only when the file was really handed over for saving.
 */
export async function saveFile(name, obj) {
  busy('Готовлю файл…');
  let data;
  try {
    data = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  } catch (e) {
    busy('');
    log('Не удалось подготовить файл' + (e && e.message ? ': ' + e.message : ''), true);
    return false;
  }
  busy('');
  if (!filesState.downloads) {
    try {
      const u = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = u;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      log(`Сохранено: ${name} (${Math.max(1, Math.round(data.size / 1024))} КБ)`);
      return true;
    } catch (e) {
      log('Сохранение файлов недоступно в этом окне', true);
      return false;
    }
  }
  try {
    await filesState.downloads.save({ filename: name, data });
    log('Файл передан на сохранение: ' + name);
    return true;
  } catch (e) {
    if (e && e.code === 'declined') log('Сохранение отменено');
    else log('Не удалось сохранить файл' + (e && e.message ? ': ' + e.message : ''), true);
    return false;
  }
}
export async function exportProject(opt) {
  // JSON is an open exchange format: a project under a password is saved only as an encrypted «.kontur»
  if (vaultFileOn()) {
    log(
      'Проект защищён паролем: сохраните его как «.kontur» — он шифруется. JSON — открытый формат, его можно выгрузить, сняв пароль в «Файл → Защита паролем…»',
      true
    );
    return;
  }
  // what goes into the file beyond the plan, and «Без служебных данных» (SEC-13); tests pass opt to skip the question
  const ask = opt || (await saveAsk('Экспорт проекта в JSON', false));
  if (!ask) return log('Экспорт отменён');
  const ids = new Set(S.ents.filter(e => e.type === 'inst').map(e => e.asset));
  if (!ask.lean) for (const e of S.ents) for (const f of (e.meta && e.meta.files) || []) ids.add(f.id);
  const assets = [...ids]
    .map(id => ASSETS.get(id))
    .filter(a => a && !a.builtin)
    .map(packAsset);
  const done = await saveFile('kontur-project.json', {
    format: 'kontur-project',
    version: 2,
    project: JSON.parse(saveSnapshot(ask.lean)),
    assets
  });
  if (done) fileMarkSaved();
  return done;
}
export function exportCatalog() {
  const assets = catalogItems()
    .filter(a => !a.builtin)
    .map(packAsset);
  if (!assets.length) {
    log('В каталоге нет своих объектов: встроенные не выгружаются', true);
    return;
  }
  saveFile('kontur-catalog.json', { format: 'kontur-catalog', version: 2, assets });
}
