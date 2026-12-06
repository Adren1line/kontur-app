setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:3000,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 W(P(-100,0),P(4100,0));W(P(4000,-100),P(4000,3100));W(P(4100,3000),P(-100,3000));W(P(0,3100),P(0,-100));
 const C=(pts,z,o={})=>addEnt({type:'ceil',kind:'gkl',pts:pts.map(([x,y])=>P(x,y)),z,gap:o.gap??400,sys:'П112',layers:1,sheet:'ГКЛ',stepB:1000,stepC:500,stepH:900,str:{mat:'pvc',fin:'mat',prof:'shadow',col:'#f4f4f2'},fin:{col:'#f1f0ea'},layer:'Потолки',...o});
 // two plasterboard ceilings at 2600 and 2400 sharing an edge, the rest against walls
 const A=C([[100,100],[2500,100],[2500,2900],[100,2900]],2600),B=C([[2500,100],[3900,100],[3900,2900],[2500,2900]],2400);
 const ra=ceilRuns(A),rb=ceilRuns(B);console.log('runs A',ra.map(r=>r.kind+':'+Math.round(r.len)).join(' '),'| B',rb.map(r=>r.kind+':'+Math.round(r.len)+':'+r.z0+'-'+r.z1).join(' '));
 if(ra.some(r=>r.kind==='free')||rb.some(r=>r.kind==='free'))throw new Error('edges against walls taken as free');
 const bb=ceilBoards(B);if(bb.length!==1||bb[0].z0!==2400||bb[0].z1!==2600||Math.abs(bb[0].len-2800)>1)throw new Error('step board '+JSON.stringify(bb));
 if(ceilBoards(A).length)throw new Error('the higher ceiling also draws the step');
 // one frame for both; separate when asked
 if(ceilGroup(A).length!==2||ceilGroup(B)[0]!==A)throw new Error('joint frame');
 const spec=e=>{const out={};XT.ceil.spec(e,(s,k,o,f)=>{out[k]=out[k]||{q:0,ids:[],name:o.name};f(out[k])});return out};
 const sa=spec(A),sb=spec(B);console.log('sheets A',sa.csГКЛ&&sa.csГКЛ.q,'B',sb.csГКЛ&&sb.csГКЛ.q,'pn A',sa.cpn.q,'box B',sb.cbxГКЛ&&sb.cbxГКЛ.q);
 if(!sa.csГКЛ||sb.csГКЛ)throw new Error('sheets of the joint frame counted by its first ceiling');
 if(!sb.cbxГКЛ||Math.abs(sb.cbxГКЛ.q-0.56)>0.01)throw new Error('step area');
 const pnJoint=sa.cpn.q;A.sep=true;documentState.docVer++;
 if(ceilGroup(A).length!==1||ceilGroup(B).length!==1)throw new Error('separate construction');
 const sa2=spec(A),sb2=spec(B);console.log('separate: sheets A',sa2.csГКЛ.q,'B',sb2.csГКЛ.q,'pn A',sa2.cpn.q,'vs joint',pnJoint);
 if(!sb2.csГКЛ||!(sa2.cpn.q>=pnJoint))throw new Error('separate count');
 delete A.sep;
 // 3. a free edge rises to the slab
 S.ents.splice(S.ents.indexOf(B),1);documentState.docVer++;
 const fr=ceilBoards(A);console.log('free boards',fr.map(b=>b.kind+':'+Math.round(b.len)+':'+b.z0+'-'+b.z1).join(' '));
 if(fr.length!==1||fr[0].kind!=='free'||fr[0].z1!==3000)throw new Error('free edge board');
 // 4. corners: chamfer, notch, round
 const sq=[P(0,0),P(2000,0),P(2000,2000),P(0,2000)];
 const ch=ceilCorners(sq,{out:'chamfer',rOut:300,in:'none',rIn:0});const nt=ceilCorners(sq,{out:'notch',rOut:300,in:'none',rIn:0});const rd=ceilCorners(sq,{out:'round',rOut:300,in:'none',rIn:0});
 const ar=q=>Math.abs(polyArea(q))/1e6;console.log('areas chamfer',ar(ch.pts).toFixed(4),'notch',ar(nt.pts).toFixed(4),'round',ar(rd.pts).toFixed(4),'curved',nt.curved.toFixed(3),rd.curved.toFixed(3));
 if(Math.abs(ar(ch.pts)-(4-4*0.045))>1e-3)throw new Error('chamfer area');
 if(Math.abs(ar(nt.pts)-(4-4*Math.PI*0.09/4))>2e-3)throw new Error('notch area');
 if(Math.abs(ar(rd.pts)-(4-4*(0.09-Math.PI*0.09/4)))>2e-3)throw new Error('round area');
 // 5. shadow gap: the sheet stops 10 mm short of the wall along the profile
 A.pts=[P(100,100),P(3900,100),P(3900,2900),P(100,2900)];addEnt({type:'trim',kind:'shadowC',pts:[P(100,100),P(3900,100)],closed:false,layer:'Отделка'});
 const op=ceilOutline(A);const y0=Math.min(...op.map(p=>p.y));console.log('shadow gap: edge at',y0);if(Math.abs(y0-110)>0.5)throw new Error('shadow gap');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
