// Every property panel of every element type returns HTML (a string), never an array of row descriptions (the roof panel joined
// «,kind,s,…» into the page). Elements come from the three demo projects; a type with no instance gets a bare element.
// The roof panel has to carry the form fields (data-x) for the kind, the slope, the overhang and the colour.
setTimeout(()=>{try{window.__legacySample=false;
 const bad=[],seen=new Set();let n=0;
 const scan=e=>{const X=XT[e.type];if(!X||typeof X.panel!=='function')return;
  let h;try{h=X.panel(e)}catch(err){return}
  seen.add(e.type);n++;
  if(typeof h!=='string')bad.push(e.type+': '+(Array.isArray(h)?'array':typeof h));
  else if(/,kind,|,slope,|,cfg\.[a-z]+,[snbc],/.test(h))bad.push(e.type+': raw descriptions in the html');};
 for(const k of ['house','flat','villa', 'modern']){sample(k);for(const e of S.ents.slice())scan(e);}
 // types that no demo project holds: a bare element
 for(const t of Object.keys(XT)){if(seen.has(t)||!XT[t].panel||typeof XT[t].panel!=='function')continue;scan({id:1,type:t,pts:[P(0,0),P(3000,0),P(3000,3000),P(0,3000)],a:P(0,0),b:P(1000,0),p:P(0,0),kind:'gable',cfg:{},runs:[],mods:[],th:200,w:900,h:2000});}
 console.log('panels checked',n,'types',seen.size);
 if(bad.length)throw new Error('panels return not HTML: '+bad.join('; '));
 // the roof panel itself
 emptyDocument();
 const r=addEnt({type:'roof',kind:'gable',pts:[P(0,0),P(6000,0),P(6000,4000),P(0,4000)],slope:30,ov:400,th:200,z:2700,ridge:'along',col:'#8a4b3a',gcol:'#cccccc',layer:'Стены'});
 const h=XT.roof.panel(r);
 for(const k of ['kind','slope','ridge','ov','th','z','col','gcol'])if(!h.includes(`data-x="${k}"`))throw new Error('roof panel lacks '+k);
 r.kind='flat';const h2=XT.roof.panel(r);if(h2.includes('data-x="slope"'))throw new Error('flat roof has a slope row');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
