setTimeout(()=>{try{meshGroup=(m)=>m;const OX=300000;
 // a box against nothing 1200×600×2400, gas block
 const e=addEnt(newSolid([P(OX,0),P(OX+1200,0),P(OX+1200,600),P(OX,600)],0,2400,'aer','Короб'));
 let Q=solidCalc(e);console.log('box V',Q.parts[0].V.toFixed(3),'kg',Math.round(Q.mass),'faces',Q.faces.length);
 if(Math.abs(Q.parts[0].V-1.728)>1e-6)throw new Error('volume');
 // front face (normal −y): tag f1:s0 (edge from (0,0) to (1200,0))
 const front=solidFaces(e).find(f=>f.n[1]<-0.9);console.log('front',front.tag,(front.area/1e6).toFixed(3));
 // niche 600×900, 300 deep, centred, bottom at 900: cut
 const F=faceFrame(front);const c=face2D(front).bb;const cu=(c.x0+c.x1)/2;
 solidPushRect(e,front.tag,cu,c.y0+900+450,600,900,-300);
 Q=solidCalc(e);console.log('after niche V',Q.parts[0].V.toFixed(4),'expect',(1.728-0.6*0.9*0.3).toFixed(4));if(Math.abs(Q.parts[0].V-(1.728-0.162))>1e-4)throw new Error('niche');
 // shelf inside the niche: on the niche back face add 300 deep 600×40 — of oak
 const back=solidFaces(e).find(f=>f.n[1]<-0.9&&f.tag!==front.tag&&Math.abs(f.c[1]-300)<1);console.log('niche back',back&&back.tag);
 const bb=face2D(back).bb;solidPushRect(e,back.tag,(bb.x0+bb.x1)/2,(bb.y0+bb.y1)/2,600,40,300,'add','oak');
 Q=solidCalc(e);console.log('parts',Q.parts.map(p=>p.mat+':'+p.V.toFixed(4)+'/'+Math.round(p.kg)).join(' '));if(!Q.parts.some(p=>p.mat==='oak'&&Math.abs(p.V-0.6*0.04*0.3)<1e-5))throw new Error('shelf');
 // push the whole top face up by 300 (extension) and reinforcement insert from the right side
 const top=solidFaces(e).find(f=>f.n[2]>0.9&&f.mat==='aer'&&f.c[2]>2300);solidPushFace(e,top.tag,300);
 const right=solidFaces(e).find(f=>f.n[0]>0.9&&f.mat==='aer');const rb=face2D(right).bb;solidPushRect(e,right.tag,(rb.x0+rb.x1)/2,(rb.y0+rb.y1)/2,400,400,-100,'ins','ply');
 Q=solidCalc(e);console.log('after top+ins',Q.parts.map(p=>p.mat+(p.ins?'(ins)':'')+':'+p.V.toFixed(4)).join(' '),'bbz',Q.bb.mx[2]);
 if(Q.bb.mx[2]!==2700)throw new Error('push face');if(!Q.parts.some(p=>p.ins))throw new Error('insert');
 // tile on the front, point
 e.fin={[front.tag]:{k:'tile',tw:600,th:1200,j:2,col:'#ddd',start:'center'}};e.pts=[{kind:'sock',p:[OX+300,0,300],n:[0,-1,0],face:front.tag}];solidTouch(e);
 Q=solidCalc(e);console.log('fins',Q.fins.map(f=>f.n+' '+f.A.toFixed(2)+'m² '+f.pcs+'pcs cut '+f.cut).join(' | '),'mass',Math.round(Q.mass));
 // framed variant: GKL box mass/sheets
 const g=addEnt(newSolid([P(OX+3000,0),P(OX+4000,0),P(OX+4000,400),P(OX+3000,400)],900,2400,'gklf','Короб ГКЛ'));const G=solidCalc(g);console.log('gkl box',G.parts.map(p=>`A=${p.A.toFixed(2)} sheets=${p.sheets} kg=${Math.round(p.kg)}`).join(' '));
 if(!(G.parts[0].sheets>=2))throw new Error('sheets');
 const rows=[];XT.solid.spec(e,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name+' = '+r.q+' '+o.u)});XT.solid.spec(g,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name+' = '+r.q+' '+o.u)});console.log(' '+rows.join('\n '));
 const ms=XT.solid.build3(e);console.log('meshes',ms.length,'parts',XT.solid.parts3(e).length);
 // move / mirror keep the volume
 const n={...e};XT.solid.map(n,e,p=>P(2*OX-p.x,p.y),0);n.id=-5;const V1=solidCalc(e).parts.reduce((a,p)=>a+p.V,0),V2=solidCalc(n).parts.reduce((a,p)=>a+p.V,0);console.log('mirror V',V1.toFixed(4),V2.toFixed(4));if(Math.abs(V1-V2)>1e-4)throw new Error('mirror');
 const D={box:ms.map(m=>({pos:Array.from(m.pos),nor:null,color:m.color,op:m.op}))};require('fs').writeFileSync('v25_solid.json',JSON.stringify(D));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
