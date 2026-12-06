setTimeout(()=>{try{
 const pipes=S.ents.filter(e=>e.type==='pipe');console.log('pipes',pipes.length);
 for(const e of pipes){const H=pipeHyd(e);console.log(e.id,e.sys,'Ø'+e.d,e.mat.slice(0,12),H?`n=${H.n} ΣV=${H.sum.toFixed(2)} Q=${H.Q.toFixed(2)} v=${H.v.toFixed(2)} src=${H.src} need=${H.need}`:'',sewerChecks(e).map(c=>c.msg.slice(0,40)).join(';'),'clamps',pipeClamps(e).length,'tees',pipeTeesOf(e).length);XT.pipe.build3(e);XT.pipe.panel(e)}
 S.x.pipeLook='real';for(const e of pipes)XT.pipe.build3(e);
 const sp=[];for(const e of pipes)XT.pipe.spec(e,(g,k,o,f)=>{const r={q:0,ids:[],...o};f(r);if(/Хомут|Клипса/.test(o.name))sp.push(o.name+' '+r.q)});console.log(sp.join(' | '));
 const w=S.ents.find(w=>w.type==='wall');const wi=wallInfo(w);const pl=placeOnWall(add(w.a,mul(wi.u,1500)),'wall');
 for(const v of Object.keys(VTRAP)){const e=addEnt({type:'fix',kind:'vtrap',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:{...FIXK.vtrap.cfg(),v}});console.log('vtrap',v,JSON.stringify(portsOf(e).map(q=>[q.d,Math.round(q.z),q.n])),XT.fix.build3(e)?'built':'-',FIXK.vtrap.spec(e)[0][1]);FIXK.vtrap.info(e);FIXK.vtrap.panel(e)}
 console.log('niches',wallNiches(w).map(n=>n.n).join(','));
 const iss=validate();console.log('issues',(iss||[]).filter(x=>/Скорость|Контруклон|выпуска/.test(x.msg||'')).map(x=>x.msg.slice(0,70)).join('\n'));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
