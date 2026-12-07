const fs=require('fs');const t=fs.readFileSync(process.argv[2],'utf8').split('\n');
const V=[],F=[];for(const l of t){if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1).map(Number));else if(l.startsWith('f '))F.push(l.trim().split(/\s+/).slice(1).map(x=>+x.split('/')[0]-1))}
const id=new Map(),par=[];const vid=i=>{const k=V[i].map(x=>Math.round(x/0.05)).join();if(!id.has(k)){id.set(k,par.length);par.push(par.length)}return id.get(k)};
const find=x=>{while(par[x]!==x)x=par[x]=par[par[x]];return x};
const W=F.map(f=>f.map(vid));for(const w of W)for(const q of w)par[find(q)]=find(w[0]);
const g=new Map();W.forEach((w,i)=>{const r=find(w[0]);if(!g.has(r))g.set(r,{v:new Set(),lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9],n:0});const c=g.get(r);c.n++;w.forEach(q=>c.v.add(q));for(const vi of F[i])for(let k=0;k<3;k++){c.lo[k]=Math.min(c.lo[k],V[vi][k]);c.hi[k]=Math.max(c.hi[k],V[vi][k])}});
[...g.values()].sort((a,b)=>b.v.size-a.v.size).slice(0,6).forEach((c,k)=>console.log(k,c.n,'tris z',c.lo[2].toFixed(1),c.hi[2].toFixed(1),'x',c.lo[0].toFixed(0),c.hi[0].toFixed(0)));
