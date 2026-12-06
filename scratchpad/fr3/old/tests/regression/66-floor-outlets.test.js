setTimeout(()=>{try{meshGroup=(m)=>m;const OX=1700000;
 const z=addEnt({type:'floorz',pts:[P(OX,0),P(OX+5000,0),P(OX+5000,4000),P(OX,4000)],pre:'eng',name:'Кухня-гостиная',ffl:0,wet:false,layers:floorLayersOf('eng'),slope:{mode:'none',i:0},layer:'Полы'});documentState.docVer++;
 console.log('build-up',floorAt(P(OX+2000,2000)).ffl-floorAt(P(OX+2000,2000)).slabTop);
 for(const [i,k] of ['flbox','flpop','flround','flcab'].entries()){
   startCmd('fout',mkDevice('fout'));commandsState.cmd.onInput(DEVK[k].kw);commandsState.cmd.onPoint(P(OX+1000+i*800,2000));endCmd(true);documentState.docVer++;
   const e=S.ents.filter(x=>x.type==='dev').pop();if(e.kind!==k)throw new Error('kind '+k);
   const m=devMeshes(e);console.log(k,'z',e.z,'name',DEVK[k].specName(e),'| 3D',[...new Set(m.map(x=>x.tag))].join(' | '),'| checks',JSON.stringify(foChecks(e)));
   if(!m.length)throw new Error('3D '+k);drawEnt(e,'#fff',{});const h=DEVK[k].panel(e);if(!h)throw new Error('panel')}
 const b=S.ents.find(e=>e.type==='dev'&&e.kind==='flbox');b.fo.posts=4;b.fo.mods=[['sock'],['sockR'],['rj45','rj45'],['hdmi','usb']];XT.dev&&0;DEVK.flbox.onSet(b,'fo.posts');console.log('box4 pw',b.pw,'socks',foCount(b,'sock')+foCount(b,'sockR'));
 b.fo.mods[0]=['sock','rj45'];if(!foChecks(b).some(c=>/модуля/.test(c[1])))throw new Error('post overflow');b.fo.mods[0]=['sock'];
 // wet room requires IP44
 z.wet=true;documentState.docVer++;if(!foChecks(b).some(c=>/IP44/.test(c[1])))throw new Error('wet ip');z.wet=false;
 // thin floor: box deeper than the build-up
 const z2=addEnt({type:'floorz',pts:[P(OX+6000,0),P(OX+8000,0),P(OX+8000,2000),P(OX+6000,2000)],pre:'eng',name:'Т',ffl:0,layers:[{k:'eng',th:15}],slope:{mode:'none'},layer:'Полы'});documentState.docVer++;
 const b2=addEnt({...b,id:undefined,p:P(OX+7000,1000)});console.log('thin',JSON.stringify(foChecks(b2)));if(!foChecks(b2).some(c=>c[0]==='bad'))throw new Error('depth');
 // plumbing outlet from the floor with ports
 const f=addEnt({type:'fix',kind:'floorout',p:P(OX+2500,1000),rot:0,z:0,cfg:FIXK.floorout.cfg(),layer:'Сантехника'});documentState.docVer++;
 const pr=portsOf(f);console.log('ports',pr.map(q=>q.n+'@'+Math.round(q.z)).join(', '));if(pr.length!==3)throw new Error('ports');
 const g=XT.fix.build3(f);console.log('fix 3D',[...new Set(g.map(x=>x.tag))].join(' | '));console.log('fix panel',XT.fix.panel(f).includes('Выводы из пола'));
 renderSpec&&0;const rows=[];for(const e of S.ents.filter(e=>e.type==='dev'&&DEVK[e.kind].f==='fout'))DEVK[e.kind].spec(e,(k,o,fn)=>{const r={q:0,ids:[]};fn(r);rows.push(o.name+' = '+r.q)});console.log(' spec:\n  '+rows.join('\n  '));
 console.log('fix spec',JSON.stringify(FIXK.floorout.spec(f)));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
