setTimeout(()=>{try{const fs=require('fs');
 const kw=S.ents.find(w=>w.type==='wall'&&typeOf(w).kind==='knauf'&&!hosted(w.id).length&&wallInfo(w).L>1500);const mw=S.ents.find(w=>w.type==='wall'&&typeOf(w).kind!=='knauf');
 console.log('knauf wall',kw.id,typeOf(kw).name,'layers',computeType(typeOf(kw)).layers.map(l=>l.cls+':'+l.th).join(' '));console.log('masonry',mw.id,computeType(typeOf(mw)).layers.map(l=>l.cls+':'+l.th).join(' '));
 // command: paint side A of knauf wall
 const kwi=wallInfo(kw);const pA=add(add(kw.a,mul(kwi.u,kwi.L/2)),mul(kwi.n,kw.th/2+30));
 run('finish');const B=brush();B.mode='side';B.k='paint';B.ral='RAL 7044';B.col='#cac4b0';deliverPoint(pA);console.log('side A paint',JSON.stringify(kw.fa));
 // zone veneer flush on same side, 300..1300, 0..2400 (z1 from brush)
 B.mode='zone';B.k='veneer';B.ral='';B.col='#a7764a';B.mount='flush';B.sub='Фанера';B.joint='shadow';B.z0=0;B.z1=2400;
 deliverPoint(add(add(kw.a,mul(kwi.u,300)),mul(kwi.n,kw.th/2+30)));deliverPoint(add(add(kw.a,mul(kwi.u,1300)),mul(kwi.n,kw.th/2+30)));endCmd();
 const z=kw.zones[0];let C=zoneCalc(kw,z);console.log('zone',z.x0,z.x1,z.z0,z.z1,'side',z.side,'flush R',C.R,'fb',C.fb,'gap',C.gap,'subs',C.subs.map(x=>x[0]).join('+'),'rest',C.rest,'short',C.short);
 const G=gklWall(kw);console.log(' niches',G.nich.filter(n=>n.zone).length,'studs unchanged?',G.studs.length);
 // sheet triangles inside the zone on that side must be absent
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};wallLayers3D(kw);const wm=CAP.slice();meshGroup=_mg;
 let inside=0;for(const m of wm.filter(m=>/Листы/.test(m.tag)))for(let i=0;i<m.pos.length;i+=9){let cx=0,cy=0,cz=0;for(let k=0;k<3;k++){cx+=m.pos[i+k*3];cy+=m.pos[i+k*3+1];cz+=m.pos[i+k*3+2]}cx/=3;cy/=3;cz/=3;const t=dot(sub(P(cx,cy),kw.a),kwi.u),sv=dot(sub(P(cx,cy),kw.a),kwi.n);if(t>z.x0+5&&t<z.x1-5&&cz>z.z0+5&&cz<z.z1-5&&Math.sign(sv)===z.side)inside++}
 console.log(' side-A sheet tris in zone',inside,'tags',[...new Set(wm.map(m=>m.tag))].filter(t=>/Подложка|Панель|Профиль|Отделка/.test(t)).join(' | '));
 // other substrate families
 for(const f of ['ГКЛ/ГВЛ','МДФ','ОСП','Авто']){z.sub=f;C=zoneCalc(kw,z);console.log('  sub',f,'->',C.subs.map(x=>x[0]).join('+')||'—','rest',C.rest)}z.sub='Фанера';
 // masonry flush -> short
 const mwi=wallInfo(mw);mw.zones=[newZone({w:mw,wi:mwi,side:1},500,1500,0,2000,{...B})];C=zoneCalc(mw,mw.zones[0]);console.log('masonry flush R',C.R,'short',C.short,'removed',C.removed.map(l=>l.m).join('+'));
 mw.zones[0].mount='surface';C=zoneCalc(mw,mw.zones[0]);console.log('masonry surface outer',C.outer);
 mw.zones.push(newZone({w:mw,wi:mwi,side:1},2000,3000,0,1500,{k:'tile',col:'#ddd',joint:'tile',mount:'surface'}));changed();
 console.log('issues',validate().filter(x=>/вровень|глубины/.test(x.msg)).map(x=>x.lvl+':'+x.msg.slice(0,70)));
 // spec
 const rows=[];const put=(m,k,init,f)=>{const r={...init,q:0,ids:[]};f(r);rows.push(r.name+' = '+(Math.round(r.q*100)/100)+' '+r.u)};zonesSpec(kw,put,null);zonesSpec(mw,put,null);console.log('spec\n  '+rows.join('\n  '));
 console.log('base A area deduction',zonesArea(kw,1).toFixed(2));
 // installation on a veneer zone: plate at panel face
 mw.zones[0].mount='flush';changed();
 const wi2=wallInfo(mw);const pl=placeOnWall(add(add(mw.a,mul(wi2.u,1000)),mul(wi2.n,mw.th/2+5)),'wall');const ins=addEnt({type:'fix',kind:'wcinst',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:{...FIXK.wcinst.cfg(),mount:'wall'},layer:ensureLayer('Сантехника')});
 let g=instGeo(ins);console.log('inst over flush-veneer(short) ft',g.ft,'| zone side',mw.zones[0].side,'inst side',g.wside);
 // render: knauf wall with zone
 CAP.length=0;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};wallLayers3D(kw);meshGroup=_mg;
 fs.writeFileSync('finz.json',JSON.stringify({m:CAP.map(m=>({pos:Array.from(m.pos,v=>Math.round(v)),nor:[],c:m.color,op:m.op,tag:m.tag||''})),c:[add(kw.a,mul(kwi.u,800)).x,add(kw.a,mul(kwi.u,800)).y,1200],n:[kwi.n.x,kwi.n.y]}));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
