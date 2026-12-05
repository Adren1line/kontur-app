// Album design (task mm1): the data of the design S.x.proj.album (norm, colours, pictures, date), the geometry of the bands, the template «Альбом» of the sheets
// (inner area, numbering inside an album by blocks), the templates of the design (browser storage and the .json file), the table of the specification album split into
// pages (head repeated, total with a row, empty price and sum are not printed), an old project with the ГОСТ title block does not change.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const store={};global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v)}};
 const P0=proj();sheetMode(false);
 // an old project: the sheet with the stamp ГОСТ, nothing of the album is written, nothing changes
 const sh0=addSheet('План этажа');const before=JSON.stringify(S.x.proj);
 ok(!('album' in S.x.proj),'album key must not exist in an old project');
 const inner0=shInner(sh0);ok(inner0.join()==='20,5,'+(shSize(sh0)[0]-5)+','+(shSize(sh0)[1]-5),'ГОСТ inner changed '+inner0);
 const a0=albumData();ok(a0.bandCol==='#7a6239'&&a0.font==='sans'&&a0.dateMode==='auto','defaults '+JSON.stringify(a0));
 drawSheet(sh0,{direct:true});
 ok(JSON.stringify(S.x.proj)===before,'reading the design or drawing a ГОСТ sheet changed the project');
 // validation of the fields
 albumSet({studio:'OMNI DSG',bandCol:'#abc',textCol:'red',font:'comic',logoPos:'nowhere',bgFit:'zoom',dev:'x'.repeat(500),logo:{image:'javascript:alert(1)'},bg:{image:'data:image/png;base64,AAAA'}});
 let a=albumData();
 ok(a.bandCol==='#aabbcc','short hex '+a.bandCol);ok(a.textCol==='#ffffff','wrong colour → default '+a.textCol);
 ok(a.font==='sans'&&a.logoPos==='head'&&a.bgFit==='cover','enums');ok(a.dev.length===120,'text cut');
 ok(a.logo.image===''&&a.bg.image==='data:image/png;base64,AAAA','pictures: only data:image');
 // round trip through the project file (the sanitizer keeps the design)
 albumSet({bandCol:'#7a6239',studio:'Студия «Омни»',object:'HOUSE/370',soft:'AutoCAD, Excel\nFigma',rev:'1.02',dateMode:'manual',date:'29/06/2026'});
 const js=JSON.stringify({x:{proj:S.x.proj}});const back=docParse(JSON.stringify({ents:[],layers:[],x:JSON.parse(js).x}));
 const A=JSON.stringify(albumData());S.x.proj.album=back.x.proj.album;ok(JSON.stringify(albumData())===A,'round trip through the file');
 ok(albDate(albumData())==='29/06/2026','manual date');ok(/^\d\d\/\d\d\/\d{4}$/.test(albDate({dateMode:'auto'},new Date(2026,5,9))),'auto date');
 ok(albDate({dateMode:'auto'},new Date(2026,5,9))==='09/06/2026','auto date value');
 // geometry
 for(const [W,H] of [[420,297],[297,420],[297,210],[210,297]]){const g=albumGeo(W,H);const [x0,y0,x1,y1]=g.inner;
  ok(x0>0&&y0>g.bot+g.row&&x1<W&&y1<H-g.top&&x1-x0>W*0.8&&y1-y0>H*0.6,'inner '+W+'x'+H+' '+g.inner)}
 // the template «Альбом» of a sheet: the inner area is the field between the bands; the numbering runs inside the album
 const T=proj().tpl;T.fmt='A3';T.orient='land';
 const s1=addSheet('План 1',{stamp:'album',album:'Электрика'}),s2=addSheet('План 2',{stamp:'album',album:'Дизайн'}),s3=addSheet('План 3',{stamp:'album',album:'Электрика'}),s4=addSheet('План 4',{stamp:'album',album:'Электрика'});
 const [W3,H3]=shSize(s1);ok(shInner(s1).join()===albumGeo(W3,H3).inner.join(),'album inner');
 ok(albumNo(s1).no===1&&albumNo(s3).no===2&&albumNo(s4).no===3&&albumNo(s3).tot===3&&albumNo(s2).no===1&&albumNo(s2).tot===1,'numbering inside albums '+JSON.stringify([albumNo(s1),albumNo(s3),albumNo(s4),albumNo(s2)]));
 ok(albumToc('Электрика').map(t=>t.no+t.name).join('|')==='1План 1|2План 3|3План 4','contents');
 ok(albumNames().slice(0,7).join()===ALB_BLOCKS.join()&&albumNames().length===7,'block list');
 albumAdd('Освещение');ok(albumNames().includes('Освещение'),'own album');
 drawSheet(s1,{direct:true});drawSheet(s3,{});
 // templates: browser storage and the file
 albumSet({object:'ПРОЕКТ А',title:'Мой альбом'});ok(albTplSave('Золото'),'save');
 albumSet({bandCol:'#112233',studio:'Другая',object:'ПРОЕКТ Б'});ok(albTplApply('Золото'),'apply');
 a=albumData();ok(a.bandCol==='#7a6239'&&a.studio==='Студия «Омни»','template applied '+a.bandCol+a.studio);ok(a.object==='ПРОЕКТ Б','the object is not a part of a template');
 const file=albTplExport();ok(JSON.parse(file).kontur==='album-templates','file');albTplDel('Золото');ok(!albTplApply('Золото'),'deleted');
 ok(albTplImport(file)===1&&albTplApply('Золото'),'import from the file');ok(albTplImport('{"a":1}')===0&&albTplImport('не json')===0,'foreign file refused');
 // the specification album: rows, totals, pages
 const R=(sec,i,price,thumb)=>albNormRow({sec,name:'Позиция '+i,art:'A'+i,unit:i%2?'шт':'м',q:i,price,cur:price==null?'':'₸',thumb});
 const rows=[];for(let i=1;i<=40;i++)rows.push(R('Электрика',i,i%4===0?null:1000*i));for(let i=1;i<=3;i++)rows.push(R('Сантехника',i,null));
 ok(rows[3].price===null&&rows[3].sum===null,'no price stays null');ok(rows[0].sum===1000,'sum=price*q');
 const tot=albumTotals(rows);ok(tot.length===1&&tot[0].cur==='₸'&&tot[0].n===30,'totals '+JSON.stringify(tot));
 const h=150,pg=albumPaginate(rows,h);
 ok(pg.pages.length>=3,'pages '+pg.pages.length);ok(pg.secs[1].page>pg.secs[0].page,'section starts on its own page');
 for(const p of pg.pages){const used=p.items.reduce((s,x)=>s+(x.t==='row'?ALB_TBL.row:x.t==='head'?ALB_TBL.head:x.t==='sec'?ALB_TBL.sec:ALB_TBL.tot*Math.max(1,(x.totals||[1]).length)),0);
  ok(used<=h+0.01,'page overflows '+used);ok(p.items.some(x=>x.t==='head')||p.items.every(x=>x.t==='grand'),'head repeats');}
 const rowsN=pg.pages.reduce((s,p)=>s+p.items.filter(x=>x.t==='row').length,0);ok(rowsN===43,'every row once '+rowsN);
 const last=pg.pages[pg.pages.length-1];ok(last.items.some(x=>x.t==='grand'),'grand total');
 for(const p of pg.pages)if(p.items.some(x=>x.t==='sub'))ok(p.items.filter(x=>x.t==='row').length>=1,'a total stays with a row');
 const html=albSpecTable(albumData(),pg.pages[0].items,190,{thumbs:false});
 ok(!/>0 ₸</.test(html)&&!/>0</.test(html.replace(/<th[^>]*>.*?<\/th>/g,'')),'zero price printed');
 ok(html.includes('1 000 ₸')||html.includes('1 000 ₸'),'price printed '+html.slice(0,0));
 const noPriceRow=pg.pages[0].items.find(x=>x.t==='row'&&x.r.price==null);const cells=albSpecTable(albumData(),[{t:'head'},noPriceRow],190,{}).split('<td');ok(cells.slice(-2).every(c=>/>(<\/td>)/.test(c.slice(c.indexOf('>')))),'empty price and sum cells');
 const sp=albSpecPages(albumData(),rows);ok(sp.pages.length===2+sp.pag.pages.length,'doc pages');ok(!/NaN|undefined/.test(sp.pages.join('')),'NaN in markup');
 ok(sp.pages[2].includes('Лист:')&&sp.pages[2].includes('Листов:'),'stamp');
 const doc=albDocHTML(albumData(),sp.pages.map(x=>({W:210,H:297,html:x})),'t');ok(/@page p210_297\{size:210mm 297mm/.test(doc),'A4 portrait page');
 // empty specification
 ok(albSpecPages(albumData(),[]).pages.length===3,'empty spec');
 // old project: the same stamp still works next to the new one
 ok(SH_STAMP.gost3s&&SH_STAMP.album,'stamps');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
