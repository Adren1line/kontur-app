import { AG, agAskJSON } from './model.js';
import { agAccept, agApply, agReject, agRunEnts } from './ops.js';
import { agSummary } from './summary.js';
import { validate } from '../blocks/checks/validation.js';
import { FIXK } from '../blocks/plumbing/fixtures.js';
import { DEVK } from '../blocks/routing/engineering-data.js';
import { S, documentState } from '../core/document.js';
import { changed, pushUndo } from '../core/history.js';
import { entsSet, xInit } from '../core/model-api.js';

/**
 * agent/flow.js
 *
 * Two agents and the order of their work.
 * - Constructor: understands the task (shows its understanding and questions) → after «Верно, строить» builds the
 *   plan as operations on the proposal layer → hands it to the checker.
 * - Checker: read-only; compares the result with the task, the standards and the program's checks; returns notes and,
 *   when the constructor may work, fixes for it (up to 3 rounds).
 * Paid → both agents; not paid → only the checker (AG.paid; until payments exist it is always on).
 * Runs and notes are kept in the project (S.x.agRuns).
 */










/** The user's standards (ТЗ, defaults the agents follow when the source does not say otherwise). */
const AG_STD = `Нормы по умолчанию (если источник не говорит иначе):
- Перегородки ГКЛ 100 или 120 мм (120 — фактически 125: профиль 75 + 2×ГКЛ 12,5 с каждой стороны), газоблок 100 или 150 мм.
- Внутренние стены толще 150 мм — конструкции из ГКЛ (kind "gkl").
- Двери: высота 2100 мм. Окна: подоконник 900–1000 мм, высота 1600–1800 мм.
- Проёмы (двери, окна) ставь только по источнику (чертежу/ТЗ); не выдумывай их.
- Высота потолка 2700 мм.
- Всё, что принято без источника, помечай src:"assumed" и пиши why.
Климат (вентиляция и кондиционирование), если задание о нём:
- Воздухообмен: жилые — 60 м³/ч на человека (не менее 3 м³/ч·м²), кухня 120 вытяжка, ванная/с.у. 100, туалет 50, гардеробная 1 обмен/ч; баланс притока и вытяжки ±15 %; переток через подрез дверей.
- Приточно-вытяжная установка с рекуператором (dev kind "vunit") — в техпомещении/гардеробной, у фасада; притоки в жилые, вытяжки из санузлов, кухни, гардеробной; кухонный зонт — отдельно.
- Воздуховоды по коридорам и над санузлами, под потолком (ось по умолчанию потолок −150); от установки магистраль, ответвления к решёткам тройником (конец ответвления на линии магистрали). Скорости: магистраль ≤ 4, ответвления ≤ 2,5, в спальни ≤ 2 м/с. После трасс — операция sizeducts (подбор сечений), до неё — airflows (расходы по нормам на решётки).
- Решётки подачи — в потолке, равномерно, не над кроватью; вытяжные — у душа/унитаза, над плитой; шум ≤ 30 дБ(А) в жилых.
- Кондиционеры: нагрузка ≈ 80–120 Вт/м² (больше при большом остеклении на юг/запад), блок ≥ нагрузка +10 %; канальные (kind "duct") — над коридором/санузлом с люком, раздача в комнаты; наружный блок — фасад/кровля.
- Не допускай коллизий: воздуховоды не пересекают друг друга на одной высоте (разноси по высоте ≥ сечение + 50 мм), не проходят через несущие стены без необходимости, укладываются в запотолочное пространство.`;

const AG_OPS0 = `Операции (мм, точки [x,y]; у каждой создающей операции src: "dwg"|"img"|"tz"|"text"|"assumed", why — коротко, conf: "high"|"mid"|"low"):
- {op:"wall", ref?, a:[x,y], b:[x,y], th?, h?, kind?:"gkl"|"gas"|"ext"|"load"}
- {op:"door", wall:<ref|id>, at?:<мм от начала стены до центра>, p?:[x,y], w, h?:2100, swing?:"in"|"out"|"left"|"right"}
- {op:"window", wall, at?|p?, w, h?:1700, sill?:950}
- {op:"opening", wall, at?|p?, w, h?:2100}   — проём без полотна
- {op:"room", ref?, name, p:[x,y]}           — помещение по точке внутри замкнутого контура
- {op:"ceil", h}
- {op:"fix", kind:"wc"|"sink"|"bath"|"shower"|"washer"…, p, rot?}
- {op:"dev", kind, p, rot?, z?, group?}      — электроустановочное устройство
- {op:"set", id, props:{…}}, {op:"move", id, dx, dy}, {op:"delete", id}
Климат:
- {op:"vsys", id:"П1", name, kind:"Приток"|"Вытяжка"|"Кондиционирование"} — система (П1 и В1 уже есть)
- {op:"dev", kind:"vgrille"|"vdiff"|"vwall"|"vvalve"|"vunit"|"vfan", p, sys:"П1", flow?, size?:"300x150"|"160"} — решётки, диффузоры, установка
- {op:"duct", sys, pts:[[x,y],…], sec:"160"|"200x100", z?, flow?, ins?, from?, to?} — воздуховод (концы у решёток привязываются сами)
- {op:"ac", kind:"split"|"duct"|"cassette", cap:2.5|3.5|5|7, p, rot?}
- {op:"airflows"} — расходы решёток по нормам помещений; {op:"sizeducts"} — пересчитать сеть и подобрать сечения; {op:"unclash"} — развести пересекающиеся воздуховоды по высоте
ref — твоё имя объекта ("w1"), на него можно ссылаться в следующих операциях. Стены соединяй точно в точках (одинаковые координаты концов).`;

/** Operations + the kinds of fixtures and devices this program knows (the model must use these keys). */
function AG_OPS() {
  const k = o =>
    Object.keys(o)
      .map(x => x + ' — ' + String((o[x] && o[x].n) || '').slice(0, 40))
      .join('; ');
  return AG_OPS0 + `\nПриборы (fix.kind): ${k(FIXK)}\nУстройства (dev.kind): ${k(DEVK)}`;
}
/** Runs of the project: { id, task, at, status:'review'|'accepted'|'rejected'|'checked', mode, und, notes, rounds }. */
export function agRuns() {
  xInit();
  if (!S.x.agRuns) S.x.agRuns = [];
  return S.x.agRuns;
}
export const agRun = id => agRuns().find(r => r.id === id);

/** Current state of the panel (one run at a time). */
export const AGS = { phase: 'idle', run: null, abort: null, msg: '', onChange: null };
function agSet(phase, msg) {
  AGS.phase = phase;
  AGS.msg = msg || '';
  if (AGS.onChange) AGS.onChange();
}
function agSig() {
  AGS.abort = typeof AbortController !== 'undefined' ? new AbortController() : null;
  return AGS.abort && AGS.abort.signal;
}
export function agStop() {
  if (AGS.abort) AGS.abort.abort();
  AGS.abort = null;
}

const agJ = v => JSON.stringify(v);

/** Plan pictures (PNG/JPG) of a run: kept in memory only, not in the project file. */
const AG_IMGS = new Map();
export const agImages = id => AG_IMGS.get(id) || [];
const agImgsOf = run => agImages(run.imgKey || run.id);
function agImgText(run) {
  const n = agImgsOf(run).length;
  if (!n) return '';
  return `
К заданию приложено изображений планировки: ${n} (PNG/JPG — скан, скриншот, фото или рисунок плана).
Как читать изображение:
- Размеры бери с чертежа: размерные цепочки, подписи, площади помещений. Масштаб выводи из размеров; сверяй сумму цепочки с габаритом.
- Если размеров нет — масштаб по типовым элементам (дверь 800–900, ванна 1700, унитаз ~400×650), такие размеры помечай conf:"low" и пиши why.
- Толстые залитые/штрихованные стены — несущие/наружные; тонкие — перегородки (по нормам выше).
- Разрывы в стенах с дугой — двери (сторона и направление по дуге); тонкие двойные/тройные линии в наружной стене — окна; разрыв без дуги — проём.
- Подписи и номера помещений — имена помещений. Сантехнику и мебель с плана переноси, если она нарисована.
- Начало координат — левый нижний угол наружного контура, X вправо, Y вверх. Объекты с изображения — src:"img".
- При нескольких изображениях: это варианты или листы одной квартиры — скажи, как ты их понял.`;
}

/** Step 1 — the constructor tells what it understood (nothing is built). */
export async function agUnderstand(task, opts = {}) {
  const imgs = (opts.images || []).filter(Boolean);
  if (!AG.paid) throw { code: 'not_paid', message: 'Построение доступно по подписке; доступна проверка проекта.' };
  const run = {
    id: 'r' + Date.now().toString(36),
    task: String(task || '').trim(),
    at: new Date().toISOString(),
    status: 'draft',
    edit: !!opts.edit,
    notes: [],
    rounds: 0
  };
  if (!run.task && imgs.length) run.task = 'Построить планировку по изображению';
  if (!run.task) throw { code: 'empty', message: 'Опишите задание или приложите изображение планировки' };
  if (imgs.length) {
    AG_IMGS.set(run.id, imgs);
    run.img = imgs.map(() => 'изображение'); // the number of plans only: file names are not kept in the project (SEC-13)
  }
  AGS.run = run;
  agSet('understanding', 'Разбираю задание…');
  const prompt = `Ты — агент-конструктор программы проектирования «Контур». Тебе дали задание; сначала покажи, как ты его понял — ничего не строй.
${AG_STD}

Текущий проект (кратко): ${agJ(agSummary({ detail: 'brief' }))}
Режим: ${run.edit ? 'правка готового проекта (можно менять существующие объекты)' : 'добавление новых объектов (существующие не трогать)'}.

Задание пользователя:
"""${run.task}"""
${agImgText(run)}

Верни JSON: {"summary":["что я понял, по пунктам, с размерами"], "assumptions":["что принимаю без источника"], "questions":["что неясно — не больше 5"], "scope":"что будет построено одной строкой"}.
Если задание не про проектирование в этой программе — верни {"offtopic":true}.`;
  try {
    const u = await agAskJSON(prompt, { what: 'understand', tier: 'default', signal: agSig(), images: agImgsOf(run) });
    if (u && u.offtopic) throw { code: 'offtopic', message: 'Задание не относится к проекту.' };
    run.und = {
      summary: agList(u && u.summary),
      assumptions: agList(u && u.assumptions),
      questions: agList(u && u.questions),
      scope: String((u && u.scope) || '')
    };
    agSet('confirm');
    return run;
  } catch (e) {
    agSet('idle');
    throw e;
  }
}
const agList = v => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 30) : v ? [String(v)] : []);

/** Step 2 — build after «Верно, строить» (corrections: the user's answers / changes to the understanding). */
export async function agBuild(corrections) {
  const run = AGS.run;
  if (!run || !run.und) throw { code: 'no_run', message: 'Сначала задание' };
  if (corrections) run.corr = (run.corr ? run.corr + '\n' : '') + String(corrections);
  agSet('building', 'Строю…');
  const prompt = `Ты — агент-конструктор программы «Контур». Построй проект по заданию в виде списка операций.
${AG_STD}

${AG_OPS()}

Текущий проект: ${agJ(agSummary())}
Режим: ${run.edit ? 'правка готового проекта — можно set/move/delete существующих объектов' : 'только новые объекты; существующие не трогать'}.

Задание:
"""${run.task}"""
${agImgText(run)}
Как ты его понял (подтверждено пользователем): ${agJ(run.und)}
${run.corr ? 'Уточнения пользователя (главнее твоего понимания):\n"""' + run.corr + '"""' : ''}

Верни JSON: {"ops":[…], "note":"одна строка — что построено"}.`;
  try {
    const r = await agAskJSON(prompt, { what: 'build', tier: 'default', signal: agSig(), images: agImgsOf(run) });
    const ops = Array.isArray(r) ? r : (r && r.ops) || [];
    const res = agApply(ops, { runId: run.id, allowForeign: run.edit });
    run.applied = { created: res.created.length, changed: res.changed.length, deleted: res.deleted.length };
    run.errors = res.errors.map(e => `#${e.i + 1} ${e.op && e.op.op}: ${e.msg}`);
    run.note = String((r && r.note) || '');
    if (!agRuns().includes(run)) agRuns().push(run);
    await agCheckLoop(run);
    run.status = 'review';
    agSet('review');
    return run;
  } catch (e) {
    agSet(run.applied ? 'review' : 'confirm');
    throw e;
  }
}

/** Issues of the program's checks for a set of ids (all when ids is null). */
function agIssues(ids) {
  const set = ids && new Set(ids);
  return validate()
    .filter(i => i.lvl !== 'info' && (!set || set.has(i.id)))
    .slice(0, 60)
    .map(i => ({ id: i.id, lvl: i.lvl, msg: i.msg }));
}

async function agCheck(run, mayFix) {
  const ids = run.id ? agRunEnts(run.id).map(e => e.id) : null;
  const prompt = `Ты — агент-проверяющий программы «Контур». Ты ничего не строишь сам: сверяешь проект с заданием, нормами и проверками программы.
${AG_STD}

Задание: """${run.task}"""
${agImgText(run)}
${run.und ? 'Как его понял конструктор: ' + agJ(run.und) : ''}
${run.corr ? 'Уточнения пользователя: """' + run.corr + '"""' : ''}
Проект: ${agJ(agSummary())}
${ids ? 'Объекты, созданные конструктором в этом прогоне (id): ' + agJ(ids) : ''}
Замечания встроенных проверок: ${agJ(agIssues(ids))}
${mayFix ? '\n' + AG_OPS() + '\nДля исправимых замечаний дай операции исправления (их выполнит конструктор).' : ''}

Верни JSON: {"verdict":"ok"|"fix"|"bad", "notes":[{"id":<id объекта или null>,"lvl":"bad"|"warn"|"info","msg":"что не так и как должно быть"}]${mayFix ? ', "ops":[…]' : ''}}.`;
  return agAskJSON(prompt, { what: 'check', tier: 'default', signal: agSig(), images: agImgsOf(run) });
}

async function agCheckLoop(run) {
  for (let round = 0; round < 3; round++) {
    agSet('checking', round ? `Проверка, круг ${round + 1}…` : 'Проверяю…');
    const c = (await agCheck(run, AG.paid)) || {};
    run.rounds = round + 1;
    run.notes = (Array.isArray(c.notes) ? c.notes : []).slice(0, 60).map(n => ({
      id: n && n.id != null ? n.id : null,
      lvl: ['bad', 'warn', 'info'].includes(n && n.lvl) ? n.lvl : 'warn',
      msg: String((n && n.msg) || '')
    }));
    run.verdict = c.verdict || (run.notes.some(n => n.lvl === 'bad') ? 'bad' : 'ok');
    const fix = AG.paid && Array.isArray(c.ops) && c.ops.length ? c.ops : null;
    if (!fix || run.verdict === 'ok') return;
    agSet('building', 'Исправляю по замечаниям…');
    const res = agApply(fix, { runId: run.id, allowForeign: run.edit });
    run.fixed = (run.fixed || 0) + res.created.length + res.changed.length + res.deleted.length;
    if (res.errors.length)
      run.errors = (run.errors || []).concat(res.errors.map(e => `исправление #${e.i + 1}: ${e.msg}`));
  }
}

/** Checker only (works without the subscription): the whole project against a task or just the standards. */
export async function agCheckProject(task, images) {
  const imgs = (images || []).filter(Boolean);
  const run = {
    id: '',
    task: String(
      task ||
        (imgs.length
          ? 'Сверь проект с приложенной планировкой: стены, размеры, проёмы, помещения'
          : 'Проверь проект на ошибки и несоответствие нормам')
    ),
    at: new Date().toISOString(),
    status: 'checked',
    notes: [],
    rounds: 0
  };
  if (imgs.length) {
    run.imgKey = 'c' + Date.now().toString(36);
    run.img = imgs.map(() => 'изображение'); // the number of plans only: file names are not kept in the project (SEC-13)
    AG_IMGS.set(run.imgKey, imgs);
  }
  AGS.run = run;
  agSet('checking', 'Проверяю проект…');
  try {
    const c = (await agCheck(run, false)) || {};
    run.id = run.imgKey || 'c' + Date.now().toString(36);
    run.notes = (Array.isArray(c.notes) ? c.notes : []).slice(0, 60).map(n => ({
      id: n && n.id != null ? n.id : null,
      lvl: ['bad', 'warn', 'info'].includes(n && n.lvl) ? n.lvl : 'warn',
      msg: String((n && n.msg) || '')
    }));
    run.verdict = c.verdict || 'ok';
    run.rounds = 1;
    agRuns().push(run);
    documentState.docVer++;
    agSet('review');
    return run;
  } catch (e) {
    agSet('idle');
    throw e;
  }
}

/** «Принять» — the whole run or some of its objects (ids). */
export function agAcceptRun(id, ids) {
  const run = agRun(id);
  if (ids && ids.length) {
    const set = new Set(ids);
    const L = agRunEnts(id).filter(e => set.has(e.id));
    if (!L.length) return;
    pushUndo();
    for (const e of L) {
      if (e._aiLayer) e.layer = e._aiLayer;
      delete e._aiLayer;
    }
    changed();
    if (run && !agRunEnts(id).some(e => e._aiLayer)) run.status = 'accepted';
  } else {
    agAccept(id);
    if (run) run.status = 'accepted';
  }
  agSet('idle');
}
/** «Отклонить» — the whole run or some of its objects. */
export function agRejectRun(id, ids) {
  const run = agRun(id);
  if (ids && ids.length) {
    const set = new Set(ids);
    pushUndo();
    entsSet(S.ents.filter(e => !(set.has(e.id) && e.ai && e.ai.run === id && e._aiLayer)));
    changed();
    if (run && !agRunEnts(id).some(e => e._aiLayer)) run.status = agRunEnts(id).length ? 'accepted' : 'rejected';
  } else {
    agReject(id);
    if (run) run.status = 'rejected';
  }
  agSet('idle');
}
/** «Переделать» — remove what the run proposed and build again with the comment. */
export async function agRedo(id, comment) {
  const run = agRun(id);
  if (!run) throw { code: 'no_run', message: 'Нет прогона' };
  agReject(id);
  run.status = 'draft';
  AGS.run = run;
  return agBuild('Переделать: ' + String(comment || 'исправь замечания проверки'));
}

/**
 * Questions from the bot (Telegram / WhatsApp via CRM) or the panel: read-only answer about the program and this
 * project. Off-topic → null (the bot stays silent). Never changes the project.
 */
export async function agentAsk(question) {
  const q = String(question || '').trim();
  if (!q) return null;
  const prompt = `Ты — справочный агент программы проектирования «Контур». Отвечаешь только на вопросы о программе и об этом проекте; ничего не меняешь.
Если вопрос не о программе или проекте — верни {"ignore":true}.
Проект: ${agJ(agSummary({ detail: 'brief' }))}
Замечания проверок: ${agJ(agIssues(null).slice(0, 20))}
Вопрос: """${q}"""
Верни JSON {"answer":"коротко, по делу, на языке вопроса"} или {"ignore":true}.`;
  const r = await agAskJSON(prompt, { what: 'ask', tier: 'quick' });
  return r && !r.ignore && r.answer ? String(r.answer) : null;
}

