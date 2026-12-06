const fs=require('fs');
const L=fs.readFileSync(process.argv[2],'utf8').split('\n');const V=[],F=[];
for(const l of L){if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1).map(Number));else if(l.startsWith('f '))F.push(l.trim().split(/\s+/).slice(1).map(s=>parseInt(s)-1));}
const key=v=>v.map(x=>Math.round(x/0.05)).join();const id=new Map(),par=[];
const vid=i=>{const k=key(V[i]);if(!id.has(k)){id.set(k,par.length);par.push(par.length)}return id.get(k)};
const find=x=>{while(par[x]!==x)x=par[x]=par[par[x]];return x};
const tw=F.map(f=>f.slice(0,3).map(vid));for(const w of tw)for(const q of w)par[find(q)]=find(w[0]);
const g=new Map();tw.forEach((w,i)=>{const r=find(w[0]);if(!g.has(r))g.set(r,{n:0,v:new Set(),b:[1e9,1e9,1e9,-1e9,-1e9,-1e9]});const c=g.get(r);c.n++;w.forEach(q=>c.v.add(q));for(const vi of F[i].slice(0,3))for(let k=0;k<3;k++){c.b[k]=Math.min(c.b[k],V[vi][k]);c.b[k+3]=Math.max(c.b[k+3],V[vi][k])}});
const Ls=[...g.values()].sort((a,b)=>b.v.size-a.v.size||a.b[0]-b.b[0]).slice(0,8);
Ls.forEach((c,k)=>console.log(k,c.n,c.v.size,c.b.map(x=>+x.toFixed(1)).join(' ')));
