setTimeout(()=>{try{meshGroup=(m)=>m;const OX=1900000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+7100,-100));W(P(OX+7100,-100),P(OX+7100,6100));W(P(OX+7100,6100),P(OX-100,6100));W(P(OX-100,6100),P(OX-100,-100));syncWalls();
 const k=addEnt({type:'kitchen',runs:[{a:P(OX,0),b:P(OX+4000,0),n:P(0,1)}],cfg:kitDefaults(),mods:[],layer:'Кухня'});kitAutofill(k);documentState.docVer++;
 const out={};let bad=0;
 for(const kind of Object.keys(ISK)){
   const e=addEnt({type:'kisland',kind,p:P(OX+3000,ISK[kind].wall?0:2400),rot:0,cfg:{},mods:null,kit:k.id,layer:'Кухня'});
   if(ISK[kind].wall){const pl=placeOnWall(P(OX+3000,0),'wall');e.p=pl.p;e.rot=pl.rot}
   documentState.docVer++;
   const M=islandModel(e);const g=XT.kisland.build3(e);const tags=[...new Set(g.map(m=>m.tag))];
   const ch=islandChecks(e);drawEnt(e,'#fff',{});const pn=XT.kisland.panel(e);
   console.log(kind.padEnd(14),'tops',M.tops.length,'runs',M.runs.length,'legs',M.legs.length,'seats',M.seats.length,'mesh',g.length,'| bad:',ch.filter(c=>c[0]==='bad').map(c=>c[1].slice(0,60)).join(' / '));
   if(!M.tops.length||!g.length||!pn)bad++;
   out[kind]=g.map(m=>({pos:Array.from(m.pos),color:m.color,op:m.op}));
   S.ents=S.ents.filter(x=>x!==e)}
 if(bad)throw new Error('kinds');
 require('fs').writeFileSync('isl.json',JSON.stringify(out));
 // checks: aisle, sink without outlets, knee space
 const e=addEnt({type:'kisland',kind:'island_seat',p:P(OX+2000,1400),rot:0,cfg:{ov:150,equip:'sink'},mods:null,layer:'Кухня'});documentState.docVer++;
 let ch=islandChecks(e);console.log('close island:',JSON.stringify(ch));
 if(!ch.some(c=>/Проход/.test(c[1])&&c[0]==='bad'))throw new Error('aisle');if(!ch.some(c=>/нет выводов воды/.test(c[1])))throw new Error('wet');if(!ch.some(c=>/Свес 150/.test(c[1])))throw new Error('knee');
 e.p=P(OX+2600,2600);e.cfg.ov=350;addEnt({type:'fix',kind:'floorout',p:P(OX+1800,2400),rot:0,z:0,cfg:FIXK.floorout.cfg(),layer:'Сантехника'});addEnt({type:'dev',kind:'flcab',p:P(OX+2400,2400),rot:0,z:0,group:1,pw:2000,layer:'Электрика'});documentState.docVer++;
 ch=islandChecks(e);console.log('fixed island:',JSON.stringify(ch));if(ch.some(c=>c[0]==='bad'))throw new Error('should be ok');
 // modules editing and spec
 e.mods=islandMods(e).map(m=>({...m}));e.mods.push({kind:'b_door',w:400});documentState.docVer++;console.log('mods',islandMods(e).map(m=>m.kind+':'+m.w).join(','));
 const sp=[];XT.kisland.spec(e,(s,k,o,f)=>{const q={q:0,ids:[]};f(q);sp.push(o.name+' = '+q.q+' '+o.u)});console.log(' spec:\n  '+sp.join('\n  '));
 // command
 startCmd('island',mkIsland('i'));commandsState.cmd.onValue(3);commandsState.cmd.onPoint(P(OX+5000,4000));commandsState.cmd.onEnter();endCmd(true);
 const ni=S.ents.filter(x=>x.type==='kisland').pop();console.log('cmd kind',ni.kind,'rot',ni.rot.toFixed(2),'kit',ni.kit===k.id);if(ni.kind!=='island_2lvl')throw new Error('cmd kind');
 startCmd('barcounter',mkIsland('b'));commandsState.cmd.onValue(1);commandsState.cmd.onPoint(P(OX+6950,3000));endCmd(true);const nb=S.ents.filter(x=>x.type==='kisland').pop();console.log('wall bar',nb.kind,Math.round(nb.p.x-OX),Math.round(nb.p.y));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
