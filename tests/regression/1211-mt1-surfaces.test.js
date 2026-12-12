// mt1 (task 18, stage 1): surfaces of materials — keys of the textures, scale by real mm, matt ≠ gloss (the parameters of the material), UV of the meshes (tile,
// planks, wall zones, bare plasterboard), the own picture of a tile is stored once by its hash and survives the clean-up of the pictures, the old projects (no fin) open.
setTimeout(()=>{try{
 const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(m+': '+JSON.stringify(a)+' != '+JSON.stringify(b))};
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 // 1. descriptors and keys: the finish and the turn are in the key of the material, the texture key does not depend on the finish
 const dm=surfDesc('tile',{fin:'mat'}),dg=surfDesc('tile',{fin:'gloss'});
 const sm=surfSpec(dm),sg=surfSpec(dg);
 ok(sm.key!==sg.key,'matt and gloss — different materials');
 eq(sm.tex,sg.tex,'one texture for matt and gloss');
 ok(sg.rough<sm.rough,'gloss is smoother than matt: '+sg.rough+' < '+sm.rough);
 ok(sg.env>sm.env&&sm.env===0,'gloss reflects the surroundings, matt does not');
 const ds=surfDesc('tile',{fin:'semi'});ok(surfSpec(ds).rough>sg.rough&&surfSpec(ds).rough<sm.rough,'semi-matt is between');
 eq(surfDesc('tile',{fin:'nonsense'}).fin,'semi','an unknown finish falls back to the one of the kind (old projects)');
 eq(surfDesc('plaster').fin,'mat','plaster is matt by default');
 ok(surfSpec(dg,true).bump===0&&surfSpec(surfDesc('plaster'),true).bump===0,'a phone: no relief');
 ok(surfSpec(surfDesc('plaster'),false).bump>0,'a computer: plaster has a relief');
 ok(surfSpec(surfDesc('plaster'),true).px<surfSpec(surfDesc('plaster'),false).px,'a phone: a smaller picture');
 ok(surfSpec(surfDesc('wood',{rot:45})).key!==surfSpec(surfDesc('wood',{rot:0})).key,'planks at another angle — another group');
 eq(surfSpec(surfDesc('wood',{rot:45})).tex,surfSpec(surfDesc('wood',{rot:0})).tex,'the turn does not change the picture');
 // 2. scale by real sizes: a point 300 mm along u of a tile 300 × 600 is u = 1 period
 const dt=surfDesc('tile',{sz:[300,600],pic:'pabc'});
 eq(surfUV(dt,300,0),[1,0],'u by the width of the tile');eq(surfUV(dt,0,600),[0,1],'v by the height of the tile');eq(surfUV(dt,150,300),[0.5,0.5],'the middle');
 eq(surfUV(surfDesc('brick'),260,75),[0.5,0.5],'a brick 250 + 10 / 65 + 10: two bricks, two courses in the period 520 × 150');
 eq(surfUV(surfDesc('gkl'),1200,0),[1,0],'a sheet is 1200 wide');
 const r90=surfUV(surfDesc('wood',{rot:90}),0,100);ok(Math.abs(r90[0]-(-100/1200)*-1)<1e-9||Math.abs(Math.abs(r90[0])-100/1200)<1e-9,'turn by 90°: '+r90);
 // flip: the text of a sheet read from the other side
 eq(surfUV(surfDesc('gkl',{flip:true}),600,0)[0],-0.5,'flip');
 // 3. the builder: UV of a box in the frame of the builder, the group per surface
 {const mb=MB();mb.surf(surfDesc('tile',{sz:[300,600]}));mb.surfAt(1000,0,2000);mb.box(1000,0,2000,1300,9,2600,'#dddddd');mb.surf(null);mb.box(0,0,0,10,10,10,'#dddddd');
  const ms=mb.meshes();const t=ms.find(m=>m.surf);ok(t&&t.uv&&t.uv.length===t.pos.length/3*2,'uv of every vertex');ok(ms.some(m=>!m.surf&&!m.uv),'a plain colour group stays without uv');
  let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(let i=0;i<t.uv.length;i+=2){u0=Math.min(u0,t.uv[i]);u1=Math.max(u1,t.uv[i]);v0=Math.min(v0,t.uv[i+1]);v1=Math.max(v1,t.uv[i+1])}
  ok(Math.abs(u0)<1e-6&&Math.abs(u1-1)<1e-6&&Math.abs(v0)<1e-6&&Math.abs(v1-1)<1e-6,'the face of a 300×600 tile is one period: '+[u0,u1,v0,v1])}
 // 4. a project: a room, a wall with a gloss tile, plaster and a veneer; planks of the floor; a bare plasterboard wall
 meshGroup=(m)=>m;
 // the stub of a group: an array of raw meshes that takes more raw meshes with add()
 Object.defineProperty(Array.prototype,'add',{value:function(g){if(g)this.push(...g);return this},configurable:true,writable:true});
 const OX=1100000;
 const W=(a,b,wt)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt,layer:'Стены'});
 const wE=W(P(OX+5100,-100),P(OX+5100,3700),'wt_gb'),wS=W(P(OX-100,-100),P(OX+5100,-100),'wt_c111'),wR=W(P(OX-100,3700),P(OX-100,-100),'wt_rc');
 syncWalls();
 const zn=(k,x0,x1,z0,z1,o)=>({id:'t'+k+x0,side:1,k,col:'#dddddd',x0,x1,z0,z1,th:12,mount:'surface',joint:'none',ral:'',...o});
 wE.zones=[zn('tile',300,3300,0,1200,{tile:{...tileCfg({k:'tile'}),w:300,h:600,fin:'gloss'}}),zn('plaster',300,3300,1200,2700,{th:3}),zn('veneer',3400,4800,0,2400,{th:16,col:'#a7764a',grain:'h'})];
 documentState.docVer++;
 const gE=build3(wE);const parts=gE.map?gE:[];
 // tiles: gloss descriptor, the origin at the corner of the tile
 const tiles=parts.filter(m=>m.surf&&m.surf.k==='tile');ok(tiles.length,'the tiles carry a surface');ok(tiles.every(m=>m.surf.fin==='gloss'),'the finish of the zone: gloss');
 ok(parts.some(m=>m.surf&&m.surf.k==='plaster'&&m.surf.fin==='mat'),'plaster zone');ok(parts.some(m=>m.surf&&m.surf.k==='veneer'&&m.surf.rot===90),'veneer grain across: turn 90°');
 ok(parts.filter(m=>/Клеевой|Затирка/.test(m.tag||'')).every(m=>!m.surf),'the glue and the grout are plain');
 // old project: a tile zone without fin and pics gets the defaults
 const z0=wE.zones[0];delete z0.tile.fin;delete z0.tile.pics;eq(tileCfg(z0).fin,'semi','default finish of a tile');eq(tileCfg(z0).pics,[],'no own pictures');
 z0.tile.fin='gloss';
 // a floor: planks along their length (the turn is the angle of the plank), a tile of stone
 const fz=addEnt({type:'floorz',pts:[P(OX,0),P(OX+5000,0),P(OX+5000,3600),P(OX,3600)],pre:'eng',name:'',ffl:0,wet:false,layers:floorLayersOf('eng'),slope:{mode:'none',i:0},layer:'Полы'});documentState.docVer++;
 fz.cover={mat:'parquet',pat:'herring',size:'70x490',trans:{}};documentState.docVer++;
 const gf=build3(fz);const wood=gf.filter(m=>m.surf&&m.surf.k==='wood');ok(wood.length,'planks carry a wood surface');
 const angs=[...new Set(wood.map(m=>m.surf.rot))];ok(angs.length>=2,'a herringbone has planks at two angles: '+angs);ok(wood.every(m=>m.surf.fin==='semi'),'parquet is semi-matt by default');
 fz.cover={mat:'stone',pat:'grid',size:'600x600',trans:{},fin:'gloss'};documentState.docVer++;
 ok(build3(fz).some(m=>m.surf&&m.surf.k==='tile'&&m.surf.fin==='gloss'),'floor tile: gloss from the covering');
 // 5. bare plasterboard wall: sheets, tape, screws; concrete core
 const gS=build3(wS);ok(gS.some(m=>m.surf&&m.surf.k==='gkl'&&/ГКЛ/.test(m.surf.lab)),'sheets with a printed mark');
 ok(gS.some(m=>m.surf&&m.surf.k==='tape'),'tape on the joints');ok(gS.some(m=>m.surf&&m.surf.k==='screws'&&m.lod==='n'),'screw heads — near-only details');
 const sc=gS.find(m=>m.surf&&m.surf.k==='screws');ok(sc.surf.sz&&sc.surf.sz[1]===Math.round(1000*(1000/600)/29),'screw pitch from the 29 screws per m² of the specification: '+sc.surf.sz);
 wS.fa={k:'paint',col:'#ffffff'};wS.fb={k:'paint',col:'#ffffff'};documentState.docVer++;
 ok(!build3(wS).some(m=>m.surf&&m.surf.k==='gkl'),'a finished plasterboard wall: no bare sheets');
 const gR=build3(wR);ok(gR.some(m=>m.surf&&m.surf.k==='concrete'),'concrete core');
 // 6. the own picture of a tile: once by hash; the clean-up keeps what a tile zone or a floor uses
 const img='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
 const r1=picAdd(img,{w:1,h:1,name:'a'}),r2=picAdd(img,{w:1,h:1,name:'b'});ok(r1&&r1===r2,'the same content is stored once');eq(Object.keys(S.x.pics).length,1,'one record');
 ok(picGet(r1).image===img,'picGet reads the record (the 3D view reads it through the hook)');
 z0.tile.pics=[r1,'zzzz'.slice(0,0)];eq(tilePics(z0.tile),[r1],'empty references are dropped');
 const dp=build3(wE);const pm=dp.filter(m=>m.surf&&m.surf.pic===r1);ok(pm.length,'tiles with an own picture');ok(pm.every(m=>m.surf.sz[0]===300&&m.surf.sz[1]===600),'the size of the picture is the size of the tile (mm)');
 ok(pm.every(m=>m.surf.fl===1),'side A: the picture is turned back to read right');
 const o=JSON.parse(JSON.stringify({x:S.x,ents:S.ents}));const n=picPrune_(o);ok(S.x.pics[r1],'the live store keeps it');
 function picPrune_(d){uiHooks.docPrune(d.x,d.ents);return Object.keys(d.x.pics||{}).length}
 eq(n,1,'the clean-up of a copy keeps a picture used by a tile zone');
 wE.zones[0].tile.pics=[];const x2=JSON.parse(JSON.stringify({x:S.x,ents:S.ents}));eq(picPrune_(x2),0,'an unused picture is dropped');
 delete Array.prototype.add;console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
