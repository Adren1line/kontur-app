setTimeout(()=>{try{const fs=require('fs');
 if(!V3.inited)init3D();sync3D(true);V3.ctl.target=new THREE.Vector3(1900,2100,1000);V3.cam.position.set(1900-9000,2100-11000,9000);
 const C=cutCfg();C.mode='cut';C.h=400;render3Main();
 const scales=[...V3.objs.values()].map(o=>o.obj.scale.z).filter(z=>z!==1&&z!==undefined);console.log('scaled objects',scales.length,'cutIds',[...V3.cutIds].map(id=>byId(id).type+id).join(' '));
 const d=S.ents.find(e=>e.type==='door'&&e.host===1);console.log('door w,h unchanged',d.w,d.h,'in cut set',V3.cutIds.has(d.id));
 console.log('cutAbove high',cutAbove({object:V3.objs.get(1).obj,point:{z:1500}}),'low',cutAbove({object:V3.objs.get(1).obj,point:{z:200}}),'other wall',cutAbove({object:V3.objs.get(3).obj,point:{z:1500}}));
 // plain wall niche for flush panel
 S.x.panel.mount='flush';changed();sync3D(true);const pn=S.ents.find(e=>e.type==='dev'&&e.kind==='panel');const pw=S.ents.filter(x=>x.type==='wall').sort((a,b)=>dist(segPt(a.a,a.b,pn.p),pn.p)-dist(segPt(b.a,b.b,pn.p),pn.p))[0];
 const CAP=[];const _bg=boxesGroup;boxesGroup=(xf,fn,o)=>{const mb=MB(xf);fn(mb);CAP.push(...mb.meshes());return _bg(xf,fn,o)};
 build3(pw);const wi=wallInfo(pw);const n=wallNiches(pw)[0];let inside=0;for(const m of CAP)for(let i=0;i<m.pos.length;i+=9){let cx=0,cy=0,cz=0;for(let k=0;k<3;k++){cx+=m.pos[i+k*3];cy+=m.pos[i+k*3+1];cz+=m.pos[i+k*3+2]}cx/=3;cy/=3;cz/=3;const t=dot(sub(P(cx,cy),pw.a),wi.u),sv=dot(sub(P(cx,cy),pw.a),wi.n);if(t>n.x0+5&&t<n.x1-5&&cz>n.z0+5&&cz<n.z1-5&&Math.sign(sv)===n.side&&Math.abs(sv)>pw.th/2-n.depth+2)inside++}
 console.log('plain wall: tris inside panel niche',inside,'(niche',Math.round(n.x0),Math.round(n.x1),'side',n.side,'depth',n.depth,')','wall key has niche',/\[\[\d/.test(key3(pw)));
 // export scene for visual check with clip flag
 boxesGroup=_bg;const CAP2=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP2.push(...ms);return _mg(ms,o)};
 S.x.panel.mount='surface';changed();sync3D(true);render3Main();
 const scene=[];const R=cutPlan();
 for(const e of S.ents){if(!['wall','door','window','ceil','fix','dev'].includes(e.type))continue;if(R.get(e.id)==='hide')continue;if(e.type==='dev'&&e.kind!=='panel')continue;CAP.length=0;CAP2.length=0;boxesGroup=(xf,fn,o)=>{const mb=MB(xf);fn(mb);CAP.push(...mb.meshes());return _bg(xf,fn,o)};
   try{if(e.type==='fix'||e.type==='dev'){const mb=MB(xfLocal(e,0));if(e.type==='fix')FIXK[e.kind].build(mb,e);CAP.push(...mb.meshes());if(e.type==='dev'){CAP2.length=0;panelMeshes(e);const r_=e.rot||0,c_=Math.cos(r_),s_=Math.sin(r_);for(const m of CAP2){const p=new Float32Array(m.pos.length);for(let i=0;i<p.length;i+=3){const x=m.pos[i],y=m.pos[i+1];p[i]=e.p.x+x*c_-y*s_;p[i+1]=e.p.y+x*s_+y*c_;p[i+2]=m.pos[i+2]}CAP.push({...m,pos:p})}}}else build3(e)}catch(err){console.log('build fail',e.type,err.message)}
   boxesGroup=_bg;const clip=V3.cutIds.has(e.id)?400:0;for(const m of [...CAP,...(e.type==='door'||e.type==='window'?CAP2:[])])scene.push({pos:Array.from(m.pos,v=>Math.round(v)),nor:m.smooth?Array.from(smoothNormals(m.pos),v=>Math.round(v*1000)/1000):[],c:m.color,op:m.op,clip})}
 CAP2.length=0;V3.capKey=null;cutCaps(V3.cutIds,400);for(const m of CAP2)scene.push({pos:Array.from(m.pos,v=>Math.round(v)),nor:[],c:m.color,op:m.op,clip:0});
 fs.writeFileSync('cut2.json',JSON.stringify({m:scene,c:[1900,2100,600],e:[1900-9000,2100-11000,9000]}));console.log('exported',scene.length,'caps',CAP2.length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
