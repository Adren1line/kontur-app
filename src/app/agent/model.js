import { vaultOpenText, vaultSealText, vaultState } from '../blocks/catalog/vault.js';

/**
 * agent/model.js
 *
 * The one door to the model for the agents. Inside claude.ai the page asks Claude through the artifact's
 * `sample` capability (the viewer's own account, no key). Elsewhere — a key the user put in the settings
 * (kept only in this browser) calls the Anthropic API directly. Later the product server takes this place:
 * only this file changes. Tests and offline work plug in AG.mock.
 *
 * Every call asks for ONE JSON value: the agents never chat, they return plans and reports.
 */


export const AG = {
  /** Paid: both agents work; not paid: only the checker. No payments yet → always paid. */
  paid: true,
  /** (prompt, {tier}) → value — a test double instead of the model. */
  mock: null,
  /** Log of runs: what was asked, how big, how long (to choose the limits later). */
  log: []
};
const AG_MODELS = { quick: 'claude-haiku-5-5', default: 'claude-sonnet-5-5', complex: 'claude-opus-5-5' };
const AG_KEY = 'kontur.agent.apiKey';

let agSamplerP = null;
function agSampler() {
  if (!agSamplerP)
    agSamplerP = (async () => {
      try {
        return typeof window !== 'undefined' && window.claude && window.claude.use
          ? await window.claude.use('sample')
          : null;
      } catch (_) {
        return null;
      }
    })();
  return agSamplerP;
}
/** The key lives in memory; in the browser it is stored only encrypted by the vault (core/vault.js), never in the clear. */
let agKeyMem = '';
const AG_KEY_MODE = 'kontur.agent.keyMode';
/** Where the key is kept: 'session' — only until the page closes; 'browser' — encrypted in this browser (default); 'pass' — only under the project password. */
export function agKeyMode(v) {
  try {
    if (v !== undefined) {
      localStorage.setItem(AG_KEY_MODE, v);
      if (agKeyMem) agApiKey(agKeyMem);
    }
    const m = localStorage.getItem(AG_KEY_MODE);
    return m === 'session' || m === 'pass' ? m : 'browser';
  } catch (_) {
    return 'session';
  }
}
/** The vault mode of this window: 'none' (no encryption), 'device', 'pass'. */
export const agVaultMode = () => vaultState.mode;
/** True when the key given now is written to the browser's storage: an encryption key exists and the chosen mode allows it. */
export function agKeyStored() {
  const m = agKeyMode();
  if (!vaultState.key || vaultState.mode === 'none' || m === 'session') return false;
  return m !== 'pass' || vaultState.mode === 'pass';
}
/** Reads the stored key once the vault is open; a key stored in the clear by an earlier version is encrypted or removed. */
export async function agApiKeyLoad() {
  try {
    const s = localStorage.getItem(AG_KEY) || '';
    if (s.startsWith('KV1:')) agKeyMem = (await vaultOpenText(s)) || '';
    else {
      agKeyMem = s;
      if (s) agApiKey(s);
    }
  } catch (_) {
    agKeyMem = '';
  }
}
/** Forgets the key in memory only (the project is locked); the stored, encrypted copy stays for agApiKeyLoad. */
export function agKeyForget() {
  agKeyMem = '';
}
/** The API key: v given — remembers it (empty — forgets) and stores it as agKeyStored allows; returns the key in memory. */
export function agApiKey(v) {
  if (v !== undefined) {
    agKeyMem = v || '';
    (async () => {
      try {
        if (!v || !agKeyStored()) localStorage.removeItem(AG_KEY);
        else {
          const sealed = await vaultSealText(v);
          if (sealed) localStorage.setItem(AG_KEY, sealed);
          else localStorage.removeItem(AG_KEY);
        }
      } catch (_) {
        /* no storage: the key lives until the page closes */
      }
    })();
  }
  return agKeyMem;
}
/** Where the model is reachable from here: 'claude' | 'key' | 'mock' | null. */
export async function agWhere() {
  if (AG.mock) return 'mock';
  if (await agSampler()) return 'claude';
  if (agApiKey()) return 'key';
  return null;
}
/** Pulls one JSON value out of a reply (whole reply, a fenced block, or first { … last }). */
function agParseJSON(t) {
  const s = String(t || '').trim();
  try {
    return JSON.parse(s);
  } catch (_) {}
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m)
    try {
      return JSON.parse(m[1]);
    } catch (_) {}
  const a = s.search(/[[{]/),
    b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw { code: 'invalid_json', message: 'В ответе модели нет JSON', text: s };
}
/**
 * Ask the model for one JSON value. opts: { tier: 'quick'|'default'|'complex', signal, what, images?: Blob[] }
 * (what — for the log; images — PNG/JPG plans the model looks at).
 * Rejects { code, message } — 'no_model' when nothing is reachable.
 */
export async function agAskJSON(prompt, opts = {}) {
  const tier = opts.tier || 'default';
  const t0 = Date.now();
  const imgs = (opts.images || []).filter(Boolean);
  const rec = { what: opts.what || '', tier, bytes: prompt.length, img: imgs.length, ms: 0, ok: false, via: '' };
  AG.log.push(rec);
  if (AG.log.length > 200) AG.log.shift();
  try {
    let v;
    if (AG.mock) {
      rec.via = 'mock';
      v = await AG.mock(prompt, { tier, what: opts.what, images: imgs });
    } else {
      const s = await agSampler();
      if (s) {
        rec.via = 'claude';
        const so = { modelTier: tier, signal: opts.signal };
        if (imgs.length) so.images = imgs;
        v = await s.json(prompt, so);
      } else if (agApiKey()) {
        rec.via = 'key';
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: opts.signal,
          headers: {
            'content-type': 'application/json',
            'x-api-key': agApiKey(),
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: JSON.stringify({
            model: AG_MODELS[tier] || AG_MODELS.default,
            max_tokens: 16000,
            messages: [
              {
                role: 'user',
                content: [
                  ...(await Promise.all(imgs.map(agImgBlock))),
                  { type: 'text', text: prompt + '\n\nОтветь только одним значением JSON, без пояснений.' }
                ]
              }
            ]
          })
        });
        const j = await r.json();
        if (!r.ok) throw { code: 'upstream_error', message: (j.error && j.error.message) || 'HTTP ' + r.status };
        rec.usage = j.usage;
        v = agParseJSON((j.content || []).map(c => c.text || '').join(''));
      } else
        throw {
          code: 'no_model',
          message: 'Модель недоступна: откройте Контур в claude.ai или укажите ключ API в настройках агента'
        };
    }
    rec.ok = true;
    return v;
  } catch (e) {
    rec.err = (e && e.code) || 'error';
    throw e && e.code ? e : { code: 'upstream_error', message: String((e && e.message) || e) };
  } finally {
    rec.ms = Date.now() - t0;
  }
}
/** A picture for the API: base64 block (large plans are scaled down to 1568 px on the long side). */
async function agImgBlock(b) {
  let blob = b;
  try {
    const bm = await createImageBitmap(b);
    const k = Math.min(1, 1568 / Math.max(bm.width, bm.height));
    if (k < 1 || !/png|jpe?g|webp|gif/.test(b.type)) {
      const c = document.createElement('canvas');
      c.width = Math.round(bm.width * k);
      c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      blob = await new Promise(r => c.toBlob(r, 'image/png'));
    }
  } catch (_) {}
  const u8 = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { type: 'image', source: { type: 'base64', media_type: blob.type || 'image/png', data: btoa(bin) } };
}
/** How many pictures one request may carry here (0 — pictures cannot be sent). */
export async function agImageMax() {
  if (AG.mock) return 5;
  const s = await agSampler();
  if (s) {
    try {
      const L = await s.limits();
      return (L && L.images && L.images.maxCount) || 0;
    } catch (_) {
      return 0;
    }
  }
  return agApiKey() ? 5 : 0;
}
/** Viewer-facing text for an error code. */
/** Text without the API key (the key never goes into messages, logs or errors). */
function agRedact(t) {
  let s = String(t == null ? '' : t);
  if (agKeyMem && agKeyMem.length > 6) s = s.split(agKeyMem).join('•••');
  return s.replace(/sk-ant-[\w-]{6,}/g, 'sk-ant-•••');
}
/** A model error → the text shown to the user (codes → plain Russian; the API key is cut out). */
export function agErrText(e) {
  const c = (e && e.code) || '';
  return (
    {
      no_model: 'Модель недоступна: откройте Контур в claude.ai или укажите ключ API (⚙ в панели агента).',
      not_granted: 'Доступ к Claude для этой страницы не разрешён.',
      sampling_disabled: 'Claude недоступен для этой учётной записи.',
      rate_limited: 'Слишком много запросов или исчерпан лимит — попробуйте позже.',
      invalid_json: 'Модель ответила не в том формате — попробуйте ещё раз или упростите задание.',
      prompt_too_large: 'Проект слишком большой для одного запроса — сузьте задание.',
      cancelled: 'Остановлено.',
      images_unavailable: 'Здесь нельзя отправить изображения модели — опишите планировку текстом.',
      image_rejected: 'Изображение не принято: нужен PNG или JPG до 20 МБ.',
      refused: 'Модель отказалась выполнять это задание — переформулируйте.'
    }[c] || 'Ошибка связи с моделью: ' + agRedact((e && e.message) || c)
  );
}

