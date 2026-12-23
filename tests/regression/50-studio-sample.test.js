setTimeout(()=>{try{window.__legacySample=false;sample("flat");documentState.docVer++;const out={};const dump=(k,ms)=>{out[k]=ms.map(m=>({pos:Array.from(m.pos),nor:m.smooth?Array.from(smoothNormals(m.pos)):null,color:m.color,op:m.op,smooth:!!m.smooth}))};
 // a stand-in of the THREE group: a list of meshes; an assembly (the sewer riser of the sample) adds the groups of its parts to it
 meshGroup=(m)=>Array.isArray(m)?Object.assign([...m],{add(g){if(Array.isArray(g))this.push(...g)},userData:{}}):m;const cnt={};for(const e of S.ents)cnt[e.type]=(cnt[e.type]||0)+1;console.log('ents',JSON.stringify(cnt));
 let fails=0;const all=[];for(const e of S.ents){try{const k=key3(e);if(k===null)continue;const g=build3(e);if(Array.isArray(g))all.push(...g)}catch(err){fails++;console.log('build fail',e.type,e.kind||'',err.message)}}console.log('3D built, fails',fails);
 issVer=-1;const V=validate();console.log('issues',V.length,V.filter(i=>i.lvl!=='info').slice(0,14).map(i=>i.lvl+':'+(byId(i.id)||{}).type+':'+i.msg.slice(0,70)).join('\n '));
 const sp=xSpec();console.log('spec',sp.map(([t,r])=>t+':'+r.length).join(', '));
 const kit=S.ents.find(e=>e.type==='kitchen');console.log('kitchen mods',kit.mods.map(m=>m.run+':'+m.kind+':'+m.w).join(' '));console.log('kit checks',kitChecks(kit).map(c=>c[0]+':'+c[1].slice(0,60)).join(' | '));console.log('hw',kitHardware(kit).map(h=>h.n.slice(0,40)+'='+h.q).join(' | '));
 const tr=S.ents.find(e=>e.type==='track');const C_=trackCut(tr);console.log('track',Math.round(C_.L),JSON.stringify(C_.buy),'waste',Math.round(C_.waste),'conn',C_.straight,C_.corner,'caps',C_.caps,'drv',C_.drivers,'pw',C_.pw);
 // export pieces
 dump('kitchen',build3(kit));dump('track',[...build3(tr),...S.ents.filter(e=>e.type==='tmod').flatMap(m=>build3(m))]);const cab=S.ents.find(e=>e.type==='cab');dump('cab',build3(cab));console.log('cab parts',cabParts(cab.cfg).parts.length,cabHardware(cab.cfg,cabParts(cab.cfg)).map(h=>h[0].slice(0,30)+'='+h[1]).join('|'));
 const tv=S.ents.find(e=>e.type==='tv');dump('tv',build3(tv));const mr=S.ents.find(e=>e.type==='mirror');dump('mirror',build3(mr));
 const blk={type:'dev',kind:'sock2',p:P(0,0),rot:0,z:300,blk:{posts:4,orient:'h',series:'Стандарт, белый',frameCol:'#eef0f2',mods:['s','su','rj2','tv'],box:'auto'}};dump('sockets',devMeshes(blk));const sw={type:'dev',kind:'sw2',p:P(0,0),rot:0,z:300,blk:{posts:2,orient:'h',series:'Стандарт, белый',frameCol:'#eef0f2',mods:['sw2','sw1'],box:'auto'}};dump('switch',devMeshes(sw));
 const L=[['lchand',{}],['lpend',{lc:{shape:'sphere',n:1,drop:500,dia:300,col:'#2b2f35'}}],['lspot',{}],['lspotS',{}],['lspotG',{}],['lwall',{lc:{sw:'own',shape:'cone',col:'#d8d2c6'}}],['lpendL',{}]];const lm=[];L.forEach(([k,o],i)=>{const d={type:'dev',kind:k,p:P(i*900,0),rot:0,z:k==='lwall'?1500:2700,...o};const ms=devMeshes(d);for(const m of ms){const p=m.pos;for(let j=0;j<p.length;j+=3)p[j]+=i*900}lm.push(...ms)});dump('lights',lm);
 const ceils=S.ents.filter(e=>e.type==='ceil');const gk=ceils.find(c=>c.kind==='gkl');console.log('gkl spot hits',ceilLights(gk).map(d=>spotHits(gk,d).length).join(','));
 // whole scene
 // level 2 of the duplex: bedrooms, bathroom 2, casework, balcony block
 const LL=LV();console.log('levels',LL.list.map(l=>l.n+'@'+l.z).join(', '));if(LL.list.length!==2)throw new Error('two levels');
 switchLevel(LL.list[1].id,true);documentState.docVer++;const c2={};for(const e of S.ents)c2[e.type]=(c2[e.type]||0)+1;console.log('level 2 ents',JSON.stringify(c2));
 let f2=0;const all2=[];for(const e of S.ents){try{const k=key3(e);if(k===null)continue;const g=build3(e);if(Array.isArray(g))all2.push(...g)}catch(err){if(!/reading 'set'|setting 'z'/.test(err.message)){f2++;console.log('L2 build fail',e.type,err.message)}}}if(f2)throw new Error('level 2 3D');
 issVer=-1;const V2=validate();console.log('L2 issues',V2.filter(i=>i.lvl!=='info').map(i=>i.lvl+':'+(byId(i.id)||{}).type+':'+i.msg.slice(0,80)).join('\n '));
 const bw=S.ents.find(e=>e.type==='window'&&e.cfg.door&&e.cfg.door.on);if(!bw)throw new Error('balcony block');
 for(const e of S.ents.filter(e=>e.type==='casework'))console.log('casework',e.cfg.product,JSON.stringify(cwChecks(e).filter(c=>c[0]!=='info')));
 for(const z of S.ents.filter(e=>e.type==='floorz')){const H=heatLoss(z);console.log('heat L2',z.name,'Q',H.Q,'rads',H.rads,'ufh',H.ufh,'bal',H.balance)}
 dump('scene2',all2);switchLevel(LL.list[0].id,true);documentState.docVer++;
 for(const z of S.ents.filter(e=>e.type==='floorz')){const H=heatLoss(z);console.log('heat L1',z.name,'Q',H.Q,'rads',H.rads,'ufh',H.ufh,'bal',H.balance)}
 const vit=S.ents.find(e=>e.type==='window'&&e.cfg.kind==='alu');console.log('vitrage checks',JSON.stringify(aluChecks(vit)));
 dump('scene',all);require('fs').writeFileSync('v20_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
