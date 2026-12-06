setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const N=addEnt({type:'wall',a:P(0,0),b:P(3000,0),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 // casework: height row in the properties panel, editing it changes the model
 const e=cwCreate([N],'wardrobe');const h0=cwGeom(e).zt;
 const html=XT.casework.panel(e);
 for(const k of ['cfg.H','cfg.topFill'])if(!html.includes(`data-x="${k}"`))throw new Error('casework panel lacks '+k);
 if(!html.includes('Высоты'))throw new Error('group');
 e.cfg.H=2100;const h1=cwGeom(e).zt;console.log('casework',Math.round(h0),'→',Math.round(h1));if(Math.round(h1)!==2100)throw new Error('H not applied');
 // kitchen: heights of the rows
 const k=addEnt({type:'kitchen',runs:[{a:P(0,0),b:P(3000,0),n:P(0,1)}],cfg:kitDefaults(),mods:[],layer:'Кухня'});
 const kh=XT.kitchen.panel(k);
 for(const x of ['cfg.legs','cfg.baseH','cfg.top','cfg.wallZ','cfg.wallH','cfg.wallD'])if(!kh.includes(`data-x="${x}"`))throw new Error('kitchen panel lacks '+x);
 // cabinet keeps its row
 if(!openGroups.has('Высоты'))throw new Error('group should be open');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
setTimeout(()=>{try{
 // old projects: H=0 (to the ceiling) with the automatic strip → a set height, nothing over it
 const N=addEnt({type:'wall',a:P(0,5000),b:P(3000,5000),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 const e=cwCreate([N],'coupe');e.cfg.H=0;e.cfg.topFill='strip';delete e.cfg.hv;const zt=Math.round(cwGeom(e).zt);
 restore(snapshot());const e2=S.ents.find(x=>x.type==='casework'&&x.runs[0].a.y>4000);
 console.log('migrated',e2.cfg.H,e2.cfg.topFill,'was',zt);if(e2.cfg.H!==zt||e2.cfg.topFill!=='none')throw new Error('migration');
 if(cwUnits(e2,cwGeom(e2)).flatMap(u=>u.parts).some(p=>/Фальшпланка/.test(p.name)))throw new Error('strip left');
 console.log('ALL OK 2')}catch(err){console.log('ERR',err.stack)}},400);
