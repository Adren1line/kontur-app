setTimeout(()=>{try{const fs=require('fs');
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};
 const out=m=>({pos:Array.from(m.pos,v=>Math.round(v)),nor:m.smooth?Array.from(smoothNormals(m.pos),v=>Math.round(v*1000)/1000):[],c:m.color,op:m.op,tag:m.tag||''});
 const ex=S.ents.find(e=>e.type==='fix'&&e.kind==='wcinst');let g=instGeo(ex);
 console.log('SAMPLE mode',g.mode,'sup',g.sup.kind,g.sup.txt,'reinf',g.reinf,'y0',g.y0,'yF',g.yF,'ft',g.ft,'toFinish',g.toFinish);
 console.log(' spec',FIXK.wcinst.spec(ex).map(x=>x[1]+(x[2]?' ×'+x[2]+(x[3]||''):'')).join(' | '));
 console.log(' issues',validate().filter(x=>x.id===ex.id).map(x=>x.lvl+':'+x.msg.slice(0,80)));
 // masonry wall
 const mw=S.ents.find(w=>w.type==='wall'&&typeOf(w).kind!=='knauf');const mwi=wallInfo(mw);
 const pl=placeOnWall(add(add(mw.a,mul(mwi.u,mwi.L/2)),mul(mwi.n,mw.th/2+5)),'wall');
 const e2=addEnt({type:'fix',kind:'wcinst',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:{...FIXK.wcinst.cfg(),mount:'wall'},layer:ensureLayer('Сантехника')});g=instGeo(e2);
 console.log('MASONRY mode',g.mode,'sup',g.sup.kind,'reinf',g.reinf,'y0',g.y0);
 e2.cfg.mount='in';g=instGeo(e2);console.log(' in requested on masonry -> mode',g.mode,'wantIn',g.wantIn);
 // thick framed partition: make a knauf type with big cavity
 const KT=S.wtypes.find(t=>t.kind==='knauf');const big={...JSON.parse(JSON.stringify(KT)),id:'wt_big',name:'Перегородка под инсталляцию'};
 const sysK=Object.keys(KN);let best=null;for(const k of sysK){for(const p of (KN[k].profs||[])){const t={...big,sys:k,prof:p,auto:false};try{const ct=computeType(t);const fr=ct.layers.filter(l=>l.frame).reduce((a,l)=>a+l.th,0);if(!best||fr>best.fr)best={t,fr,th:ct.total}}catch(err){}}}
 console.log('best knauf cavity',best.t.sys,best.t.prof,'cavity',best.fr,'th',best.th);S.wtypes.push(best.t);
 const A=P(4000,-3000),B=P(6000,-3000);const kw=addEnt({type:'wall',a:A,b:B,th:best.th,h:2700,z:0,wt:best.t.id,layer:ensureLayer('Стены'),fa:{k:'tile',col:'#ddd'},fb:{k:'paint',col:'#fff'}});changed();
 const kwi=wallInfo(kw);const pl2=placeOnWall(add(add(kw.a,mul(kwi.u,1000)),mul(kwi.n,kw.th/2+5)),'wall');
 const e3=addEnt({type:'fix',kind:'wcinst',p:pl2.p,rot:pl2.rot,host:pl2.host,z:0,cfg:{...FIXK.wcinst.cfg()},layer:ensureLayer('Сантехника')});changed();g=instGeo(e3);
 console.log('IN-KNAUF mode',g.mode,'faceTh',g.faceTh,'cavity',g.cavity,'ft(tile)',g.ft,'y0',g.y0,'yF',g.yF,'fb',g.fb,'sup',g.sup.kind,'reinf',g.reinf);
 const G=gklWall(kw);console.log(' niches',G.nich.map(n=>n.n+(n.noFrame?'(hole)':'')+' d'+Math.round(n.depth)+' skip'+(n.skip||0)).join(', '),'studs',G.studs.length,'lintels',G.tracks.filter(t=>t.kind==='lint').length);
 const plateY=(()=>{const mb=MB();FIXK.wcinst.build(mb,e3);const m=mb.meshes().find(x=>x.tag==='Клавиша смыва');let mn=1e9;for(let i=1;i<m.pos.length;i+=3)mn=Math.min(mn,m.pos[i]);return mn})();console.log(' plate back face at local y',plateY,'= y0',g.y0);
 e3.cfg.finTh='40';g=instGeo(e3);console.log(' manual finish 40 -> y0',g.y0,'toFinish',g.toFinish);e3.cfg.finTh='';
 console.log(' issues',validate().filter(x=>x.id===e3.id).map(x=>x.lvl+':'+x.msg.slice(0,90)));
 // solid wall behind the partition
 const bw=addEnt({type:'wall',a:P(4000,-3000-kw.th/2-60-100),b:P(6000,-3000-kw.th/2-60-100),th:200,h:2700,z:0,wt:mw.wt,layer:ensureLayer('Стены')});changed();
 g=instGeo(e3);console.log(' with brick wall behind: sup',g.sup.kind,g.sup.txt,'reinf',g.reinf, 'wside',g.wside);
 // sheet holes check: face sheets keep only small holes
 CAP.length=0;wallLayers3D(kw);const wm=CAP.slice();CAP.length=0;
 const mb3=MB(xfLocal(e3,0));FIXK.wcinst.build(mb3,e3);const im=mb3.meshes();
 fs.writeFileSync('instin.json',JSON.stringify({m:[...wm,...im].map(out),c:[e3.p.x,e3.p.y,800],n:[kwi.n.x*g.wside,kwi.n.y*g.wside]}));
 // reinforcement render: sample wall mode
 const mb4=MB(xfLocal(ex,0));FIXK.wcinst.build(mb4,ex);const exw=byId(ex.host);CAP.length=0;wallLayers3D(exw);const exwm=CAP.slice();const exwi=wallInfo(exw);const sg=Math.sign(dot(sub(ex.p,exw.a),exwi.n));
 fs.writeFileSync('instwall.json',JSON.stringify({m:[...exwm,...mb4.meshes()].map(out),c:[ex.p.x,ex.p.y,1100],n:[exwi.n.x*sg,exwi.n.y*sg]}));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
