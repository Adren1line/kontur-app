setTimeout(()=>{try{meshGroup=(m)=>m;const OX=1100000;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 // room 5000×3600 (inner faces at 0…5000, 0…3600) and a partition with a door to the next room
 W(P(OX-100,-100),P(OX+5100,-100));const wE=W(P(OX+5100,-100),P(OX+5100,3700));W(P(OX+5100,3700),P(OX-100,3700));W(P(OX-100,3700),P(OX-100,-100));
 syncWalls();
 const d=addEnt({type:'door',host:wE.id,t:1800,w:900,h:2100,sill:0,flip:false,hand:false,cfg:defDoorCfg(),layer:'Двери'});documentState.docVer++;
 const z=addEnt({type:'floorz',pts:[P(OX,0),P(OX+5000,0),P(OX+5000,3600),P(OX,3600)],pre:'eng',name:'Гостиная',ffl:0,wet:false,layers:floorLayersOf('eng'),slope:{mode:'none',i:0},layer:'Полы'});documentState.docVer++;
 const A=5*3.6;let bad=0;
 for(const mat of Object.keys(COVER_MAT)){if(mat==='carpet')continue;for(const pat of [...new Set(COVER_MAT[mat].pats)]){
   z.cover={mat,pat,size:COVER_MAT[mat].def,trans:{}};documentState.docVer++;const R=coverLayout(z);const st=coverStats(z);
   const cover=R.area/1e6;const jt=+coverCfg(z).joint;const ok=Math.abs(cover-A)/A<(jt>0?0.08:0.012);
   if(!ok||!R.pieces.length){bad++;console.log('BAD',mat,pat,cover.toFixed(2),R.pieces.length)}}}
 console.log('pattern area checks bad',bad);if(bad)throw new Error('areas');
 // herringbone 70×490 parquet on plywood
 z.cover={mat:'parquet',pat:'herring',size:'70x490',base:'ply',plyTh:15,trans:{}};XT.floorz.onSet(z,'cover.base','ply');documentState.docVer++;
 let st=coverStats(z);console.log('parquet herringbone: full',st.full,'cut',st.cut,'buy',st.buy.toFixed(2),'packs',st.packs,'ply',st.plySheets,'dowels',st.plyDowels,'layers',z.layers.map(l=>l.k).join('/'));
 if(!z.layers.some(l=>l.k==='ply'))throw new Error('ply layer');
 // the door is next to the zone: transition into the opening
 let T=coverTrans(z);console.log('transitions',T.map(t=>t.o.id+':'+t.pos+':'+Math.round(t.depth)).join(','));
 if(!T.length)throw new Error('door transition');
 const a0=coverLayout(z).area;z.cover.trans={[d.id]:{pos:'far',kind:'t'}};documentState.docVer++;const a1=coverLayout(z).area;console.log('area into the opening +',Math.round((a1-a0)/1e3)/1e3,'м²');if(!(a1>a0))throw new Error('ext');
 // tiles: rhombs, octagon, hopscotch with second colour
 for(const pat of ['rhomb','octa','hops','hex','diag']){z.cover={mat:'stone',pat,size:pat==='hops'?'600x300':'200x200',trans:{}};documentState.docVer++;const R=coverLayout(z);console.log(pat,'pieces',R.pieces.length,'inserts',R.pieces.filter(p=>p.ins).length,'shades',[...new Set(R.pieces.map(p=>p.sh))].join(''))}
 // 3D and plan
 z.cover={mat:'eng',pat:'french45',size:'120x600',trans:{}};documentState.docVer++;const g=build3(z);console.log('3D tags',[...new Set(g.map(m=>m.tag))].join(' | '));if(!g.some(m=>/Покрытие/.test(m.tag)))throw new Error('3D cover');
 drawEnt(z,'#fff',{});
 const sp=[];coverSpec(z,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);sp.push(o.name+' = '+r.q+' '+o.u)});console.log(' spec:\n  '+sp.join('\n  '));
 console.log('checks',JSON.stringify(coverChecks(z)));
 const out={};for(const [k,cv] of [['herr',{mat:'parquet',pat:'herring',size:'70x490'}],['fr',{mat:'eng',pat:'french45',size:'120x600'}],['deck',{mat:'eng',pat:'deck',size:'190x1900'}],['rh',{mat:'stone',pat:'rhomb',size:'200x200',col:'#e9e6df',col2:'#8a8d91'}],['oc',{mat:'stone',pat:'octa',size:'300x300',col2:'#3b3f45'}],['hb2',{mat:'parquet',pat:'herring2',size:'70x490'}]]){z.cover={...cv,trans:{}};documentState.docVer++;out[k]=build3(z).map(m=>({pos:Array.from(m.pos),nor:null,color:m.color,op:m.op}))}require('fs').writeFileSync('fc.json',JSON.stringify(out));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
