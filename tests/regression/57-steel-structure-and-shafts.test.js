setTimeout(()=>{try{meshGroup=(m)=>m;const OX=200000;
 for(const c of structClashes())console.log('dbg',JSON.stringify({a:structBox(c.a),z:[c.b.sill,c.b.h,c.b.type]}).slice(-200));console.log('sample clashes',structClashes().map(c=>c.msg).join(' | ')||'none');
 // every catalogue section: closed outline inside its b×h box, positive mass
 for(const fam of Object.keys(STEEL))for(const sz of sizesOf(fam)){const s=steelSection(fam,sz);const xs=s.outer.map(p=>p[0]),ys=s.outer.map(p=>p[1]);
  if(!(s.kgm>0)||Math.max(...xs)-Math.min(...xs)>s.b+0.5||Math.max(...ys)-Math.min(...ys)>s.h+0.5)throw new Error('section '+fam+' '+sz)}
 console.log('□120×120×5',steelSection('sq','120×120×5').kgm,'kg/m; Ø159×6',steelSection('pipe','159×6').kgm,'kg/m; 2[20П',steelSection('ch2','20П').kgm);
 // walls with a window and a door
 const wa=addEnt({type:'wall',a:P(OX,0),b:P(OX+6000,0),th:200,h:2700,z:0,wt:S.curWt,layer:'Стены'});
 const win=addEnt({type:'window',host:wa.id,t:2000,w:1200,h:1500,sill:900,cfg:defWinCfg(1200),layer:'Окна'});
 const dr=addEnt({type:'door',host:wa.id,t:4500,w:900,h:2100,cfg:defDoorCfg(),layer:'Двери'});
 // steel column next to the window: fine
 const c1=addEnt({type:'col',p:P(OX+1200,0),rot:0,shape:'rect',w:300,d:300,h:2700,z:0,mat:'steel',st:{fam:'ik',size:'25К1',fire:'paint'},layer:'Конструкции'});XT.col.onSet(c1,'',null);changed();
 if(!byId(c1.id))throw new Error('column next to window rejected');console.log('col',c1.w+'×'+c1.d,colPoly(c1).length);
 // move it into the window: rolled back
 pushUndo();c1.p=P(OX+2000,0);changed();console.log('after move into window, x =',byId(c1.id).p.x-OX);if(byId(c1.id).p.x-OX!==1200)throw new Error('clash not rolled back');
 // new column inside the window: rejected by the guard
 const n0=S.ents.length;addEnt({type:'col',p:P(OX+1900,0),rot:0,shape:'rect',w:400,d:400,h:2700,z:0,mat:'rc',rebar:{n:4,d:16,cover:25},layer:'Конструкции'});
 if(S.ents.length!==n0)throw new Error('column in window accepted');
 console.log('clashOfNew',clashOfNew({type:'col',p:P(OX+4500,0),rot:0,shape:'round',w:300,d:300,h:2700,z:0,mat:'rc'}));
 // steel beam over the door, bottom below the door head: rejected; raised: fine
 const nb=S.ents.length;addEnt({type:'beam',a:P(OX+3500,0),b:P(OX+5500,0),w:150,h:300,zt:2300,mat:'steel',st:{fam:'ib',size:'30Б1',fire:'paint'},layer:'Конструкции'});
 if(S.ents.length!==nb)throw new Error('beam through door accepted');
 const bm=addEnt({type:'beam',a:P(OX+3500,0),b:P(OX+5500,0),w:150,h:300,zt:2700,mat:'steel',st:{fam:'ib',size:'30Б1',fire:'paint'},layer:'Конструкции'});XT.beam.onSet(bm,'',null);changed();
 if(!byId(bm.id))throw new Error('beam above the door rejected');console.log('beam',beamName(bm),'bottom',bm.zt-bm.h);
 // a window raised into the beam is rolled back too
 pushUndo();dr.h=2500;changed();console.log('door h after edit',byId(dr.id).h);if(byId(dr.id).h!==2100)throw new Error('door into beam accepted');
 // 3D and specification
 const m1=XT.col.build3(c1),m2=XT.col.parts3(c1),m3=XT.beam.build3(bm);console.log('3D tags',[...new Set([...m2,...m3].map(m=>m.tag))].join(' | '));
 for(const [fam,sz] of [['pipe','159×6'],['sq','160×160×6'],['ch2','20П']]){c1.st={fam,size:sz,fire:'gkl'};XT.col.onSet(c1,'',null);if(!XT.col.build3(c1).length)throw new Error('3D '+fam)}
 c1.st={fam:'ik',size:'25К1',fire:'paint'};XT.col.onSet(c1,'',null);
 const rows=[];const put=(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name+' = '+r.q+' '+o.u)};XT.col.spec(c1,put);XT.beam.spec(bm,put);console.log(' '+rows.join('\n '));
 if(!rows.some(r=>/25К1.*= 1\d\d кг/.test(r)))throw new Error('steel mass');
 // timber and brick presets
 const cw={type:'col',mat:'wood',bs:'200×200',shape:'rect',w:1,d:1};XT.col.onSet(cw,'',null);const cb={type:'col',mat:'brick',bs:'380×510',w:1,d:1};XT.col.onSet(cb,'',null);console.log('wood',cw.w+'×'+cw.d,'brick',cb.w+'×'+cb.d);if(cb.d!==510)throw new Error('brick preset');
 // galvanised shaft
 const vs=addEnt({type:'vshaft',...vsDefaults('galv'),p:P(OX+800,3000),rot:0,layer:ensureLayer('Вентиляция')});
 console.log('galv layout',JSON.stringify(vsLayout(vs).cells.map(c=>[c.x0,c.x1])),'sheet',gvSheet(vs),'mm');
 if(gvSheet(vs)<0.8)throw new Error('fire-rated shaft sheet');vs.ins='none';if(gvSheet(vs)!==0.7)throw new Error('sheet by size '+gvSheet(vs));vs.ins='fire';
 const ms=[...XT.vshaft.build3(vs),...XT.vshaft.parts3(vs)];console.log('shaft tags',[...new Set(ms.map(m=>m.tag))].join(' | '));
 const sr=[];XT.vshaft.spec(vs,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);sr.push(o.name+' = '+r.q+' '+o.u)});console.log(' '+sr.join('\n '));
 if(!sr.some(r=>/оцинкованная/.test(r)))throw new Error('galv spec');
 for(const k of ['monolith','pgp','gklshaft']){const v={type:'vshaft',...vsDefaults(k),p:P(0,0),rot:0};const q=[];XT.vshaft.spec(v,(s,kk,o,f)=>{const r={q:0,ids:[]};f(r);q.push(o.name)});if(!XT.vshaft.build3(v).length||!q.length)throw new Error('shaft '+k)}
 // a column cannot stand in the shaft
 console.log('vis',visible(vs),JSON.stringify(XT.vshaft.sample(vs)),clashOfNew({type:'col',p:P(OX+800,2800),rot:0,shape:'rect',w:200,d:200,h:2700,z:0,mat:'rc'}));const n2=S.ents.length;addEnt({type:'col',p:P(OX+800,2800),rot:0,shape:'rect',w:200,d:200,h:2700,z:0,mat:'rc',rebar:{n:4,d:16,cover:25},layer:'Конструкции'});if(S.ents.length!==n2)throw new Error('column in shaft accepted');
 const D={};const dm=(k,ms)=>D[k]=ms.map(m=>({pos:Array.from(m.pos),nor:null,color:m.color,op:m.op}));dm('col',XT.col.parts3(c1));const cp=JSON.parse(JSON.stringify(c1));cp.st={fam:'sq',size:'160×160×6',fire:'none'};XT.col.onSet(cp,'',null);cp.p=P(c1.p.x+700,c1.p.y);dm('col2',[...XT.col.parts3(c1),...XT.col.build3(cp)]);dm('beam',XT.beam.build3(bm));dm('shaft',XT.vshaft.parts3(vs));vs.ins='none';dm('shaft2',XT.vshaft.build3(vs));require('fs').writeFileSync('v23_struct.json',JSON.stringify(D));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
