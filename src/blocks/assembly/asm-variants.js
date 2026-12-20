/**
 * blocks/assembly/asm-variants
 *
 * The variants «auto / manual» of a system (decision of the owner, 2026-12-18): the project keeps both the auto route of a system (the elements a generator
 * lays: sewer pipes with gen: 'sewer') and its manual assembly (the elements «asm» of the systems of this variant); one of them is active — it lives in the
 * document as usual, the other is kept aside in S.x.asmVar and takes no part in anything (plan, 3D, checks, specification). asmVariantSet switches them by
 * one undo step. While the manual variant is active the generators do not lay the route (asmAutoBlock) and never touch the assembly.
 *
 *   S.x.asmVar = { '<level id>': { '<key>': { on: 'auto' | 'man', off: [elements of the variant that is not active] } } }
 *
 * The key of a variant is the system as the generators know it ('k' — sewer, 'water' …). Which elements are the auto route of a key is told by the
 * discipline (asmVariantKind); the manual ones are the assemblies whose system record names the key in `var`.
 */
import { S, uiHooks } from '../../core/document.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, entsSet, newId, selSet } from '../../core/model-api.js';
import { asmSys } from './asm-ports.js';

/** The kinds of variants: key → { n, auto }. */
const ASM_VARS = new Map();
/**
 * Registers a system that has the two variants.
 * @param {string} key  the key of the variant ('k' — sewer)
 * @param {{n:string, auto:(e:object)=>boolean}} o  n — the name for the messages («Канализация»); auto — whether the element e is a part of the auto route
 */
export function asmVariantKind(key, o) {
  ASM_VARS.set(key, { key, ...o });
}
/** The keys of the registered variants. */
export const asmVariantKinds = () => [...ASM_VARS.keys()];
/** The id of the current level as the key of the store. */
const asmLvKey = () => String(S.x && S.x.lv && S.x.lv.cur != null ? S.x.lv.cur : 0);
/** The record of the variant key of the current level (or null); make — create it when missing. */
function asmVarRec(key, make) {
  const x = S.x || {};
  let all = x.asmVar;
  if (!all) {
    if (!make) return null;
    all = S.x.asmVar = {};
  }
  const lv = asmLvKey();
  if (!all[lv]) {
    if (!make) return null;
    all[lv] = {};
  }
  if (!all[lv][key]) {
    if (!make) return null;
    all[lv][key] = { on: 'auto', off: [] };
  }
  return all[lv][key];
}
/** Whether the element e belongs to the variant which ('auto' | 'man') of the key. */
function asmVarHas(key, which, e) {
  if (which === 'man') return e.type === 'asm' && (asmSys(e.sys) || {}).var === key;
  const K = ASM_VARS.get(key);
  return !!K && !!K.auto(e);
}
/** The active variant of the key on the current level: 'auto' (the default, a project without the record) or 'man'. */
export function asmVariantOf(key) {
  const r = asmVarRec(key, false);
  return r && r.on === 'man' ? 'man' : 'auto';
}
/** The state of the variants of the key on the current level: { on, auto (elements of the auto route), man (assemblies), kept (elements kept aside) }. */
export function asmVariantInfo(key) {
  const r = asmVarRec(key, false),
    on = asmVariantOf(key);
  const live = w => S.ents.filter(e => asmVarHas(key, w, e)).length,
    off = r ? r.off.length : 0;
  return { on, auto: on === 'auto' ? live('auto') : off, man: on === 'man' ? live('man') : off, kept: off };
}
/**
 * Makes the variant which ('auto' | 'man') of the key active on the current level, by one undo step: the elements of the variant that was active leave the
 * document and are kept aside, the kept elements of the other come back (with their ids). A manual variant may be switched on before anything is assembled.
 * o.make() — builds the elements of the new variant from the active one while it is still in the document (they are added in the same undo step).
 * @returns {{ok:boolean, on:string, out:number, back:number, same?:boolean, msg?:string}} out — how many elements were put aside, back — how many came back
 */
export function asmVariantSet(key, which, o = {}) {
  if (!ASM_VARS.has(key)) return { ok: false, on: 'auto', out: 0, back: 0, msg: `У системы «${key}» нет вариантов` };
  if (which !== 'auto' && which !== 'man')
    return { ok: false, on: asmVariantOf(key), out: 0, back: 0, msg: 'Вариант: auto или man' };
  const cur = asmVariantOf(key);
  if (cur === which) return { ok: true, on: cur, out: 0, back: 0, same: true };
  pushUndo();
  // the elements of the new variant made from the active one (the auto route opened in the MEP mode becomes an assembly) join the document in the same step
  const made = o.make ? o.make() || [] : [];
  const r = asmVarRec(key, true);
  const out = S.ents.filter(e => asmVarHas(key, cur, e));
  const gone = new Set(out.map(e => e.id));
  const back = r.off || [];
  entsSet(S.ents.filter(e => !gone.has(e.id)));
  if (back.length) entsPush(...back);
  for (const e of made) {
    if (e.id == null) e.id = newId();
    entsPush(e);
  }
  r.off = out;
  r.on = which;
  selSet([...S.sel].filter(id => !gone.has(id)));
  changed();
  return { ok: true, on: which, out: out.length, back: back.length };
}
/**
 * For a generator of the auto route of the key: the reason it must not lay the route now ('' — it may). While the manual variant is active the route is
 * assembled by hand and the generator does nothing.
 * @param {string} key the key of the variants
 * @param {{convert?: boolean}} [o] convert — the call comes from the MEP mode itself (the auto route is laid again before it is opened)
 * @returns {string}
 */
export function asmAutoBlock(key, o = {}) {
  // the MEP mode (blocks/mep) is a manual one: no generator runs while it is on — except the one the mode itself asks for, to lay the auto
  // route again of the series of the assembly before it is opened (o.convert)
  const mep = !o.convert && uiHooks.mepOn ? uiHooks.mepOn() : '';
  if (mep) return mep;
  if (asmVariantOf(key) !== 'man') return '';
  const K = ASM_VARS.get(key);
  return `${K ? K.n : 'Система'}: активен ручной вариант (сборка) — автотрасса не строится. Переключите вариант на автоматический, чтобы развести заново`;
}
