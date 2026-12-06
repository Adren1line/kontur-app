setTimeout(()=>{try{meshGroup=(m)=>m;const OX=400000;
 // every template computes, framed ones get a frame
 for(const [k,T] of Object.entries(CTPL)){const t={id:'wt_t'+k,kind:'custom',name:T.n,layers:JSON.parse(JSON.stringify(T.layers))};S.wtypes.push(t);const ct=computeType(t);
  console.log(k.padEnd(9),String(ct.total).padStart(6),'мм',String(ct.info.mass).padStart(4),'кг/м²','maxH',ct.info.maxH,'framed',isFramedType(t),'lin',ct.info.lin);
  if(!(ct.total>0))throw new Error('total '+k);if(T.layers.some(l=>l.k==='frame')!==isFramedType(t))throw new Error('framed '+k)}
 // user library: own board, profile, material
 lib().boards.push({id:'uGyp',n:'ГКЛ Гипрок Аква 12,5',th:12.5,kgm2:9.3,w:1200,l:2500,col:'#9fc7a8'});
 lib().profs.push({id:'uAlu',n:'ПС 90/50 Алюформ',kind:'stud',depth:90,fl:50,kgm:0.9,track:'ПН 90/40 Алюформ',maxH:4800});
 lib().mats.push({id:'uM',n:'Блок СКЦ 90',cls:'block',rho:1200,col:'#a7a29a'});registerLib();
 const t={id:'wt_my',kind:'custom',name:'Моя перегородка',layers:[{k:'board',b:'uGyp'},{k:'board',b:'gvl125'},{k:'frame',p:'uAlu',step:400,ins:'rw45',insTh:50},{k:'board',b:'uGyp'},{k:'mat',m:'Блок СКЦ 90',th:90},{k:'mat',m:'Штукатурка гипсовая',th:10}]};S.wtypes.push(t);
 const ct=computeType(t);console.log('my type',ct.total,'mm',ct.info.mass,'kg/m²','maxH',ct.info.maxH,'layers',ct.layers.map(l=>l.m+':'+l.th).join(' | '));
 if(ct.total!==12.5+12.5+90+12.5+90+10)throw new Error('thickness');
 const w=addEnt({type:'wall',a:P(OX,0),b:P(OX+3600,0),th:ct.total,h:2700,z:0,wt:t.id,layer:'Стены'});
 addEnt({type:'door',host:w.id,t:1500,w:900,h:2100,sill:0,flip:false,hand:false,cfg:defDoorCfg()});syncWalls();documentState.docVer++;
 const G=gklWall(w);console.log('frame',G.hasFrame,'studs',G.studs.length,'step',G.step,'stud name',G.studName,'track',G.trackName,'sides',G.sides.map(s=>s.side+':'+s.layers.map(l=>l.sheet+'×'+l.count).join(',')).join(' '));
 if(!G.hasFrame||!G.studs.length||G.studName!=='ПС 90/50 Алюформ')throw new Error('frame of custom type');
 if(isKnauf(w)!==true||cavityOf(w)!==90)throw new Error('framed helpers');
 const ms=gklFrame3D(w);console.log('3D tags',[...new Set(ms.map(m=>m.tag))].slice(0,8).join(' | '));

 // specification of the project contains rows of this type
 const sp=[];const put=(s,k,o,f)=>{const r={q:0,ids:[]};f(r);sp.push(o.name+' = '+(Math.round(r.q*100)/100)+' '+o.u)};customSpec(w,t,ct,(3.6*2.7-0.9*2.1),put,'kn','mas');console.log(' '+sp.join('\n '));
 if(!sp.some(r=>/Алюформ — стойки/.test(r))||!sp.some(r=>/Гипрок/.test(r))||!sp.some(r=>/Блок СКЦ 90/.test(r)))throw new Error('custom spec');
 // knauf → constructor copy keeps the thickness
 const k=S.wtypes.find(x=>x.id==='wt_c112');const c=knaufToCustom(k);c.id='wt_c';S.wtypes.push(c);console.log('knauf',computeType(k).total,'→ custom',computeType(c).total);if(Math.abs(computeType(k).total-computeType(c).total)>0.01)throw new Error('convert');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
