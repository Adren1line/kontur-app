setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const draw=(loc,...p)=>{mkWall.loc=loc;const c=mkWall();for(const q of p)c.onPoint(q);c.onEnter&&c.onEnter();return S.ents.filter(e=>e.type==='wall').slice(-(p.length-1))};
 const J=()=>{documentState.docVer++;return joinsAll()};
 const joined=(w,k)=>{const E=J().get(w.id).ends[k==='a'?0:1];return E.parts.length?'L':E.host?'T':'-'};
 // 1. two walls drawn one by one along their faces (location line «side A»), meeting at the face corner
 const [w1]=draw('fa',P(0,0),P(4000,0));const [w2]=draw('fa',P(4000,0),P(4000,3000));
 console.log('face corner',JSON.stringify([w1.b,w2.a]),joined(w1,'b'),joined(w2,'a'));
 if(joined(w1,'b')!=='L'||joined(w2,'a')!=='L')throw new Error('corner of separately drawn walls');
 // 2. a wall drawn to the face of another one (axis 100 mm short) → T
 const [w3]=draw('c',P(2000,2500),P(2000,110));console.log('tee',JSON.stringify(w3.b),joined(w3,'b'));
 if(joined(w3,'b')!=='T')throw new Error('tee');
 // 3. a wall drawn from an outer face corner of another (centre line), slightly off
 S.ents.length=0;documentState.docVer++;
 const [a1]=draw('c',P(0,0),P(5000,0));const [a2]=draw('c',P(5097,103),P(5097,4000));
 console.log('outer corner',JSON.stringify([a1.b,a2.a]),joined(a1,'b'),joined(a2,'a'));
 if(joined(a1,'b')!=='L'||joined(a2,'a')!=='L')throw new Error('corner from the face corner');
 // 4. drawn in one go still works, and «Состыковать стены» fixes old walls
 S.ents.length=0;documentState.docVer++;
 const ch=draw('c',P(0,0),P(3000,0),P(3000,3000));if(joined(ch[0],'b')!=='L')throw new Error('chain');
 S.ents.length=0;documentState.docVer++;
 const o1={id:S.nextId++,type:'wall',a:P(0,0),b:P(3000,0),th:200,h:2700,z:0,layer:'Стены'},o2={id:S.nextId++,type:'wall',a:P(3150,-100),b:P(3150,3000),th:200,h:2700,z:0,layer:'Стены'};S.ents.push(o1,o2);
 if(joined(o1,'b')!=='-')throw new Error('setup');
 joinWallsCmd();console.log('joined old',JSON.stringify([o1.b,o2.a]),joined(o1,'b'),joined(o2,'a'));
 if(joined(o1,'b')!=='L'||joined(o2,'a')!=='L')throw new Error('join command');
 // a free end far from walls stays where it is
 const f={id:S.nextId++,type:'wall',a:P(0,2000),b:P(1500,2000),th:100,h:2700,z:0,layer:'Стены'};S.ents.push(f);joinWallsCmd();if(f.b.x!==1500)throw new Error('free end moved');
 // 5. walls already in the project (the case from the screenshot): the next edit joins them by itself
 S.ents.length=0;documentState.docVer++;
 const B=addEnt({type:'wall',a:P(-3000,-200),b:P(3000,-200),th:400,h:3000,z:0,layer:'Стены'});
 const V=addEnt({type:'wall',a:P(0,0),b:P(0,2000),th:125,h:3000,z:0,layer:'Стены'});
 const H=addEnt({type:'wall',a:P(-1500,2062.5),b:P(-62.5,2062.5),th:125,h:3000,z:0,layer:'Стены'});
 console.log('screenshot case',JSON.stringify([V.b,H.b]),joined(V,'b'),joined(H,'b'),'bottom',joined(V,'a'));
 if(joined(V,'b')!=='L'||joined(H,'b')!=='L'||joined(V,'a')!=='T')throw new Error('existing walls after an edit');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
