setTimeout(()=>{try{const out={};const dump=(k,ms)=>{out[k]=ms.map(m=>({pos:Array.from(m.pos),nor:m.smooth?Array.from(smoothNormals(m.pos)):null,color:m.color,op:m.op}))};
 meshGroup=(m)=>m;const OX=60000;
 // L-shaped pair of walls with rounded outer and inner corner
 const wa=addEnt({type:'wall',a:P(OX,0),b:P(OX+4000,0),th:200,h:2700,z:0,wt:S.curWt,layer:'Стены',rnd:{1:{out:180,in:150}}});
 const wb=addEnt({type:'wall',a:P(OX+4000,0),b:P(OX+4000,3000),th:200,h:2700,z:0,wt:S.curWt,layer:'Стены'});documentState.docVer++;
 const A=wallInfo(wa),B=wallInfo(wb);console.log('lp vertices',A.lp.length,B.lp.length,'fills',A.fills.length+B.fills.length);
 if(A.lp.length<6||B.lp.length<6)throw new Error('outer corner not rounded');if(A.fills.length+B.fills.length!==1)throw new Error('inner fillet missing');
 // the rounded outer corner: no wall point farther than R*(√2−1) behind the sharp corner
 const sharp=P(OX+4100,-100);const dmin=Math.min(...[...A.poly,...B.poly].map(p=>dist(p,sharp)));console.log('closest to sharp corner',dmin.toFixed(1));if(dmin<180*(Math.SQRT2-1)*0.9)throw new Error('corner still sharp');
 // arch opening in the first wall
 const op=addEnt({type:'opening',host:wa.id,t:1500,...opDefaults(),shape:'arch',w:1000,h:2300});documentState.docVer++;
 const fills=openingFills(op,1500);console.log('arch fills',fills.length,'area',opArea(op).toFixed(3),'rect',(1*2.3).toFixed(3),'reveal',JSON.stringify(opReveal(op)));
 if(!fills.length||opArea(op)>=2.3)throw new Error('arch geometry');
 for(const sh of Object.keys(OPSHAPE)){const o={...op,shape:sh,r:sh==='rect'?150:0};const pts=opOutline(o);if(pts.length<4)throw new Error('outline '+sh);const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);if(Math.min(...xs)<-o.w/2-0.5||Math.max(...xs)>o.w/2+0.5||Math.max(...zs)>o.h+0.5)throw new Error('outline out of box '+sh)}
 const g=build3(wa);console.log('wall 3D groups',g.length);dump('walls',[...g,...build3(wb)]);
 const rows=[];XT.opening.spec(op,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name+' ×'+r.q)});console.log(rows.join(' | '));if(!rows.some(r=>/арочный/.test(r)))throw new Error('arch spec');
 console.log('checks',JSON.stringify(openingChecks(op)));
 // ceiling with rounded corners (L-shaped: one inner corner)
 const c=addEnt({type:'ceil',kind:'gkl',pts:[P(OX,5000),P(OX+4000,5000),P(OX+4000,7000),P(OX+2000,7000),P(OX+2000,9000),P(OX,9000)],z:2600,gap:150,sys:'П 113',layers:1,sheet:'ГКЛ',rOut:500,rIn:300,layer:'Потолки'});documentState.docVer++;
 console.log('ceiling pts',c.pts.length,'→',ceilPts(c).length,'curved m',ceilCurvedLen(c).toFixed(2),'area',ceilLayout(c).A.toFixed(2));
 if(ceilPts(c).length<=c.pts.length||!(ceilCurvedLen(c)>0))throw new Error('ceiling rounding');
 const cr=[];XT.ceil.spec(c,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);cr.push(o.name)});if(!cr.some(n=>/гнутый/.test(n)))throw new Error('ceiling spec');

 require('fs').writeFileSync('v22_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
