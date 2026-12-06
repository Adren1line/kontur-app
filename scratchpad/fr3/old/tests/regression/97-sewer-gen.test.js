setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const wt=S.wtypes[0].id;const W=(ax,ay,bx,by)=>addEnt({type:'wall',a:P(ax,ay),b:P(bx,by),th:200,h:2700,z:0,wt,layer:'Стены'});
 W(0,0,2400,0);W(2400,0,2400,2000);W(2400,2000,0,2000);W(0,2000,0,0);
 const F=(kind,x,y,rot,cfg)=>addEnt({type:'fix',kind,p:P(x,y),rot,cfg:Object.assign(FIXK[kind].cfg(),cfg||{}),layer:'Сантехника'});
 const bath=F('bath',950,1900,0);
 F('wcfloor',2150,1900,0);
 const riser=F('riserK',2200,100,Math.PI);
 F('sink',800,100,Math.PI);
 F('washer',1500,100,Math.PI,{});
 documentState.docVer++;
 const r=sewerGenerate();
 if(r.err)throw new Error(r.err);
 console.log('pipes',r.pipes.length,'tee',Math.round(r.teeZ));
 for(const w of r.warn)console.log(' ',w.lvl,w.msg);
 if(r.pipes.length<4)throw new Error('not all fixtures connected: '+r.pipes.length);
 for(const e of r.pipes){
   const M=pipeModules(e);
   console.log(' Ø'+e.d,e.pts.map(p=>Math.round(p.x)+','+Math.round(p.y)+(p.z!=null?'@'+Math.round(p.z):'')).join(' → '),'| bends',M.verts.map(v=>v.els.join('+')).join(' '));
   if(M.verts.some(v=>v.f90))throw new Error('90° bend where 2×45 fits');
   const h=pipeFloorHits(e);if(h.length)throw new Error('crosses: '+h[0].msg);
   const zs=pipeZ(e);for(let i=1;i<zs.length;i++)if(zs[i]>zs[i-1]+0.5)throw new Error('counter-slope');
 }
 // the bath's own line goes around the WC, not under the bath of others
 const bp=r.pipes.find(e=>dist(e.pts[0],portsOf(bath).find(q=>q.s==='k').p)<5);if(!bp)throw new Error('bath not connected');
 // running again replaces the generated pipes
 const n0=S.ents.filter(e=>e.type==='pipe').length;sewerGenerate();if(S.ents.filter(e=>e.type==='pipe').length!==n0)throw new Error('rerun duplicates');
 // a manual pipe straight under the bath is flagged
 const man=addEnt({type:'pipe',sys:'k',mat:'ПП серый (внутренняя)',d:50,pts:[P(300,1300),P(1700,1300)],z:100,slope:0.03,layer:'Сантехника'});
 if(!pipeFloorHits(man).length)throw new Error('pipe under bath not flagged');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
