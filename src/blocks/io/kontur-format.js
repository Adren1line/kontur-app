/**
 * io/kontur-format.js
 *
 * Native .kontur file: chunked binary container with optional deflate.
 */
import { S, documentState, hideReset } from '../../core/document.js';
import { cv } from '../../core/env.js';
import { plural } from '../../core/geom.js';
import { changed, fileMarkSaved, fileUnsaved, pushUndo, restore } from '../../core/history.js';
import { xInit } from '../../core/model-api.js';
import { docShapeError } from '../../core/sanity.js';
import { openCatalog } from '../../ui/catalog.js';
import { vaultAsk } from '../../ui/vault-ui.js';
import { ASSETS, idb, vaultFileOn, vaultIsWrapped, vaultUnwrapFile, vaultWrapFile } from '../catalog/index.js';
import { log, openWindow } from '../uikit/index.js';
import { zoomExtents } from '../view2d/index.js';
import { projectAssetsIn, projectRemapAssets } from './asset-intake.js';
import { filesState, unpackAsset } from './files.js';
import { busy, readFile } from './import.js';
import { inflateLimited } from './inflate-limit.js';
import { saveAsk, saveSnapshot } from './save-contents.js';

/* native project file .kontur — own binary container (not zip/gzip: archivers do not open it)
   layout: 12-byte signature, u16 major, u16 minor, u32 flags, then chunks
     [u32 dataLength][4 ASCII type][u8 codec][u32 rawLength][data][u32 CRC32 of type..data]
   types: META (json), PROJ (json, the model), ASST (asset: u32 jsonLen + json + float32 mesh data), THMB (png), END_
   codec: 0 = stored, 1 = deflate-raw (browser CompressionStream); little-endian */
export const KON_SIG = [0x89, 0x4b, 0x4f, 0x4e, 0x54, 0x55, 0x52, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]; // \x89 K O N T U R \r \n \x1a \n \0
const KON_VER = [1, 0];
const KON_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function konCrc(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = KON_CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function konPipe(u8, stream) {
  const s = new Blob([u8]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const konCanZip = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
async function konDeflate(u8) {
  try {
    return konCanZip() ? await konPipe(u8, new CompressionStream('deflate-raw')) : null;
  } catch (e) {
    return null;
  }
}
/** A compressed chunk → its bytes, at most the declared raw length and 200 MB (inflateLimited). */
async function konInflate(u8, raw) {
  return inflateLimited(u8, raw);
}
const konTE = new TextEncoder(),
  konTD = new TextDecoder();
async function konChunk(type, raw, tryZip) {
  let data = raw,
    codec = 0;
  if (tryZip && raw.length > 256) {
    const z = await konDeflate(raw);
    if (z && z.length < raw.length) {
      data = z;
      codec = 1;
    }
  }
  const head = new Uint8Array(9);
  const dv = new DataView(head.buffer);
  for (let i = 0; i < 4; i++) head[i] = type.charCodeAt(i);
  head[4] = codec;
  dv.setUint32(5, raw.length, true);
  const body = new Uint8Array(9 + data.length);
  body.set(head, 0);
  body.set(data, 9);
  const out = new Uint8Array(4 + body.length + 4);
  const o = new DataView(out.buffer);
  o.setUint32(0, data.length, true);
  out.set(body, 4);
  o.setUint32(4 + body.length, konCrc(body), true);
  return out;
}
function konAssetBytes(a) {
  const meshes = (a.meshes || []).map(m => ({ color: m.color, op: m.op, tag: m.tag, n: m.pos.length }));
  const meta = konTE.encode(JSON.stringify({ ...a, meshes }));
  const floats = (a.meshes || []).reduce((s, m) => s + m.pos.length, 0);
  const out = new Uint8Array(4 + meta.length + floats * 4);
  new DataView(out.buffer).setUint32(0, meta.length, true);
  out.set(meta, 4);
  let off = 4 + meta.length;
  for (const m of a.meshes || []) {
    const b = new Uint8Array(m.pos.buffer, m.pos.byteOffset, m.pos.byteLength);
    out.set(b, off);
    off += b.length;
  }
  return out;
}
function konAssetParse(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint32(0, true);
  const a = JSON.parse(konTD.decode(u8.subarray(4, 4 + n)));
  let off = 4 + n;
  a.meshes = (Array.isArray(a.meshes) ? a.meshes : []).map(m => {
    const cnt = Math.max(0, Math.min(Math.floor(+m.n) || 0, Math.floor((u8.length - off) / 4)));
    const bytes = u8.slice(off, off + cnt * 4);
    off += cnt * 4;
    return { color: m.color, op: m.op, tag: m.tag, pos: new Float32Array(bytes.buffer) };
  });
  return a;
}
async function konThumb() {
  try {
    const c = document.createElement('canvas');
    const k = 320 / Math.max(cv.width, cv.height);
    c.width = Math.round(cv.width * k);
    c.height = Math.round(cv.height * k);
    c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return b ? new Uint8Array(await b.arrayBuffer()) : null;
  } catch (e) {
    return null;
  }
}
export async function konBuild(opt = {}) {
  const ids = new Set(S.ents.filter(e => e.type === 'inst').map(e => e.asset));
  if (!opt.lean) for (const e of S.ents) for (const f of (e.meta && e.meta.files) || []) ids.add(f.id);
  const assets = [...ids].map(id => ASSETS.get(id)).filter(a => a && !a.builtin);
  const now = new Date().toISOString();
  xInit();
  S.x.created = S.x.created || now;
  const meta = {
    app: 'Контур',
    format: 'kontur',
    schema: 1,
    saved: now,
    created: S.x.created,
    units: 'mm',
    up: 'Z',
    entities: S.ents.length,
    assets: assets.length,
    title: (typeof projTitle === 'function' ? projTitle() : '') || ''
  };
  const parts = [konSigHead()];
  parts.push(await konChunk('META', konTE.encode(JSON.stringify(meta)), false));
  parts.push(await konChunk('PROJ', konTE.encode(saveSnapshot(opt.lean)), true));
  for (const a of assets) parts.push(await konChunk('ASST', konAssetBytes(a), true));
  const th = await konThumb();
  if (th) parts.push(await konChunk('THMB', th, false));
  parts.push(await konChunk('END_', new Uint8Array(0), false));
  return new Blob(parts, { type: 'application/octet-stream' });
}
function konSigHead() {
  const h = new Uint8Array(20);
  h.set(KON_SIG, 0);
  const dv = new DataView(h.buffer);
  dv.setUint16(12, KON_VER[0], true);
  dv.setUint16(14, KON_VER[1], true);
  dv.setUint32(16, 0, true);
  return h;
}
export async function konRead(buf) {
  const u8 = new Uint8Array(buf);
  if (u8.length < 20 || KON_SIG.some((b, i) => u8[i] !== b)) throw new Error('Это не файл проекта Контура (.kontur)');
  const dv = new DataView(buf);
  const major = dv.getUint16(12, true);
  if (major > KON_VER[0])
    throw new Error(
      `Файл создан более новой версией Контура (формат ${major}.${dv.getUint16(14, true)}) — обновите программу`
    );
  let p = 20;
  const out = { meta: null, proj: null, assets: [], thumb: null };
  while (p + 4 <= u8.length) {
    const len = dv.getUint32(p, true);
    if (p + 4 + 9 + len + 4 > u8.length) throw new Error('Файл повреждён или обрезан');
    const body = u8.subarray(p + 4, p + 4 + 9 + len);
    const crc = dv.getUint32(p + 4 + 9 + len, true);
    if (konCrc(body) !== crc) throw new Error('Файл повреждён: не сходится контрольная сумма');
    const type = String.fromCharCode(...body.subarray(0, 4)),
      codec = body[4],
      raw = new DataView(body.buffer, body.byteOffset).getUint32(5, true);
    let data = body.subarray(9);
    if (codec === 1) data = await konInflate(data, raw);
    else if (codec !== 0) throw new Error('Неизвестное сжатие в файле');
    if (data.length !== raw) throw new Error('Файл повреждён: размер данных');
    if (type === 'META') out.meta = JSON.parse(konTD.decode(data));
    else if (type === 'PROJ') out.proj = konTD.decode(data);
    else if (type === 'ASST') out.assets.push(konAssetParse(data));
    else if (type === 'THMB') out.thumb = data;
    else if (type === 'END_') break;
    p += 4 + 9 + len + 4;
  }
  if (!out.proj) throw new Error('В файле нет модели проекта');
  return out;
}
// inside claude.ai only allow-listed extensions can be saved: there the file gets «.kontur.txt» (same bytes; Контур opens it either way).
// Outside claude.ai (own hosting, desktop wrapper, local file) the browser saves a real «.kontur».
/**
 * Before a project is replaced (new, open, example): when there are changes not saved to a file asks «Сохранить / Не сохранять / Отмена» in the program's own
 * window. Resolves true when the project may be replaced (nothing unsaved, «Не сохранять», or «Сохранить» and the file was really saved), false on «Отмена».
 */
export async function askUnsaved() {
  if (!fileUnsaved()) return true;
  const v = await new Promise(res => {
    let fin = false;
    const done = x => {
      if (fin) return;
      fin = true;
      res(x);
      w.close();
    };
    const w = openWindow({
      id: 'unsavedask',
      title: 'Проект не сохранён в файл',
      size: 's',
      over: true,
      onClose: () => done('cancel'),
      body: '<div class="vub"><div class="vum">Проект не сохранён в файл. Автосохранение держит копию только в этом браузере: она пропадёт при очистке браузера или в другом окне. Сохранить проект в файл перед тем, как заменить его?</div></div>',
      footer: [
        { n: 'Сохранить', id: 'unsSave', pri: true, a: () => done('save') },
        { n: 'Не сохранять', id: 'unsDrop', danger: true, a: () => done('drop') },
        { n: 'Отмена', id: 'unsCancel', a: () => done('cancel') }
      ]
    });
  });
  if (v === 'drop') return true;
  if (v === 'save') {
    await saveKontur();
    return !fileUnsaved();
  }
  return false;
}
/** Saves the project to a «.kontur» file (asks what goes into it unless `opt` is given); marks the project as saved to a file when the file is handed over. */
export async function saveKontur(opt) {
  // what goes into the file beyond the plan, and «Без служебных данных» (SEC-13); tests pass opt to skip the question
  const ask = opt || (await saveAsk('Сохранить проект', vaultFileOn()));
  if (!ask) return log('Сохранение отменено');
  busy('Собираю файл .kontur…');
  let blob;
  try {
    blob = await konBuild(ask);
  } catch (e) {
    busy('');
    log('Не удалось собрать файл: ' + ((e && e.message) || e), true);
    return;
  }
  const enc = vaultFileOn();
  if (enc) {
    try {
      blob = new Blob([await vaultWrapFile(new Uint8Array(await blob.arrayBuffer()))], {
        type: 'application/octet-stream'
      });
    } catch (e) {
      busy('');
      log('Не удалось зашифровать файл: ' + ((e && e.message) || e), true);
      return;
    }
  }
  busy('');
  const base = (projTitle() || 'проект').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'проект',
    kb = Math.max(1, Math.round(blob.size / 1024));
  if (!filesState.downloads) {
    try {
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = base + '.kontur';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      fileMarkSaved();
      log(`Сохранено: ${base}.kontur (${kb} КБ)${enc ? ', зашифрован паролем проекта' : ''}`);
    } catch (e) {
      log('Сохранение файлов недоступно в этом окне', true);
    }
    return;
  }
  const name = base + '.kontur.txt';
  try {
    await filesState.downloads.save({ filename: name, data: blob });
    fileMarkSaved();
    log(
      `Файл передан на сохранение: ${name} (${kb} КБ)${enc ? ', зашифрован паролем проекта' : ''}. В claude.ai нельзя сохранить расширение .kontur — можно убрать «.txt» в имени файла; Контур открывает оба варианта.`
    );
  } catch (e) {
    if (e && e.code === 'declined') log('Сохранение отменено');
    else log('Не удалось сохранить: ' + ((e && e.message) || e), true);
  }
}
export async function openKontur(f) {
  busy('Открываю .kontur…');
  try {
    let buf = await readFile(f, false);
    if (vaultIsWrapped(new Uint8Array(buf))) {
      busy('');
      const u = await vaultUnwrapFile(new Uint8Array(buf), vaultAsk);
      if (!u) {
        log('Открытие отменено');
        return;
      }
      busy('Открываю .kontur…');
      buf = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    }
    const o = await konRead(buf);
    if (!o || typeof o !== 'object') throw new Error('Файл .kontur пуст или повреждён');
    const bad = projectTextError(o.proj);
    if (bad) throw new Error(bad);
    // models of a project file are models of that project only (SEC-9)
    const pin = projectAssetsIn(checkAssets(o.assets || [], false), ASSETS);
    busy('');
    if (!(await askUnsaved())) return log('Открытие отменено');
    busy('Открываю .kontur…');
    openProjectText(
      Object.keys(pin.remap).length ? JSON.stringify(projectRemapAssets(JSON.parse(o.proj), pin.remap)) : o.proj
    );
    for (const a of pin.assets) ASSETS.set(a.id, a);
    if (pin.assets.length) await idb.putMany('assets', pin.assets);
    changed();
    fileMarkSaved();
    zoomExtents();
    log(
      `Проект открыт: ${S.ents.length} ${plural(S.ents.length, 'объект', 'объекта', 'объектов')}${o.meta && o.meta.saved ? ' · сохранён ' + new Date(o.meta.saved).toLocaleString('ru-RU') : ''}`
    );
  } catch (e) {
    log('Не удалось открыть: ' + (e.message || e), true);
  }
  busy('');
}

function projTitle() {
  return (S.x && S.x.title) || ((document.querySelector('.file b') || {}).textContent || '').trim() || 'проект';
}
/** Why a project text cannot be opened (a message) or null: not JSON, wrong form (ents is not an array, an element without id/type…). */
function projectTextError(js) {
  if (typeof js !== 'string') return 'В файле нет данных проекта';
  let o;
  try {
    o = JSON.parse(js);
  } catch (_) {
    return 'Данные проекта в файле повреждены (это не JSON)';
  }
  return docShapeError(o);
}
/** Replaces the document by a project text as one undo step; if the text cannot be loaded the document stays as it was. */
function openProjectText(js) {
  pushUndo();
  try {
    hideReset();
    restore(js);
  } catch (err) {
    documentState.undoS.pop();
    throw err;
  }
}
/** Checks the assets of a file and unpacks them; throws a readable message for a broken one (nothing is stored before the check). */
function checkAssets(list, packed = true) {
  if (!Array.isArray(list)) throw new Error('Неверный файл: «assets» должен быть списком');
  return list.map((a, i) => {
    if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Error(`Неверный файл: актив №${i + 1} — не объект`);
    if (typeof a.id !== 'string' || !a.id) throw new Error(`Неверный файл: у актива №${i + 1} нет идентификатора`);
    if (
      a.meshes != null &&
      (!Array.isArray(a.meshes) || a.meshes.some(m => !m || typeof m.pos !== (packed ? 'string' : 'object')))
    )
      throw new Error(`Неверный файл: актив «${a.name || a.id}» — повреждена геометрия`);
    try {
      return packed ? unpackAsset(a) : a;
    } catch (_) {
      throw new Error(`Неверный файл: актив «${a.name || a.id}» — повреждена геометрия`);
    }
  });
}
export async function openJson(f) {
  busy('Читаю файл…');
  try {
    let o;
    try {
      o = JSON.parse(await readFile(f, true));
    } catch (_) {
      throw new Error('Файл не читается: это не JSON');
    }
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Это не файл проекта или каталога Контура');
    if (o.format === 'kontur-project') {
      if (!o.project || typeof o.project !== 'object') throw new Error('В файле нет данных проекта');
      // models of a project file are models of that project only (SEC-9)
      const pin = projectAssetsIn(checkAssets(o.assets || []), ASSETS);
      const js = JSON.stringify(projectRemapAssets(o.project, pin.remap));
      const bad = projectTextError(js);
      if (bad) throw new Error(bad);
      busy('');
      if (!(await askUnsaved())) return log('Открытие отменено');
      busy('Читаю файл…');
      openProjectText(js);
      for (const a of pin.assets) ASSETS.set(a.id, a);
      await idb.putMany('assets', pin.assets);
      changed();
      fileMarkSaved();
      zoomExtents();
      log(`Проект открыт: ${S.ents.length} ${plural(S.ents.length, 'объект', 'объекта', 'объектов')}`);
    } else if (o.format === 'kontur-catalog') {
      // a catalogue file adds to the catalogue, never over a built-in model (SEC-9)
      const assets = checkAssets(o.assets || []).filter(a => !(ASSETS.get(a.id) || {}).builtin);
      assets.forEach(a => (a.inCatalog = true));
      for (const a of assets) ASSETS.set(a.id, a);
      await idb.putMany('assets', assets);
      openCatalog();
      log(`В каталог добавлено: ${assets.length}`);
    } else throw new Error('Это не файл проекта или каталога Контура');
  } catch (e) {
    log('Не удалось открыть: ' + (e.message || e), true);
  }
  busy('');
}
