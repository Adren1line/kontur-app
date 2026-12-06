setTimeout(()=>{try{
 // a 2-section wardrobe with doors and shelves: joints, connectors, shelf pins, hinges
 const c={...cbDefaults('wardrobe'),w:1000,h:2000,d:560,t:16,sec:2,doors:true,fills:['shelves','shelves'],nf:[3,2],handle:'bar',back:'hdf',plinth:80,legs:false};
 const U={parts:cabParts(c).parts.map(p=>({...p}))};
 const N=drillUnit(U,{join:'conf',handle:'bar'});console.log('counts',JSON.stringify(N));
 const side=U.parts.find(p=>p.name==='Боковина');const roof=U.parts.find(p=>p.name==='Крыша');const door=U.parts.find(p=>/Фасад распашной/.test(p.name));
 const ks=p=>p.holes.reduce((m,h)=>(m[h.k+':'+h.f]=(m[h.k+':'+h.f]||0)+1,m),{});
 console.log('side',JSON.stringify(ks(side)),'roof',JSON.stringify(ks(roof)),'door',JSON.stringify(ks(door)));
 // the side carries roof, bottom, plinth joints as through Ø7 on its face; the roof gets Ø5 in both end edges
 const sc=side.holes.filter(h=>h.k==='conf');if(!sc.length||sc.some(h=>h.d!==7||!h.thr))throw new Error('side conf');
 const re=roof.holes.filter(h=>h.k==='conf'&&h.f==='E');if(re.length<4||re.some(h=>h.d!==5))throw new Error('roof edges');
 if(!re.some(h=>h.e==='x0')||!re.some(h=>h.e==='x1'))throw new Error('both ends');
 // the confirmat in the side face sits at the middle of the roof thickness: x = 2000-8 along the side length
 const top=sc.filter(h=>Math.abs(h.x-(2000-8))<0.6);console.log('side top conf x/y',top.map(h=>h.x+'/'+h.y).join(' '));if(top.length<2)throw new Error('roof spot');
 // edge holes of the roof are 50 mm from back and front
 const ys=re.filter(h=>h.e==='x0').map(h=>h.y).sort((a,b)=>a-b);console.log('roof x0 ys',ys.join(','));if(Math.abs(ys[0]-50)>0.6||Math.abs(ys[ys.length-1]-510)>0.6)throw new Error('spots');
 // shelf pins: 3+2 shelves × 2 sides × 2 rows
 if(N.pin!==20)throw new Error('pins '+N.pin);
 // hinges: doors 2000-1.5-80-... high → 4 hinges; cups at 22.5 from the hinge edge on face A
 const cups=door.holes.filter(h=>h.k==='cup');console.log('door L',door.L,'cups',cups.map(h=>h.x.toFixed(0)+'/'+h.y.toFixed(1)).join(' '));
 if(cups.length!==hingeCount(door.L)||cups.some(h=>Math.abs(h.y-22.5)>0.6&&Math.abs(h.y-(door.W-22.5))>0.6))throw new Error('cups');
 if(N.plates!==N.cups)throw new Error('plates');
 if(N.halfOverlay!==0)throw new Error('half overlay');
 if(roof.holes.filter(h=>h.k==='conf'&&h.f==='A'&&h.thr).length!==3)throw new Error('partition through roof');
 // handle holes: 2 per door, through
 if(N.hdlScrews!==4)throw new Error('handles '+N.hdlScrews);
 // eccentric system
 const U2={parts:cabParts(c).parts.map(p=>({...p}))};const N2=drillUnit(U2,{join:'minifix'});console.log('minifix',N2.cam,'dowels',N2.dowel);
 if(N2.cam!==N.conf||N2.dowel<N2.cam*0.7)throw new Error('minifix');
 const roof2=U2.parts.find(p=>p.name==='Крыша');const cam=roof2.holes.filter(h=>h.k==='cam');if(!cam.length||cam.some(h=>h.d!==15||h.f!=='A'))throw new Error('cam face');
 // whole model: drilling sheets, hardware from the drilling, CSV
 window.__legacySample=false;sample();documentState.docVer++;
 for(const kind of ['cab','kitchen','casework']){const e=S.ents.find(x=>x.type===(kind==='casework'?'casework':kind));if(!e){console.log('no',kind);continue}
  const M=furnModel(kind,e.id);const SH=furnSheets(M,null);const dr=SH.filter(s=>/^Присадка/.test(s.n));
  const conf=M.hw.find(h=>/^Конфирмат/.test(h[0]));console.log(kind,'pos',M.P.length,'drill sheets',dr.length,'conf',conf&&conf[1],'csv lines',drCSV(M).split('\n').length);
  if(!dr.length||!conf||conf[1]!==M.drill.conf)throw new Error('model '+kind);for(const s of dr.slice(0,3))s.svg();require('fs').writeFileSync(`fd77_${kind}.html`,`<!doctype html><html><body style="margin:0">${SH.map(s=>s.svg()).join('')}</body></html>`);console.log(' sheets',SH.map(s=>s.n).join(' | ').slice(0,400));
  if(kind==='casework'){const parts=M.P.filter(p=>/Перегородка/.test(p.name));for(const p of parts){const n=p.ex.holes.filter(h=>h.k==='conf').length;console.log(' partition conf',n);if(n<4)throw new Error('partition both sides')}}
 }
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
