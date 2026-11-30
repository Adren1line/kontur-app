import { esc } from '../uikit/dom.js';
import { strokePrims } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { applySel3D, sync3D } from '../view3d/build.js';
import { V3 } from '../view3d/scene.js';
import { ANN_TYPES, S, docView, phaseMode, stageById, uiHooks } from '../../core/document.js';
import { prims, samplePts } from '../../core/entity-geometry.js';
import { ctx } from '../../core/env.js';
import { changed, pushUndo, tx } from '../../core/history.js';

/**
 * blocks/drafting/phases
 *
 * Фазы элементов и упрощённое отображение. У любого элемента модели — фаза: существующее (по умолчанию),
 * демонтаж или монтаж (e.phase), и при желании — список стадий, где он показывается (e.onSt).
 * Демонтируемое не видно в общей модели ни на плане, ни в 3D. Режим отображения фаз задаётся для модели
 * (S.x.phaseMode) и для каждой стадии (st.phase):
 *   model — обычная модель без демонтажа; demo — план демонтажа: сносимое красным пунктиром, остальное бледно;
 *   new — план монтажа: новое зелёным, остальное бледно, демонтаж скрыт; all — всё как есть.
 * Элементы выделенной фазы рисуются упрощённо — контуром и заливкой своего цвета, в 3D — цветом фазы.
 */








const PHN = { exist: 'Существующее', demo: 'Демонтаж', new: 'Монтаж' };
export const PHM = {
  model: 'Модель (без демонтажа)',
  demo: 'План демонтажа',
  new: 'План монтажа',
  all: 'Всё вместе'
};
const PHC = { demo: '#d93f3f', new: '#1f9d55' };
/** Types that are drawings, not model elements: no phase. */
const isAnn = e => ANN_TYPES.has(e.type) || ['dim', 'adim', 'rdim', 'note', 'sect', 'node', 'view3'].includes(e.type);

/* ---------- 2D: simplified drawing of the shown phase ---------- */
uiHooks.phaseDraw = (e, o) => {
  if (isAnn(e)) return null;
  const m = phaseMode();
  if (m === 'model') return null;
  const ph = e.phase || 'exist';
  if (m === 'all') return ph === 'demo' ? (drawSimple(e, PHC.demo, true, o), 'done') : null;
  if ((m === 'demo' && ph === 'demo') || (m === 'new' && ph === 'new')) {
    drawSimple(e, PHC[ph], ph === 'demo', o);
    return 'done';
  }
  return 'dim';
};
/** Walls of the shown phase (drawn by drawSimple on top of the faded rest), null — no phase display. */
uiHooks.phaseWalls = walls => {
  const m = phaseMode();
  if (m === 'model') return null;
  const own = new Set(
    walls.filter(w => (m === 'all' ? w.phase === 'demo' : (w.phase || 'exist') === (m === 'demo' ? 'demo' : 'new')))
  );
  return m === 'all' && !own.size ? null : { own, fade: m !== 'all' };
};
function drawSimple(e, col, dashed, o) {
  ctx.save();
  ctx.globalAlpha = 1;
  // a closed outline gets a light fill of the phase colour (hatched for demolition)
  let pts = null;
  try {
    pts = samplePts(e);
  } catch (err) {
    pts = null;
  }
  if (pts && pts.length > 2) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const s = w2s(p);
      i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.fillStyle = col + (dashed ? '1f' : '2b');
    ctx.fill();
    if (dashed) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = col + '80';
      ctx.lineWidth = 1;
      const xs = pts.map(p => w2s(p).x),
        ys = pts.map(p => w2s(p).y);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      ctx.beginPath();
      for (let x = x0 - (y1 - y0), nh = 0; x < x1 && nh < 6000; x += 9, nh++) {
        ctx.moveTo(x, y1);
        ctx.lineTo(x + (y1 - y0), y0);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.strokeStyle = o && o.sel ? '#2f7de1' : col;
  ctx.lineWidth = o && o.hover ? 2.6 : 1.8;
  ctx.setLineDash(dashed ? [8, 5] : []);
  try {
    strokePrims(prims(e));
  } catch (err) {}
  ctx.restore();
}

/* ---------- 3D: materials of the phases ---------- */
const PH_MATS = {};
function phMat(kind) {
  if (PH_MATS[kind]) return PH_MATS[kind];
  const c = kind === 'demo' ? 0xd93f3f : kind === 'new' ? 0x2fae63 : 0xb9bec4;
  PH_MATS[kind] = new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.8,
    transparent: kind === 'exist',
    opacity: kind === 'exist' ? 0.28 : 1,
    depthWrite: kind !== 'exist'
  });
  return PH_MATS[kind];
}
uiHooks.phaseMat3 = e => {
  if (typeof THREE === 'undefined' || isAnn(e)) return null;
  const m = phaseMode();
  if (m === 'model') return null;
  const ph = e.phase || 'exist';
  if (m === 'all') return ph === 'demo' ? phMat('demo') : null;
  if ((m === 'demo' && ph === 'demo') || (m === 'new' && ph === 'new')) return phMat(ph);
  return phMat('exist');
};
/** Sets the phase display of the current context (the open stage, or the model). */
export function setPhaseMode(m) {
  const st = stageById(docView.stage);
  tx('setPhaseMode', () => {
    if (st) st.phase = m;
    else S.x.phaseMode = m;
  });
  refresh3();
}
function refresh3() {
  if (V3.inited) {
    sync3D(true);
    applySel3D();
  }
}

/* ---------- properties of the selection: phase and stages ---------- */
uiHooks.phaseProps = es => {
  const els = es.filter(e => !isAnn(e));
  if (!els.length) return '';
  const ph = new Set(els.map(e => e.phase || 'exist'));
  const cur = ph.size === 1 ? [...ph][0] : '';
  const stages = (S.x.stages && S.x.stages.list) || [];
  let h = `<div class="sech" style="margin-top:8px">Фаза и стадии${els.length > 1 ? `<span class="cnt">${els.length}</span>` : ''}</div>`;
  h += `<label class="fl">Фаза<select id="phSel">${cur ? '' : '<option value="">— разные —</option>'}${Object.entries(
    PHN
  )
    .map(([k, n]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${n}</option>`)
    .join('')}</select></label>`;
  if (stages.length) {
    h += `<div class="fl">Показывать в стадиях</div><div class="chips">`;
    h += stages
      .map(st => {
        const all = els.every(e => e.onSt && e.onSt.includes(st.id));
        const some = !all && els.some(e => e.onSt && e.onSt.includes(st.id));
        return `<button class="chipb ${all ? 'on' : ''}" data-phst="${esc(st.id)}" title="${some ? 'У части выделенного' : ''}">${esc(st.n)}${some ? ' (часть)' : ''}</button>`;
      })
      .join('');
    h += `</div><p class="hint" style="margin:2px 0">Ничего не отмечено — элемент виден во всех стадиях. Отмечено — только в отмеченных; в «Вся модель» он виден всегда.</p>`;
  }
  return h;
};
uiHooks.phaseBind = (el, es) => {
  const els = es.filter(e => !isAnn(e));
  const s = el.querySelector('#phSel');
  if (s)
    s.onchange = () => {
      if (!s.value) return;
      pushUndo();
      for (const e of els) {
        if (s.value === 'exist') delete e.phase;
        else e.phase = s.value;
      }
      changed();
      refresh3();
    };
  el.querySelectorAll('[data-phst]').forEach(
    b =>
      (b.onclick = () => {
        const id = +b.dataset.phst;
        const all = els.every(e => e.onSt && e.onSt.includes(id));
        pushUndo();
        for (const e of els) {
          const L = new Set(e.onSt || []);
          if (all) L.delete(id);
          else L.add(id);
          if (L.size) e.onSt = [...L];
          else delete e.onSt;
        }
        changed();
        refresh3();
      })
  );
};

/* ---------- 3D window: phase switch ---------- */
function v3PhaseBtn() {
  const bar = typeof document !== 'undefined' && document.getElementById && document.getElementById('v3bar');
  if (!bar || !bar.appendChild) return;
  let b = document.getElementById('v3phase');
  if (!b) {
    b = document.createElement('button');
    b.id = 'v3phase';
    b.title = 'Отображение фаз: модель / демонтаж / монтаж / всё';
    b.onclick = () => {
      const ks = Object.keys(PHM);
      setPhaseMode(ks[(ks.indexOf(phaseMode()) + 1) % ks.length]);
      v3PhaseBtn();
    };
    const grp = document.getElementById('v3gShow');
    (grp || bar).appendChild(b);
  }
  const m = phaseMode();
  b.textContent = m === 'model' ? 'Фазы: модель' : m === 'demo' ? 'Демонтаж' : m === 'new' ? 'Монтаж' : 'Фазы: все';
  b.classList.toggle('on', m !== 'model');
}
uiHooks.phaseBtn = v3PhaseBtn;
if (typeof document !== 'undefined' && document.createElement) setTimeout(v3PhaseBtn, 0);

/** Colour of an element in the software 3D views (sheets): { c: [r, g, b], op } or null. */
uiHooks.phaseCol3 = e => {
  if (isAnn(e)) return null;
  const m = phaseMode();
  if (m === 'model') return null;
  const ph = e.phase || 'exist';
  if (m === 'all') return ph === 'demo' ? { c: [0.85, 0.25, 0.25], op: 1 } : null;
  if ((m === 'demo' && ph === 'demo') || (m === 'new' && ph === 'new'))
    return ph === 'demo' ? { c: [0.85, 0.25, 0.25], op: 1 } : { c: [0.18, 0.68, 0.39], op: 1 };
  return { c: [0.78, 0.8, 0.83], op: 0.3 };
};

