// Styles of text and dimensions (task uf1): the register of fonts and the built-in files (fonts.json), CSS stacks (the old look of IBM Plex Sans does not change),
// the default style of new texts (S.x.textStyle), the style of dimensions with the endings (tick, closed / open arrow, dot, none), own style of one dimension (e.ds),
// the text in a break of the line, the precision / unit / separator, writing and reading through the project file, an old project without the font version.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};const near=(a,b,t=1e-6)=>Math.abs(a-b)<=t;
 const fs=require('fs'),path=require('path');
 // 1. the register and the built-in files
 const J=JSON.parse(fs.readFileSync(path.join(__dirname,'..','..','src','fonts','fonts.json'),'utf8'));
 const emb=FONT_REG.filter(f=>f.kind==='embedded').map(f=>f.name).sort();
 ok(emb.join()===J.fonts.map(f=>f.family).sort().join(),'embedded fonts of the register differ from fonts.json: '+emb);
 for(const F of J.fonts){ok(fs.existsSync(path.join(__dirname,'..','..','src','fonts',F.license)),'licence of '+F.family);
  for(const g of F.faces)ok(fs.statSync(path.join(__dirname,'..','..','src','fonts',g.file)).size>10000,'font file '+g.file)}
 ok(FONT_DEFAULT==='Montserrat'&&fontReg('Montserrat').kind==='embedded','Montserrat is the built-in default');
 for(const n of ['Arial','Arial Narrow','Calibri','Cambria','Consolas','Courier New','Georgia','Segoe UI','Tahoma','Times New Roman','Trebuchet MS','Verdana'])ok(fontReg(n)&&fontReg(n).kind==='win'&&fontReg(n).fb,'Windows font '+n);
 ok(new Set(FONT_REG.map(f=>f.name)).size===FONT_REG.length,'font names are unique');
 ok(FONT_REG.every(f=>f.fb&&/sans-serif|serif|monospace|cursive/.test(f.fb)),'every font has a fallback');
 // 2. CSS stacks: the former fonts are drawn as before
 ok(fontCss({font:'IBM Plex Sans'},12)==='400 12px "IBM Plex Sans", system-ui, sans-serif','legacy stack '+fontCss({font:'IBM Plex Sans'},12));
 ok(fontCss({font:'PT Sans',bold:true,ital:true},10)==='italic 700 10px "PT Sans", "IBM Plex Sans", system-ui, sans-serif','legacy font chain');
 ok(/^300 20px "Montserrat", /.test(fontCss({font:'Montserrat',wt:300},20)),'weight Light');
 ok(fontWeight({wt:500,bold:true})===500&&fontWeight({bold:true})===700&&fontWeight({})===400&&fontWeight({wt:5000})===400,'weight rules');
 ok(fontStack('Неизвестный "шрифт"').startsWith('"Неизвестный шрифт", '),'unknown font name is quoted safely');
 // 3. a new project: Montserrat
 emptyDocument();
 ok(S.x.fv===2&&docFont()==='Montserrat','new project font version '+S.x.fv);
 let t=textStyle();ok(t.font==='Montserrat'&&t.wt===400&&t.ph===3.5&&t.wf===1&&t.ls===1.35&&t.align==='left'&&t.ital===false,'default text style '+JSON.stringify(t));
 let d=dimStyle();ok(d.font==='Montserrat'&&d.end==='tick'&&d.pos==='above'&&d.sep===','&&d.th===3.2&&d.tick===1.4,'default dim style '+JSON.stringify(d));
 // 4. an old project: no font version → the former font, the flag «arrow» is the closed arrow
 S.x={ascale:50,dimStyle:{arrow:true,th:3.2}};xMigrate();
 ok(S.x.fv===1&&docFont()==='IBM Plex Sans','old project keeps IBM Plex Sans: fv='+S.x.fv);
 ok(textStyle().font==='IBM Plex Sans'&&dimStyle().font==='IBM Plex Sans'&&dimStyle().end==='arrow','old project styles '+JSON.stringify(dimStyle()));
 S.x={ascale:50};xMigrate();ok(S.x.fv===1&&dimStyle().end==='tick','old project with no style');
 delete S.x;S.x=undefined;xMigrate();ok(S.x.fv===1,'project without S.x is old too');
 const e0={type:'text',p:{x:0,y:0},s:'a',h:200};
 ok(tFont(e0,10)==='400 10px "IBM Plex Sans", system-ui, sans-serif','text without font in an old project');
 emptyDocument();ok(tFont(e0,10).startsWith('400 10px "Montserrat"'),'text without font in a new project');
 // 5. geometry of a dimension in the old style is unchanged
 S.x.ascale=50;
 const mk=(o={})=>Object.assign({type:'dim',kind:'al',a:{x:0,y:0},b:{x:3000,y:0},loc:{x:0,y:600}},o);
 let g=dimGeom(mk());
 ok(g.segs.length===3&&g.txt==='3000'&&near(g.rot,0),'al dim '+g.segs.length+' '+g.txt);
 ok(near(Math.hypot(g.ticks[0][1].x-g.ticks[0][0].x,g.ticks[0][1].y-g.ticks[0][0].y),140,1e-6),'tick length 2×70');
 ok(near(g.segs[2][0].x,-120,1e-6)&&near(g.segs[2][1].x,3120,1e-6),'overrun of the dimension line 2.4 mm × 50 '+JSON.stringify(g.segs[2]));
 ok(near(g.tp.y,600+60)&&near(g.tp.x,1500),'text point above the line '+JSON.stringify(g.tp));
 const o2=dimGeom(mk({kind:'o',a:{x:0,y:0},b:{x:2000,y:1000},loc:{x:1000,y:1500}}));
 ok(o2.txt==='2000'&&near(o2.tp.y,1500+60),'orthogonal dim');
 // 6. every ending is drawn by its primitives
 const prims=end=>{S.x.dimStyle={...(S.x.dimStyle||{}),end};return dimEndPrims(dimGeom(mk()))};
 ok(Object.keys(DIM_ENDS).join()==='tick,arrow,arrowo,dot,none','list of endings');
 let p=prims('tick');ok(p.length===2&&p.every(q=>q.t==='s'),'tick: two lines');
 ok(near(Math.hypot(p[0].b.x-p[0].a.x,p[0].b.y-p[0].a.y),140,1e-6),'tick length');
 p=prims('arrow');ok(p.length===2&&p.every(q=>q.t==='poly'&&q.pts.length===3),'closed arrow: two triangles');
 ok(near(p[0].pts[0].x,0)&&near(p[0].pts[1].x,2.2*70)&&near(Math.abs(p[0].pts[1].y-p[0].pts[2].y),2*0.45*70,1e-6),'closed arrow size '+JSON.stringify(p[0].pts));
 ok(near(p[1].pts[0].x,3000)&&near(p[1].pts[1].x,3000-2.2*70),'the second arrow points the other way');
 p=prims('arrowo');ok(p.length===4&&p.every(q=>q.t==='s')&&near(p[0].a.x,0)&&near(p[1].a.x,0)&&near(p[2].a.x,3000),'open arrow: two V of lines');
 p=prims('dot');ok(p.length===2&&p.every(q=>q.t==='dot'&&near(q.r,35))&&near(p[1].c.x,3000),'dot: r = half of the size');
 p=prims('none');ok(p.length===0,'no ending');
 // the size of the ending follows the style
 S.x.dimStyle={end:'arrow',tick:2.0};p=dimEndPrims(dimGeom(mk()));ok(near(p[0].pts[1].x,2.2*100),'size of the ending 2 mm × 50');
 // 7. own style of one dimension
 S.x.dimStyle={end:'tick'};
 const eo=mk({ds:{end:'dot',font:'Arial',wt:300,th:5,pos:'break',tick:3}});
 g=dimGeom(eo);ok(g.D.st.end==='dot'&&g.D.st.font==='Arial'&&near(g.D.th,250)&&near(g.D.tick,150),'own style: '+JSON.stringify(g.D.st));
 ok(dimEndPrims(g).every(q=>q.t==='dot'&&near(q.r,75)),'own ending');
 ok(dimEndPrims(dimGeom(mk())).every(q=>q.t==='s'),'the others keep the style of the document');
 ok(fieldGet(eo,'dend')==='dot'&&fieldGet(mk(),'dend')==='def','panel: own ending / by the style');
 const ed=mk();fieldSet(ed,'dend','arrowo');fieldSet(ed,'dth','4');fieldSet(ed,'dfont','Verdana');ok(ed.ds.end==='arrowo'&&ed.ds.th===4&&ed.ds.font==='Verdana','panel writes e.ds '+JSON.stringify(ed.ds));
 fieldSet(ed,'dend','nope');ok(ed.ds.end==='arrowo','a wrong ending is ignored');
 fieldSet(ed,'dend','def');ok(!('end' in ed.ds),'«как в стиле» removes the override');
 fieldSet(ed,'dreset',true);ok(!ed.ds,'reset to the style of the document');
 fieldSet(ed,'dtick','-2');ok(!ed.ds,'a wrong size is ignored');
 // 8. the text in a break of the line
 S.x.dimStyle={pos:'break'};g=dimGeom(mk());
 ok(g.segs.length===4,'break: the line is in two parts '+g.segs.length);
 const ln=g.segs.slice(2);ok(ln[0][1].x<1500&&ln[1][0].x>1500&&near(ln[0][0].x,-120)&&near(ln[1][1].x,3120),'break around the text');
 ok(near(g.tp.y,600-0.35*160),'the text sits on the line '+g.tp.y);
 S.x.dimStyle={pos:'break'};g=dimGeom(mk({a:{x:0,y:0},b:{x:30,y:0},loc:{x:0,y:600}}));ok(g.segs.length===3,'a short dimension: the line stays whole');
 // 9. precision, units, separator
 S.x.dimStyle={};ok(dimTxt(1234.4)==='1234','mm');
 S.x.dimStyle={unit:'см'};ok(dimTxt(1234)==='123,4'&&dimTxt(1234,{...dimStyle(),sep:'.'})==='123.4','cm');
 S.x.dimStyle={unit:'м',sep:'.'};ok(dimTxt(1234)==='1.234','m with a point');
 S.x.dimStyle={round:10};ok(dimTxt(1234)==='1230','precision 10');
 S.x.dimStyle={round:0.5};ok(dimTxt(1234.3)==='1234,5'&&dimTxt(1234.2)==='1234','precision 0.5 '+dimTxt(1234.3)+' '+dimTxt(1234.2));
 S.x.dimStyle={};
 // 10. the default style of new texts and a single text
 styleSet('text','font','Arial');styleSet('text','wt',300);styleSet('text','ital',true);styleSet('text','ls',1.6);
 t=textStyle();ok(t.font==='Arial'&&t.wt===300&&t.ital===true&&t.ls===1.6&&t.ph===3.5,'text style written '+JSON.stringify(t));
 const e1={type:'text',p:{x:0,y:0},s:'abc',h:200,font:'Verdana',wt:500};
 ok(tFont(e1,10)==='500 10px "Verdana", "DejaVu Sans", Tahoma, Arial, system-ui, sans-serif','a single text has its own font');
 fieldSet(e1,'wt','700');ok(e1.wt===700&&e1.bold===true,'weight 700 → bold');fieldSet(e1,'bold',false);ok(e1.wt===400&&e1.bold===false,'bold off → Regular');
 fieldSet(e1,'wt','300');ok(e1.wt===300&&!e1.bold,'Light');
 ok(fieldGet({type:'text'},'wt')==='400'&&fieldGet({type:'text',bold:true},'wt')==='700','panel: weight of an old bold text');
 styleSet('text','font',null);ok(textStyle().font==='Montserrat','removing the property gives the default back');
 stylesReset();ok(!S.x.textStyle&&!S.x.dimStyle,'reset');
 styleSet('dim','end','dot');ok(S.x.dimStyle.end==='dot'&&!('arrow' in S.x.dimStyle),'explicit ending');
 S.x.dimStyle={arrow:true};styleSet('dim','end','none');ok(!('arrow' in S.x.dimStyle)&&dimStyle().end==='none','the ending replaces the old flag');
 // 11. through the project file
 styleSet('text','font','Georgia');styleSet('dim','font','Calibri');styleSet('dim','end','arrowo');styleSet('dim','pos','break');projectFontSet(2);
 const back=docParse(JSON.stringify({ents:[{id:5,type:'dim',kind:'al',a:{x:0,y:0},b:{x:100,y:0},loc:{x:0,y:50},ds:{end:'dot',th:4},layer:'Размеры'},{id:6,type:'text',p:{x:0,y:0},s:'x',font:'Arial',wt:300,layer:'Текст'}],layers:[],x:JSON.parse(JSON.stringify(S.x))}));
 ok(back.x.textStyle.font==='Georgia'&&back.x.dimStyle.end==='arrowo'&&back.x.dimStyle.font==='Calibri'&&back.x.fv===2,'style survives the project file '+JSON.stringify(back.x).slice(0,200));
 ok(back.ents[0].ds.end==='dot'&&back.ents[0].ds.th===4&&back.ents[1].wt===300&&back.ents[1].font==='Arial','own style of elements survives the file');
 // 12. samples of the window are drawn from the same geometry
 stylesReset();ok(/<svg[\s\S]*<line[\s\S]*<\/svg>/.test(dimSampleSvg())&&/Montserrat/.test(dimSampleSvg()),'dimension sample');
 styleSet('dim','end','arrow');ok(/<polygon/.test(dimSampleSvg()),'sample: arrow is a polygon');styleSet('dim','end','dot');ok(/<circle/.test(dimSampleSvg()),'sample: dot is a circle');
 ok(/font:italic 300|font:300/.test(textSampleHtml())||/Montserrat/.test(textSampleHtml()),'text sample');
 stylesReset();
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
