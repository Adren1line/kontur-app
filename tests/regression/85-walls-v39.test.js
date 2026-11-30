setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 const L=LV();const l1=L.list[0],l2=L.list[1];switchLevel(l1.id,true);
 // 1. moldings: column specs, generator around a window, custom layout in 3D and the specification
 const c1=mleCols('* 400 *',2000,100);if(c1.length!==3||Math.abs(c1[1]-400)>1e-9||Math.abs(c1[0]-700)>1e-9)throw new Error('cols '+c1);
 const c2=mleCols('2* *',1000,0);if(Math.abs(c2[0]-666.6667)>0.01)throw new Error('shares');
 const c3=mleCols('авто',3300,100);if(c3.length!==4)throw new Error('auto '+c3.length);
 const win=S.ents.find(e=>e.type==='window'&&e.sill>500);const w=byId(win.host);
 const m=addEnt({type:'molding',host:w.id,side:1,s0:0,s1:Math.round(wallInfo(w).L),mode:'custom',items:[],prof:'ml_40',corner:'miter',R:60,col:'#f2f0ea',layer:'Отделка'});
 const F=mleFace(m);const op=F.ops.find(o=>o.o===win);
 const G=mleGenerate(F,{x0:150,x1:F.L-150,z0:160,z1:F.H-200,rails:[900],cols:['*','* 500 *'],gap:100,vgap:100,ops:'split',opGap:100,wrap:true,wrapOff:60,c:'miter',R:60,railExt:0},40);
 const fr=G.filter(x=>x.k==='f');console.log('generated',G.length,'frames',fr.length,'lines',G.length-fr.length,'window',Math.round(op.x0),Math.round(op.x1),op.z0,op.z1);
 const crosses=fr.filter(f=>!(f.x1<=op.x0-99||f.x0>=op.x1+99||f.z1<=op.z0-99||f.z0>=op.z1+99));
 // only the frame around the window may enclose it
 if(crosses.some(f=>!(f.x0<op.x0&&f.x1>op.x1&&f.z0<op.z0&&f.z1>op.z1)))throw new Error('frame over the window');
 if(!fr.some(f=>f.x0<op.x0&&f.x1>op.x1&&f.z0<op.z0&&f.z1>op.z1))throw new Error('window frame');
 m.items=G.map(it=>mleToS(it,F));const ML=mlLayout(m);console.log('layout',ML.length,(ML.reduce((a,x)=>a+x.len,0)/1000).toFixed(2),'m');
 if(ML.length!==G.length)throw new Error('custom layout');
 const t3=entTris(m,0);if(!t3.length||!t3[0].pos.length)throw new Error('molding 3D');
 // face x ↔ wall s round trip
 const it0=fr[0],back=mleToX(mleToS(it0,F),F);if(Math.abs(back.x0-it0.x0)>0.11||Math.abs(back.z1-it0.z1)>0.11)throw new Error('x/s');
 // 2. outer walls stand on the slab and reach the slab above; partitions do not
 const outer=S.ents.filter(e=>e.type==='wall'&&wallIsOuter(e)),inner=S.ents.filter(e=>e.type==='wall'&&!wallIsOuter(e));
 console.log('outer',outer.length,'inner',inner.length,'tie',JSON.stringify(wallTie(outer.find(w=>w.h<3000))));
 if(outer.length!==6||inner.length<3)throw new Error('outer detection');
 const tie=wallTie(outer.find(w=>w.h<3000));if(Math.abs(tie.below+l1.top)>1e-6||!(tie.above>0))throw new Error('tie');
 if(wallTie(inner[0]).below!==0)throw new Error('partition tie');
 const wz=outer.find(w=>w.h<3000);let z0=1e9;for(const p of entTris(wz,0))for(let i=2;i<p.pos.length;i+=3)z0=Math.min(z0,p.pos[i]);if(Math.abs(z0-l1.top)>0.5)throw new Error('3D wall bottom '+z0);
 wz.base='screed';documentState.docVer++;if(wallTie(wz).below!==0)throw new Error('base screed');delete wz.base;documentState.docVer++;
 // 3. second light: ordinary walls of both levels → walls on two levels, the upper ones gone, the slab cut
 const tall=S.ents.filter(e=>e.type==='wall'&&e.h>5000);for(const t of tall)t.h=2700;
 const up=L.ents[l2.id];for(const t of tall)up.push({...JSON.parse(JSON.stringify(t)),id:S.nextId++,h:2700});documentState.docVer++;
 const n2=up.length;secondLight(tall);
 if(tall.some(t=>t.h!==5700))throw new Error('heights '+tall.map(t=>t.h));
 if(L.ents[l2.id].length!==n2-tall.length)throw new Error('upper walls '+(n2-L.ents[l2.id].length));
 const cuts=withLv(l2.id,()=>slabPierce(S.ents.find(e=>e.type==='slab')));console.log('cuts',cuts.map(c=>c.why).join(','));
 if(cuts.filter(c=>c.why==='wall').length!==3||!cuts.some(c=>c.why==='opening'))throw new Error('slab cuts');
 const sl=withLv(l2.id,()=>entTris(S.ents.find(e=>e.type==='slab'),0));if(!sl.length)throw new Error('slab csg');
 undo();if(tall.some(t=>byId(t.id)&&byId(t.id).h!==2700))throw new Error('undo second light');
 // 4. 3D levels: above the current level hidden by default
 if(lvShow3(l2))throw new Error('upper level shown');if(!lvShow3(l1))throw new Error('current hidden');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
