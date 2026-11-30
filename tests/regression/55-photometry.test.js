setTimeout(()=>{try{const fs=require('fs'),path=require('path');const OX=120000,OY=60000;
 const txt=fs.readFileSync(path.join(__dirname,'..','fixtures','downlight36.ies'),'utf8');
 const d=parseIES(txt);console.log('IES',d.name,'lm',Math.round(d.lm),'beam',Math.round(d.beam),'I0',Math.round(iesCd(d,0,0)));
 if(Math.abs(d.lm-800)>40)throw new Error('flux integration '+d.lm);if(Math.abs(d.beam-36)>3)throw new Error('beam '+d.beam);
 if(Math.abs(iesCd(d,10,0)-iesCd(d,10,137))>1e-6)throw new Error('rotational symmetry');
 const id=addIES('Downlight 36°',txt);
 // a 4×4 m living room with 4 downlights 9 W from the IES and a calculation zone at floor level
 const L=[];for(const [x,y] of [[1000,1000],[3000,1000],[1000,3000],[3000,3000]])L.push(addEnt({type:'dev',kind:'lspot',p:P(OX+x,OY+y),rot:0,z:2700,pw:9,lc:{ies:id},layer:S.cur}));
 const pts=[P(OX,OY),P(OX+4000,OY),P(OX+4000,OY+4000),P(OX,OY+4000)];
 const z=addEnt({type:'lcalc',pts,...lcalcDefaults(),room:'living',layer:S.cur});documentState.docVer++;
 let r=lcalcRun(z);console.log('IES zone',`Eavg=${r.Eavg.toFixed(0)} Emin=${r.Emin.toFixed(0)} Emax=${r.Emax.toFixed(0)} U0=${r.U0.toFixed(2)} step=${r.step} pts=${r.pts.length} srcs=${r.srcs} ok=${r.ok} W/m2=${r.wm2.toFixed(1)}`);
 if(r.srcs!==4)throw new Error('sources');if(!(r.step>=450&&r.step<=600))throw new Error('grid step '+r.step);
 // hand check: point under a downlight, direct only (h=0, 2.695 m away) ≈ I0/d² + three neighbours
 const Ed=Edirect(sources().filter(s=>L.includes(s.e)),OX+1000,OY+1000,0);const I0=iesCd(d,0,0);console.log('E under lamp',Ed.toFixed(0),'I0/d²',(I0/2.695**2).toFixed(0));if(Ed<I0/2.695**2)throw new Error('direct E');
 // without IES — default distribution, same flux per W gives a different result; more lamps raise E
 for(const e of L)e.lc.ies='';documentState.docVer++;const r2=lcalcRun(z);console.log('default zone Eavg',r2.Eavg.toFixed(0),'src',photOf(L[0]).src);
 z.room='study';documentState.docVer++;const r3=lcalcRun(z);console.log('study norm',r3.N.E,'h',r3.h,'ok',r3.ok);if(r3.h!==800||r3.N.E!==300)throw new Error('study norm');
 const iss=lcalcChecks(z);console.log('checks',JSON.stringify(iss).slice(0,160));
 console.log('heat',heatCol(0,150),heatCol(150,150),heatCol(400,150));
 const html=photometryRows(L[0]);if(!/data-ies-load/.test(html))throw new Error('ies button');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
