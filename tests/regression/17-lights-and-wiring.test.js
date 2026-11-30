setTimeout(()=>{try{
 const ls=S.ents.filter(isLight);console.log('lights',ls.map(l=>l.id+':'+(lightKeyOf(l)?JSON.stringify(lightKeyOf(l)):'-')).join(' '));
 if(!S.ents.some(e=>e.type==='dev'&&e.kind==='panel')){const w=S.ents.find(e=>e.type==='wall');const wi=wallInfo(w);addEnt({type:'dev',kind:'panel',p:add(mid(w.a,w.b),mul(wi.n,w.th/2)),rot:ang(wi.n)+Math.PI/2,z:1700,host:w.id,layer:ensureLayer('Электрика')})}
 const tot=()=>S.ents.filter(e=>e.type==='wire').reduce((a,w)=>{const R=wireRoute(w);return a+(R.len||0)},0);
 console.log('before wires',S.ents.filter(e=>e.type==='wire').length,'route m',(tot()/1000).toFixed(1));
 optimizeWiring();
 const ws=S.ents.filter(e=>e.type==='wire');console.log('after wires',ws.length,'route m',(tot()/1000).toFixed(1));
 console.log(ws.map(w=>`${byId(w.from)?byId(w.from).kind:'?'}→${byId(w.to)?byId(w.to).kind:'?'}${w.sw?'[кл'+w.sw.key+']':''}/${w.method}/${wireClass(w)}`).join(' '));
 const iss=validate().filter(i=>byId(i.id)&&byId(i.id).type==='wire');console.log('issues',iss.map(i=>i.lvl+':'+i.msg.slice(0,50)).join(' | '));
 const d=ls[0];console.log('swk field',fieldGet(d,'swk'),fieldsFor(d).map(f=>f.l).join(','));
 undo();console.log('undo wires',S.ents.filter(e=>e.type==='wire').length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
