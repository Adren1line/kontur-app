setTimeout(()=>{try{
 const ws=S.ents.filter(e=>e.type==='wire');const snap=()=>ws.map(w=>JSON.stringify(wireRoute(w).pts3.map(p=>p.map(v=>Math.round(v))))).join('|');
 const a=snap();console.log('frozen stored',ws.filter(w=>w.rt).length,'/',ws.length);
 const L=S.layers.find(l=>l.name==='Стены');L.on=false;changed();const b=snap();console.log('frozen flags',ws.map(w=>wireRoute(w).frozen?1:0).join(''),'sigok',ws.map(w=>w.rt&&w.rt.sig===rtSig(w)?1:0).join(''));const A_=a.split('|'),B_=b.split('|');A_.forEach((x,i)=>{if(x!==B_[i])console.log('diff',i,x.slice(0,120),'||',B_[i].slice(0,120))});console.log('hide walls -> same routes',a===b);L.on=true;changed();
 // move a wall: routes stay frozen
 const w=S.ents.find(e=>e.type==='wall');const oa=w.a;w.a=add(w.a,P(0,300));changed();console.log('move wall -> same routes',snap()===a);w.a=oa;changed();
 // move a device on a wire: only that wire recomputes
 const wr=ws.find(x=>x.from!=null&&byId(x.from)&&byId(x.from).type==='dev');const d=byId(wr.from);const before=ws.map(x=>JSON.stringify(wireRoute(x).pts3.map(p=>p.map(v=>Math.round(v)))));d.p=add(d.p,P(200,0));changed();const after=ws.map(x=>JSON.stringify(wireRoute(x).pts3.map(p=>p.map(v=>Math.round(v)))));const dv=ws.filter(x=>x.from===d.id||x.to===d.id).length;console.log('wires on device',dv);console.log('device moved -> changed wires',after.filter((v,i)=>v!==before[i]).length);
 // manual mode
 wr.manual=true;delete wr.rt;changed();const R=wireRoute(wr);console.log('manual pts',R.pts3.length,'issues',R.issues.length,'manual',R.manual);
 rerouteAll();console.log('after reroute frozen',ws.filter(w=>w.rt).length);
 const rows=[];elecEngSpec((s_,k,o,f)=>{const r={q:0,ids:[]};f(r);if(/Клипса|Держатель/.test(o.name))rows.push(o.name.slice(0,40)+' = '+r.q)});console.log(rows.join(' | '));
 const js=snapshot();restore(js);console.log('restore ok, rt kept',S.ents.filter(e=>e.type==='wire'&&e.rt).length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
