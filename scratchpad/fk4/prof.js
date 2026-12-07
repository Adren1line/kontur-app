const fs=require('fs');const t=fs.readFileSync('models/src/furniture/leg/kleg-100/model.obj','utf8').split('\n');
const V=[],F=[];for(const l of t){if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1).map(Number));else if(l.startsWith('f '))F.push(l.trim().split(/\s+/).slice(1).map(x=>+x.split('/')[0]-1))}
const id=new Map(),par=[];const vid=i=>{const k=V[i].map(x=>Math.round(x/0.05)).join();if(!id.has(k)){id.set(k,par.length);par.push(par.length)}return id.get(k)};
const find=x=>{while(par[x]!==x)x=par[x]=par[par[x]];return x};
const W=F.map(f=>f.map(vid));for(const w of W)for(const q of w)par[find(q)]=find(w[0]);
const g=new Map();W.forEach((w,i)=>{const r=find(w[0]);if(!g.has(r))g.set(r,{v:new Set(),f:[]});const c=g.get(r);c.f.push(i);w.forEach(q=>c.v.add(q))});
const L=[...g.values()].sort((a,b)=>b.v.size-a.v.size);
for(const k of [1,3,4]){const c=L[k];const bins={};for(const i of c.f)for(const vi of F[i]){const v=V[vi];const z=Math.round(v[2]*2)/2;const r=Math.hypot(v[0]-29.7,v[1]-29.7);(bins[z]=bins[z]||[1e9,0])[0]=Math.min(bins[z][0],r);bins[z][1]=Math.max(bins[z][1],r)}
console.log('comp',k);for(const z of Object.keys(bins).map(Number).sort((a,b)=>a-b))console.log(z,bins[z][0].toFixed(1),bins[z][1].toFixed(1))}
