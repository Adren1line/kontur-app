setTimeout(async()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mk=(id,name)=>({id,name,cat:'Мебель',inCatalog:true,meshes:[],bbox:{min:[0,0,0],max:[100,100,100]},tris:0,props:{}});
 ASSETS.set('own1',{...mk('own1','Старый'),meshes:[]});ASSETS.set('own2',{...mk('own2','Используется'),meshes:[]});
 S.ents.push({type:'inst',id:S.nextId++,asset:'own2',p:P(0,0),rot:0,layer:'0'});
 let n=await loadLibrary({format:'kontur-catalog',version:2,assets:[mk('lib1','Новый 1'),mk('lib2','Новый 2')]},false);
 if(n!==2||!ASSETS.get('own1').inCatalog)throw new Error('add');
 n=await loadLibrary({format:'kontur-catalog',version:2,assets:[mk('lib3','Новый 3')]},true);
 console.log('after replace',[...ASSETS.values()].filter(a=>a.inCatalog&&!a.builtin).map(a=>a.id).join(','));
 if(ASSETS.has('own1'))throw new Error('unused not removed');if(ASSETS.get('own2').inCatalog)throw new Error('used must leave the catalogue');if(!ASSETS.has('own2'))throw new Error('used removed');
 let bad=false;try{await loadLibrary({format:'x'},false)}catch(e){bad=true}if(!bad)throw new Error('format check');
 // roof: kinds and slope area
 for(const kind of ['gable','hip','shed','flat']){
  const e={type:'roof',id:S.nextId++,pts:[P(0,0),P(9000,0),P(9000,6000),P(0,6000)],kind,slope:30,ridge:'along',ov:500,th:200,z:2900,layer:'Кровля'};
  const A=roofArea(e);const tr=XT.roof.build3?1:0;console.log(kind,'area',A.toFixed(1));
  const exp=kind==='flat'?(10000*7000/1e6):(10000*7000/1e6)/Math.cos(30*Math.PI/180);
  if(Math.abs(A-exp)>exp*0.02)throw new Error(kind+' area '+A+' vs '+exp);
 }
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
