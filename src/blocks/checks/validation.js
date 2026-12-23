/**
 * docs/validation.js
 *
 * Model checks ("fool-proofing"): the framework that collects the issues for the Checks tab and the plan marks.
 *
 * The module schedules, collects and shows; it holds no rule of any element type. The rules are contributed by the blocks with
 * checkRule(id, { order, stage, run(ctx) }) (files checks-*.js of the blocks); the same id replaces the earlier rule. A rule is
 *  • a pass: `run(ctx)` looks over the model itself and puts its issues through ctx;
 *  • a sweep rule: `each(e, ctx)` is called for the elements whose type is in `types` (all elements without `types`), `visible: true`
 *    skips the hidden ones. The sweep rules with the same `sweep` key (the id when none) share ONE walk over S.ents, so their issues
 *    interleave element by element, and the sweep takes the place of its first rule; per element the rules run in `order`.
 * Rules run in the order of `order` (one list for all blocks; keep the numbers unique). `stage()` (optional) is a heavy preparation
 * that validateIdle runs in a task of its own before the checks (it keeps its answer for the document version).
 * An error in a rule is logged and does not stop the other rules.
 * ctx: add(e, lvl, msg, p, acts) puts the issue {id, lvl, msg, p} (p defaults to the first sample point of the element); acts — the buttons that
 * solve it: [{ l (the caption), t (the tip), run() (does it in one step of undo) }], shown in the list of the checks and in the properties (issueActs),
 * push(issue) puts a ready issue, listPt(e) the usual point of an element for the checklists ([level, text] pairs), memo(key, fn) computes a value once per run.
 * The issue list is not sorted or de-duplicated: it is the rules' output in the order of the rules.
 */
import { S, documentState, uiHooks, visible } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { P } from '../../core/geom.js';
import { afterAdd, afterChange } from '../../core/history.js';
import { renderIssues } from '../../ui/side-panel.js';
import { esc, log } from '../uikit/index.js';
import { dirty } from '../view2d/index.js';
import { networkViewState } from '../view3d/index.js';

/* ---------- rules ---------- */
const CHECK_RULES = [];
/**
 * Registers a rule of the checks (see the header). The same id replaces the earlier rule.
 * @param {string} id
 * @param {{order:number, stage?:()=>void, sweep?:string, types?:string[], visible?:boolean, run?:(ctx:object)=>void, each?:(e:object, ctx:object)=>void}} o
 */
export function checkRule(id, o) {
  const i = CHECK_RULES.findIndex(r => r.id === id);
  if (i >= 0) CHECK_RULES.splice(i, 1);
  CHECK_RULES.push({ id, ...o });
  CHECK_RULES.sort((a, b) => a.order - b.order);
}
function safely(f) {
  try {
    f();
  } catch (err) {
    console.error(err);
  }
}
/** One walk over the elements for the sweep rules of one key: per element the rules of its type, in the order of the rules. */
function sweep(rules, ctx) {
  const byType = new Map();
  const ofType = t => {
    if (!byType.has(t))
      byType.set(
        t,
        rules.filter(r => !r.types || r.types.includes(t))
      );
    return byType.get(t);
  };
  for (const e of S.ents) for (const r of ofType(e.type)) if (!r.visible || visible(e)) safely(() => r.each(e, ctx));
}

/* ---------- validation ("fool-proofing") ---------- */
let issCache = null,
  issVer = -1;
export function validate() {
  if (issVer === documentState.docVer && issCache) return issCache;
  const out = [];
  const memo = new Map();
  const ctx = {
    add: (e, lvl, msg, p, acts) =>
      out.push({ id: e.id, lvl, msg, p: p || samplePts(e)[0] || P(0, 0), ...(acts && acts.length ? { acts } : {}) }),
    push: i => out.push(i),
    listPt: e => e.p || (e.runs && e.runs[0].a) || (e.pts && e.pts[0]),
    memo: (k, fn) => {
      if (!memo.has(k)) memo.set(k, fn());
      return memo.get(k);
    }
  };
  const swept = new Set();
  for (const r of CHECK_RULES) {
    if (r.each) {
      const key = r.sweep || r.id;
      if (swept.has(key)) continue;
      swept.add(key);
      sweep(
        CHECK_RULES.filter(x => x.each && (x.sweep || x.id) === key),
        ctx
      );
    } else if (r.run) safely(() => r.run(ctx));
  }
  issCache = out;
  issVer = documentState.docVer;
  return out;
}
/* The checks of the whole project take 0.1–0.3 s on a big project, so they never run inside a frame or right in
   the edit: the plan, the panel and the properties show the last result, and the new one is computed once the
   user pauses (ISS_WAIT after the last change), then the marks and the panel are refreshed. validate() itself
   stays synchronous for the code that needs the answer now (the agent, the export, the tests). */
const ISS_WAIT = 300;
let issTimer = 0;
const issAfter = [];
/** The last computed list of issues, possibly one edit old; never computes. */
export function issuesNow() {
  return issCache || [];
}
/** True when the list matches the current document. */
export function issuesFresh() {
  return !!issCache && issVer === documentState.docVer;
}
/* The AR marks of the faults (blocks/view3d/flow-fx) read the last result through the hooks: the layers do not import each other. */
uiHooks.issuesNow = issuesNow;
uiHooks.issuesFresh = issuesFresh;
uiHooks.validateSoon = (restart, then) => validateSoon(restart, then);
/** Asks for the checks once the user pauses. restart = a new edit came: the wait starts again. */
export function validateSoon(restart, then) {
  if (then) issAfter.push(then);
  if (issTimer && !restart) return;
  clearTimeout(issTimer);
  issTimer = setTimeout(() => validateIdle(0), ISS_WAIT);
}
/* The heaviest parts are computed in tasks of their own before the checks (each keeps its answer for the document
   version): the page answers between them, and the longest pause is about the longest part, not their sum. An edit
   in between restarts the wait (validateSoon from changed()). */
function validateIdle(stage = 0) {
  issTimer = 0;
  const v0 = documentState.docVer;
  const stages = CHECK_RULES.filter(r => r.stage);
  if (stage < stages.length) {
    safely(stages[stage].stage);
    issTimer = setTimeout(() => (documentState.docVer === v0 ? validateIdle(stage + 1) : validateSoon(true)), 0);
    return;
  }
  const was = issCache;
  validate();
  for (const f of issAfter.splice(0)) f();
  if (was !== issCache) {
    renderIssues();
    if (networkViewState.showIss) dirty();
  }
}
function issuesFor(e) {
  if (!issuesFresh()) validateSoon(false);
  return issuesNow().filter(i => i.id === e.id);
}
export function issuesPanel(e) {
  const L = issuesFor(e);
  if (!L.length) return '';
  return `<div class="iss">${L.map(i => `<div class="${i.lvl}"><b>${i.lvl === 'bad' ? 'Ошибка' : i.lvl === 'warn' ? 'Внимание' : 'Подсказка'}</b> ${esc(i.msg)}${issueActs(i)}</div>`).join('')}</div>`;
}
/**
 * The buttons of an issue for the list of the checks and the properties: a click runs the action of the issue (the listener below).
 * @param {{id:number,msg:string,acts?:{l:string,t?:string}[]}} i issue
 * @returns {string} HTML; '' — no actions
 */
export function issueActs(i) {
  if (!i.acts || !i.acts.length) return '';
  const n = issuesNow().indexOf(i);
  if (n < 0) return '';
  return `<span class="issacts">${i.acts.map((a, k) => `<button class="btn" data-issact="${esc(n)}:${esc(k)}" title="${esc(a.t || '')}">${esc(a.l)}</button>`).join('')}</span>`;
}
/**
 * Runs the action k of the issue n of the last list. When the model has changed since, the same issue is looked up in the new list — nothing is done if it
 * is gone or its action is another one.
 * @param {number} n
 * @param {number} k
 * @returns {boolean} done
 */
function issueActRun(n, k) {
  let i = issuesNow()[n];
  if (!i || !i.acts || !i.acts[k]) return false;
  const l = i.acts[k].l;
  if (!issuesFresh()) i = validate().find(q => q.id === i.id && q.msg === i.msg);
  const a = i && (i.acts || []).find(q => q.l === l);
  if (!a) {
    log('Модель изменилась: замечания обновлены, выберите действие ещё раз', true);
    renderIssues();
    return false;
  }
  a.run();
  return true;
}
if (document.addEventListener)
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('[data-issact]');
    if (!b) return;
    ev.stopPropagation();
    issueActRun(...b.dataset.issact.split(':').map(Number));
  });

function xAfterAdd(e) {
  issVer = -1;
  validateSoon(true, () => {
    const L = issuesNow().filter(i => i.id === e.id && i.lvl !== 'info');
    for (const i of L) log('⚠ ' + i.msg, i.lvl === 'bad');
  });
}

afterChange(() => validateSoon(true), 30);
afterAdd(xAfterAdd);
