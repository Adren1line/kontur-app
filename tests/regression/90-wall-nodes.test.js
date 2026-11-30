setTimeout(()=>{try{window.__legacySample=false;
 const W=(a,b,th)=>{const w={id:S.nextId++,type:'wall',a,b,th,h:2700,z:0,layer:'Стены'};S.ents.push(w);return w};
 const check=(name,ws,node)=>{documentState.docVer++;
  const polys=ws.map(w=>wallInfo(w).poly);let over=0,cover=0,n=0;const R=500;
  for(let x=node.x-R;x<=node.x+R;x+=10)for(let y=node.y-R;y<=node.y+R;y+=10){const p=P(x,y);const k=polys.filter(q=>inPoly(p,q)).length;if(k>1)over++;}
  // the node itself and a ring around it along each wall are covered
  for(const w of ws){const far=dist(w.a,node)<1?w.b:w.a;const u=nrm(sub(far,node));for(let t=Math.max(w.th,250);t<450;t+=20){n++;if(polys.some(q=>inPoly(add(node,mul(u,t)),q)))cover++;}}
  const nodeIn=polys.some(q=>inPoly(P(node.x+1,node.y+1),q)||inPoly(P(node.x-1,node.y-1),q));
  console.log(name,'overlap samples',over,'covered',cover+'/'+n,'node',nodeIn);
  if(over>3)throw new Error(name+': walls overlap ('+over+')');if(cover<n)throw new Error(name+': gap along a wall');};
 // 1. the screenshot: an L of thick walls and a partition going on from the corner
 S.ents.length=0;let o=P(0,0);
 const h=W(P(-3000,0),o,400),v=W(o,P(0,-3000),400),p=W(o,P(0,2500),125);check('L + partition',[h,v,p],o);
 // the partition stops at the face of the thick wall
 const pp=wallInfo(p).poly;const yMin=Math.min(...pp.map(q=>q.y));console.log('partition starts at',yMin);if(Math.abs(yMin-200)>1)throw new Error('partition end '+yMin);
 // 2. a T made of three walls ending in one point
 S.ents.length=0;const t1=W(P(-3000,0),o,200),t2=W(o,P(3000,0),200),t3=W(o,P(0,3000),100);check('T of three',[t1,t2,t3],o);
 // 3. a cross of four walls ending in one point, equal and mixed thickness
 S.ents.length=0;const c=[W(P(-3000,0),o,200),W(o,P(3000,0),200),W(o,P(0,3000),200),W(P(0,-3000),o,200)];check('cross 4 equal',c,o);
 S.ents.length=0;const c2=[W(P(-3000,0),o,300),W(o,P(3000,0),300),W(o,P(0,3000),100),W(P(0,-3000),o,125)];check('cross 4 mixed',c2,o);
 // 4. three walls at 120°
 S.ents.length=0;const y=[W(o,P(3000,0),200),W(o,P(-1500,2598),200),W(o,P(-1500,-2598),200)];check('Y',y,o);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
