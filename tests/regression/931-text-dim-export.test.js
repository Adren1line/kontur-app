// Fonts in the export (task uf1): the font of a text and of a dimension goes into the DXF / DWG as a text style (the name of the font and its file), the other
// texts stay in «Standard»; the print markup of the album carries the built-in fonts; the page itself has them (kfonts) — checked in the browser test 932.
setTimeout(()=>{try{window.__legacySample=false;
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 emptyDocument();S.x.ascale=50;
 const lay=ensureLayer('Текст'),ly2=ensureLayer('Размеры');
 addEnt({type:'text',p:P(0,0),s:'Verdana text',h:300,font:'Verdana',layer:lay});
 addEnt({type:'text',p:P(0,800),s:'Свой Montserrat Light',h:300,font:'Montserrat',wt:300,layer:lay});
 addEnt({type:'text',p:P(0,1600),s:'Plain',h:300,font:'IBM Plex Sans',layer:lay});
 addEnt({type:'dim',kind:'al',a:P(0,2500),b:P(3000,2500),loc:P(0,3200),layer:ly2});
 addEnt({type:'dim',kind:'al',a:P(0,4000),b:P(3000,4000),loc:P(0,4700),ds:{end:'dot',font:'Calibri'},layer:ly2});
 const plan=planCad({scale:50});
 const T=plan.ents.filter(e=>e.t==='text');
 const fam=s=>(T.find(e=>e.s===s)||{}).font;
 ok(T.length>=5,'texts recorded '+T.length);
 ok(fam('Verdana text')==='Verdana'&&fam('Свой Montserrat Light')==='Montserrat'&&fam('Plain')==='IBM Plex Sans','font of a text goes to the record: '+JSON.stringify(T.map(e=>[e.s,e.font])));
 ok(T.filter(e=>/^\d+$/.test(e.s)).map(e=>e.font).sort().join()==='Calibri,Montserrat','fonts of the two dimensions '+JSON.stringify(T.map(e=>[e.s,e.font])));
 const X=writeDXF(plan);
 const styles=X.split('\n').map(s=>s.trim());
 const rec=n=>{const i=styles.findIndex((l,k)=>l==='AcDbTextStyleTableRecord'&&styles[k+2]===n);return i};
 ok(rec('Verdana')>0&&rec('Montserrat')>0&&rec('Calibri')>0,'text styles of the fonts are in the table');
 ok(rec('IBM Plex Sans')<0,'the former default font stays in Standard');
 ok(X.includes('verdana.ttf')&&X.includes('calibri.ttf')&&X.includes('Montserrat-Regular.ttf'),'font files of the styles');
 ok(/1001\r?\nACAD\r?\n1000\r?\nVerdana/.test(X),'family name of the font as extended data');
 // the entity names its style
 const k=styles.findIndex((l,i)=>l==='Verdana text'&&styles[i-1]==='1');ok(k>0,'text entity found');
 ok(styles.slice(k,k+14).some((l,i,a)=>l==='7'&&a[i+1]==='Verdana'),'TEXT has the style Verdana');
 const k2=styles.findIndex((l,i)=>l==='Plain'&&styles[i-1]==='1');ok(styles.slice(k2,k2+14).some((l,i,a)=>l==='7'&&a[i+1]==='Standard'),'the other text is in Standard');
 // read back and the DWG
 const back=xeToCad(readDXF(X));ok(back.ents.filter(e=>e.t==='text').length===T.length,'dxf round trip');
 const D=dwgRead(writeDWG(plan));ok(D.issues.length===0,'dwg issues '+D.issues.slice(0,3));
 ok(dwgToCad(D).ents.filter(e=>e.t==='text').length===T.length,'dwg round trip');
 // a project without the fonts exports as before: all text in Standard
 const p0=cadNew();cadAdd(p0,{t:'text',p:[0,0],h:10,s:'abc',layer:'0'});ok(!/AcDbTextStyleTableRecord\r?\n[\s\S]*?\r?\nAcDbTextStyleTableRecord/.test(writeDXF(p0))||writeDXF(p0).split('AcDbTextStyleTableRecord').length===2,'one style without fonts');
 // the markup of the album carries the built-in fonts
 ok(typeof fontFaceCss==='function','fontFaceCss');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
