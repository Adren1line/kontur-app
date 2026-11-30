setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 // every kind has a category 1..4; known kinds as in the task
 const want={riserW:1,riserK:2,manifold:1,wcinst:1,tecemod:1,floorout:1,fdrain:2,vtrap:2,bath:3,shower:3,sink:3,ksink:3,wcfloor:3,mixer:3,mixhid:3,shsys:3,hyg:3,washer:3,towel:3,boiler:4,wheater:4};
 for(const k of Object.keys(FIXK)){const e={type:'fix',kind:k,cfg:FIXK[k].cfg()};const c=plumbCat(e);if(!(c>=1&&c<=4))throw new Error('cat of '+k);if(want[k]!=null&&want[k]!==c)throw new Error(k+' cat '+c)}
 for(const k of Object.keys(want))if(!FIXK[k])throw new Error('no kind '+k);
 if(plumbCat({type:'pipe'})!==0)throw new Error('pipe');
 // a kind without the field is a finish one; a function of the element is allowed
 FIXK.__t={n:'t',cfg:()=>({}),ports:()=>[],plan:()=>[],build(){},panel:()=>[],spec:()=>[]};
 if(plumbCat({type:'fix',kind:'__t'})!==3)throw new Error('default');
 FIXK.__t.cat=e=>e.cfg.x?4:2;
 if(plumbCat({type:'fix',kind:'__t',cfg:{x:1}})!==4||plumbCat({type:'fix',kind:'__t',cfg:{}})!==2)throw new Error('fn cat');
 delete FIXK.__t;
 // display switches: hide the finish category — only those fixtures leave the plan (in2d) and the 3D rule
 const mk=(kind,x)=>addEnt({type:'fix',kind,p:P(x,500),rot:0,cfg:FIXK[kind].cfg(),layer:'Сантехника'});
 const b=mk('bath',1000),r=mk('riserK',3000),h=mk('boiler',5000),m=mk('manifold',7000);
 wsView.all=true;
 plumbShowSet(3,false);
 if(in2d(b)||!in2d(r)||!in2d(h)||!in2d(m))throw new Error('hide 3');
 plumbShowSet(3,true);plumbShowSet(1,false);plumbShowSet(4,false);
 if(!in2d(b)||!in2d(r)||in2d(h)||in2d(m))throw new Error('hide 1,4');
 hideState.skip++;if(!in2d(h))throw new Error('sheets show all');hideState.skip--;
 plumbShowSet(1,true);plumbShowSet(4,true);
 if(hideState.pred!==null||!in2d(b)||!in2d(h))throw new Error('restore');
 // specification: one table per category, in order 1..4
 const titles=xSpec().map(x=>x[0]).filter(t=>/^Сантехника: /.test(t));
 console.log(titles.join(' | '));
 const exp=['Сантехника: закладная','Сантехника: канализационные приборы','Сантехника: чистовая','Сантехника: оборудование'];
 const got=titles.filter(t=>exp.includes(t));
 if(got.join('|')!==exp.join('|'))throw new Error('spec sections: '+titles.join(' | '));
 const rows=Object.fromEntries(xSpec().map(x=>[x[0],x[1].map(r=>r.name).join(';')]));
 if(!/Водонагреватель/.test(rows[exp[3]]||''))throw new Error('boiler in equipment');
 if(/Водонагреватель/.test(rows[exp[2]]||''))throw new Error('boiler in finish');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
