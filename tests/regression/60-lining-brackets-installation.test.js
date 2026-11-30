setTimeout(()=>{try{meshGroup=(m)=>m;const OX=500000;
 // outer aerated-block wall and a GKL lining («нарост») on a stud frame with a 100 mm gap, fixed with brackets
 const gb=addEnt({type:'wall',a:P(OX,0),b:P(OX+3000,0),th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 const t={id:'wt_lin',kind:'custom',name:'Нарост ГКЛВ на ПС 50 с зазором',layers:[{k:'board',b:'gklv125'},{k:'board',b:'gklv125'},{k:'frame',p:'ps50',step:600,ins:'none',brk:'director',bz:1000,bn:1},{k:'air',th:100,n:'Зазор до стены'}]};S.wtypes.push(t);
 const ct=computeType(t);console.log('lining',ct.total,'mm, maxH',ct.info.maxH,'lin',ct.info.lin,'framed',isFramedType(t));
 if(ct.total!==175)throw new Error('thickness');if(ct.info.maxH!=null)throw new Error('fixed lining has no height limit');
 // the lining runs along the block wall: its gap side touches the block face (y = 100 … 275)
 const ln=addEnt({type:'wall',a:P(OX,100+87.5),b:P(OX+3000,100+87.5),th:175,h:2700,z:0,wt:t.id,layer:'Стены'});syncWalls();documentState.docVer++;
 const G=gklWall(ln);console.log('studs',G.studs.length,'brackets',G.brackets.length,'gap',G.brkInfo.map(b=>Math.round(b.gap)+' мм '+b.n).join(','));
 if(!G.brackets.length)throw new Error('no brackets');if(Math.round(G.brkInfo[0].gap)!==100)throw new Error('gap');
 const F3=[...gklFrame3D(ln)];require('fs').writeFileSync('lin.json',JSON.stringify({f:F3.filter(m=>!/Листы/.test(m.tag)).map(m=>({pos:Array.from(m.pos),nor:null,color:m.color,op:m.op}))}));const tags=[...new Set(F3.map(m=>m.tag))];console.log('3D',tags.join(' | '));if(!tags.some(t=>/директор/.test(t)))throw new Error('3D brackets');
 // the installation inside the lining: recognised as a framed wall, cavity reaches the block wall, brackets to the block
 const wc=addEnt({type:'fix',kind:'wcinst',p:P(OX+1500,100+87.5+100),rot:0,host:ln.id,z:0,cfg:Object.assign(FIXK.wcinst.cfg(),{mount:'in'}),layer:'Сантехника'});documentState.docVer++;
 const g=instGeo(wc);console.log('installation mode',g.mode,'isK',g.isK,'cavity',Math.round(g.cavity),'frame D',g.M.D,'support',g.sup.kind,'·',g.sup.txt);
 if(g.mode!=='in'||!g.isK)throw new Error('installation does not see the partition');if(g.cavity<g.M.D)throw new Error('cavity '+g.cavity);if(g.sup.kind!=='solid')throw new Error('support should be the block wall');
 // spec rows of the brackets
 const sp=[];customSpec(ln,t,ct,8.1,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);sp.push(o.name+' = '+r.q+' '+o.u)},'kn','mas');console.log(' '+sp.filter(r=>/ронштейн|нкер|LN/.test(r)).join('\n '));
 if(!sp.some(r=>/Кронштейн-директор/.test(r)))throw new Error('spec');
 // a direct hanger cannot bridge 300 mm: warning
 t.layers[3].th=300;t.layers[2].brk='direct';documentState.docVer++;ln.th=computeType(t).total;syncWalls();documentState.docVer++;
 const G2=gklWall(ln);console.log('gap now',Math.round(G2.brkInfo[0].gap),'max',G2.brkInfo[0].maxGap);if(!(G2.brkInfo[0].gap>G2.brkInfo[0].maxGap))throw new Error('gap check');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
