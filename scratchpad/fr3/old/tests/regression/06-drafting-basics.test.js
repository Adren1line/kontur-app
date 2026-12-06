setTimeout(()=>{try{
 meshGroup=(m)=>({meshes:m,add(){},traverse(){},position:{set(){},z:0},rotation:{z:0},userData:{}});
 const chk=(n,g)=>{let b=0,c=0;for(const m of g.meshes)for(const v of m.pos){c++;if(!isFinite(v))b++}console.log(n,'verts',c/3,'NaN',b)};
 const run=(name,pts,inputs=[])=>{startCmd(name);for(const x of inputs)finishIf(commandsState.cmd.onInput(x));for(const p of pts){if(!commandsState.cmd)break;deliverPoint(p)}if(commandsState.cmd)endCmd()};
 const knw=S.ents.find(e=>e.type==='wall'&&e.wt==='wt_c112w');const wi=wallInfo(knw);const P2=(t,d)=>add(add(knw.a,mul(wi.u,t)),mul(wi.n,d));
 const gas=S.ents.find(e=>e.type==='wall'&&e.wt==='wt_gb');const wg=wallInfo(gas);const G2=(t,d)=>add(add(gas.a,mul(wg.u,t)),mul(wg.n,d));
 const n0=S.ents.length;
 run('reinf',[P2(500,60),P2(500,700)]);           // console on GKL (post)
 run('reinf',[G2(2000,150),G2(2000,650)]);         // console on gas concrete (anchor)
 run('reinf',[P2(100,40),P2(2700,40)]);           // horizontal tube beyond wall bounds
 run('reinf',[P2(1000,40),P2(1000,40)],['к']);     // forced console
 const add_=S.ents.slice(n0);console.log(add_.map(e=>e.orient+':'+(e.fix||'')+':t='+Math.round(e.t??e.t0)+'..'+Math.round(e.t1??0)+':out='+Math.round(e.out||0)).join(' | '));
 for(const e of add_){prims(e);keyPts(e);gripsOf(e).forEach(g=>g.apply(e,add(g.p,P(10,10))));chk('r'+e.orient,build3(e));S.sel=new Set([e.id]);updateProps();odFormHtml(e)}
 const c1=add_[0];c1.top.on=true;c1.top.w=1400;documentState.docVer++;chk('with top',build3(c1));XT.reinf.action(c1,'consload');const L=S.ents.find(x=>x.src===c1.id);const r=loadCheck(L);console.log('GKL post console:',r.verdict,Math.round(r.u*100)+'%',r.support);r.lines.forEach(l=>console.log('   ',l[0],l[1]));
 // second console sharing
 const c1b=JSON.parse(JSON.stringify(c1));c1b.id=S.nextId++;c1b.t=c1.t+1100;c1b.top.on=false;S.ents.push(c1b);documentState.docVer++;const r2=loadCheck(L);console.log('two consoles:',r2.verdict,Math.round(r2.u*100)+'%',r2.support);
 const c2=add_[1];XT.reinf.action(c2,'consload');const L2=S.ents.find(x=>x.src===c2.id);L2.kg=60;const r3=loadCheck(L2);console.log('gas anchor:',r3.verdict,Math.round(r3.u*100)+'%',r3.support);r3.lines.forEach(l=>console.log('   ',l[0],l[1]));
 c1.fix='anchor';documentState.docVer++;console.log('gkl anchor:',loadCheck(L).verdict);
 documentState.docVer++;render();renderSpec();console.log(validate().filter(i=>byId(i.id).type==='reinf').map(i=>i.msg).join(' / ')||'no reinf issues');
 console.log('ALL OK');
}catch(e){console.error('TEST ERR',e)}},300);
