setTimeout(()=>{try{const fs=require('fs');
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};
 const XF=(m,e)=>{const r=e.rot||0,c=Math.cos(r),s_=Math.sin(r);const p=new Float32Array(m.pos.length);for(let i=0;i<p.length;i+=3){const x=m.pos[i],y=m.pos[i+1];p[i]=e.p.x+x*c-y*s_;p[i+1]=e.p.y+x*s_+y*c;p[i+2]=m.pos[i+2]}return{...m,pos:p}};
 const out=m=>({pos:Array.from(m.pos,v=>Math.round(v)),nor:[],c:m.color,op:m.op,tag:m.tag||''});
 // 1) door in knauf wall: no sheet triangle inside the door opening
 const d=S.ents.find(e=>e.type==='door'&&typeOf(byId(e.host)).kind==='knauf');const w=byId(d.host);const wi=wallInfo(w);
 CAP.length=0;wallLayers3D(w);const wm=CAP.slice();const op=wi.ops[0];
 const inOp=(m)=>{let n=0;for(let i=0;i<m.pos.length;i+=9){let cx=0,cy=0,cz=0;for(let k=0;k<3;k++){cx+=m.pos[i+k*3];cy+=m.pos[i+k*3+1];cz+=m.pos[i+k*3+2]}cx/=3;cy/=3;cz/=3;const t=dot(sub(P(cx,cy),w.a),wi.u);if(t>op.s0+5&&t<op.s1-5&&cz>20&&cz<op.o.h-20)n++}return n};
 console.log('door: sheet tris inside opening',wm.filter(m=>/Листы/.test(m.tag)).reduce((a,m)=>a+inOp(m),0),' insulation',wm.filter(m=>/Минвата/.test(m.tag)).reduce((a,m)=>a+inOp(m),0));
 CAP.length=0;buildDoor3(d);fs.writeFileSync('door2.json',JSON.stringify({m:[...wm,...CAP].map(out),c:[opInfo(d).c.x,opInfo(d).c.y,1000],n:[wi.n.x,wi.n.y]}));
 // 2) flush panel
 S.x.panel.mount='flush';changed();const pn=S.ents.find(e=>e.type==='dev'&&e.kind==='panel');let pw=pn.host!=null?byId(pn.host):S.ents.filter(x=>x.type==='wall').sort((a,b)=>dist(segPt(a.a,a.b,pn.p),pn.p)-dist(segPt(b.a,b.b,pn.p),pn.p))[0];
 console.log('panel host',pn.host,'wall',pw.id,typeOf(pw).kind,'th',pw.th,'niches',JSON.stringify(wallNiches(pw).map(n=>({...n,x0:Math.round(n.x0),x1:Math.round(n.x1)}))));
 CAP.length=0;wallLayers3D(pw);const pm=CAP.slice();CAP.length=0;const L=panelLayout();
 const mbp=MB(xfLocal(pn,0));CAP.length=0;panelMeshes(pn);const pnm=CAP.map(m=>XF(m,pn));CAP.length=0;
 const pm2=pnm;
 fs.writeFileSync('panel.json',JSON.stringify({m:[...pm,...CAP,...pm2].map(out),c:[pn.p.x,pn.p.y,pn.z||1700],n:[wallInfo(pw).n.x,wallInfo(pw).n.y]}));
 // 3) same panel on a knauf wall: move it onto the bathroom partition
 const kw=S.ents.find(x=>x.type==='wall'&&typeOf(x).kind==='knauf');const kwi=wallInfo(kw);const old={p:pn.p,host:pn.host,rot:pn.rot};
 const pl=placeOnWall(add(add(kw.a,mul(kwi.u,600)),mul(kwi.n,kw.th/2+5)),'wall');pn.p=pl.p;pn.rot=pl.rot;pn.host=pl.host;changed();
 const G=gklWall(kw);console.log('knauf niches',G.nich.length,'side',G.nich[0]&&G.nich[0].side,'studs near',G.studs.filter(s=>Math.abs(s.x-G.nich[0].x0)<5||Math.abs(s.x-G.nich[0].x1)<5).length,'lintels',G.tracks.filter(t=>t.kind==='lint').length);
 CAP.length=0;wallLayers3D(kw);const km=CAP.slice();const kn=G.nich[0];const inN=(m)=>{let n=0;for(let i=0;i<m.pos.length;i+=9){let cx=0,cy=0,cz=0;for(let k=0;k<3;k++){cx+=m.pos[i+k*3];cy+=m.pos[i+k*3+1];cz+=m.pos[i+k*3+2]}cx/=3;cy/=3;cz/=3;const t=dot(sub(P(cx,cy),kw.a),kwi.u),sv=dot(sub(P(cx,cy),kw.a),kwi.n);if(t>kn.x0+5&&t<kn.x1-5&&cz>kn.z0+5&&cz<kn.z1-5)n+= (Math.sign(sv)===kn.side?1:0)}return n};
 console.log('knauf: panel-side sheet tris in niche',km.filter(m=>/Листы/.test(m.tag)).reduce((a,m)=>a+inN(m),0),'ins',km.filter(m=>/Минвата/.test(m.tag)).reduce((a,m)=>a+inN(m),0),'studs',km.filter(m=>/Стойки/.test(m.tag)).reduce((a,m)=>a+inN(m),0));
 CAP.length=0;panelMeshes(pn);const pm3=CAP.map(m=>XF(m,pn));fs.writeFileSync('panelk.json',JSON.stringify({m:[...km,...pm3].map(out),c:[pn.p.x,pn.p.y,1700],n:[kwi.n.x,kwi.n.y]}));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
