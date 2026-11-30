import { V3, req3 } from '../view3d/scene.js';
import { vcDraw, vcPick, vcTween } from './viewcube.js';
import { uiHooks } from '../../core/document.js';

/**
 * blocks/views/viewcube3d
 *
 * Видовой домик в углу основного 3D-окна: показывает, откуда смотрит камера; щелчок по стене / крыше / ребру /
 * углу / букве компаса плавно поворачивает камеру вокруг точки вращения, кнопка-домик — изометрия ЮЗ.
 */




const VC3 = { cv: null, hover: null, size: 112 };
function vc3Dir() {
  const c = V3.cam.position,
    t = V3.ctl.target;
  return [t.x - c.x, t.y - c.y, t.z - c.z];
}
function vc3Paint() {
  const cv = VC3.cv;
  if (!cv || !V3.cam) return;
  const dpr = window.devicePixelRatio || 1;
  const S_ = VC3.size;
  if (cv.width !== S_ * dpr) {
    cv.width = cv.height = S_ * dpr;
    cv.style.width = cv.style.height = S_ + 'px';
  }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, S_, S_);
  vcDraw(c, 0, 0, S_, vc3Dir(), VC3.hover);
}
function vc3Turn(dir) {
  const t = V3.ctl.target;
  const c = V3.cam.position;
  const dist = Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z) || 8000;
  vcTween(
    vc3Dir(),
    dir,
    d => {
      // OrbitControls with Z up cannot look exactly along Z: lean a hair to the south
      let f = d;
      if (Math.abs(f[2]) > 0.9995) f = [0, 0.03, f[2]];
      const l = Math.hypot(f[0], f[1], f[2]) || 1;
      V3.cam.position.set(t.x - (f[0] / l) * dist, t.y - (f[1] / l) * dist, t.z - (f[2] / l) * dist);
      V3.cam.lookAt(t.x, t.y, t.z);
      V3.ctl.update();
      req3();
      vc3Paint();
    },
    () => vc3Paint()
  );
}
uiHooks.v3Init = () => {
  if (VC3.cv || !V3.host) return;
  const cv = document.createElement('canvas');
  cv.className = 'vcube3';
  cv.setAttribute('aria-label', 'Видовой домик: щелчок — вид с этой стороны');
  cv.style.position = 'absolute';
  V3.host.appendChild(cv);
  VC3.cv = cv;
  const at = ev => {
    const r = cv.getBoundingClientRect();
    return vcPick(0, 0, VC3.size, vc3Dir(), ev.clientX - r.left, ev.clientY - r.top);
  };
  cv.addEventListener('pointermove', ev => {
    const h = at(ev);
    const k = JSON.stringify(h && [h.face, h.z, h.compass, h.home]);
    if (k !== VC3.k) {
      VC3.k = k;
      VC3.hover = h;
      vc3Paint();
    }
  });
  cv.addEventListener('pointerleave', () => {
    VC3.hover = null;
    VC3.k = null;
    vc3Paint();
  });
  cv.addEventListener('pointerdown', ev => {
    ev.stopPropagation();
    const h = at(ev);
    if (h) vc3Turn(h.dir);
  });
  V3.ctl.addEventListener('change', vc3Paint);
  vc3Paint();
};

