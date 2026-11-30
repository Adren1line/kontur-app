// Глобальные имена, которые приходят не из модулей src/app.

// three.js r128 подключается обычным скриптом из src/vendor и кладёт всё в window.THREE.
declare const THREE: any;

// Generic Sensor API (есть в Chrome/Android, нет в стандартных типах TypeScript). Используется в AR.
declare const RelativeOrientationSensor: any;

// Имена типов из JSDoc-описаний в core/xt.js. Пока без структуры — уточним при переходе на TypeScript.
type Prim = any;
type Point = any;
type Grip = any;
type Field = any;
type IfcSolid = any;
