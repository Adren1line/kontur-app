(async()=>{try{
sample('villa');S.ents.length=0;
const w=cwCreate([{a:P(500,300),b:P(2900,300)}],'wardrobe',x=>((x.id=S.nextId++),S.ents.push(x),x));
console.log('base',w.cfg.base,w.cfg.plH);
w.cfg.base='plinth';
const G=cwGeom(w);const H=cwHardware(w,G,cwUnits(w,G));
console.log(JSON.stringify([...H].filter(r=>/подпятник/.test(JSON.stringify(r)))));
const ms=cwMeshes(w);console.log(ms.filter(m=>/Подпятник/.test(m.tag||'')).length);
console.log('ALL OK')}catch(e){console.log('ERR',e.stack)}})();
