const fs=require('fs');
const t=fs.readFileSync(process.argv[2],'utf8').split('\n');
const V=[],F=[];let g='';
for(const l of t){if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1).map(Number));else if(l.startsWith('g ')||l.startsWith('o '))g=l.slice(2);else if(l.startsWith('f ')){F.push(l.trim().split(/\s+/).slice(1).map(x=>+x.split('/')[0]-1))}}
// components by shared vertices
const p=V.map((_,i)=>i);const f=x=>{while(p[x]!==x)x=p[x]=p[p[x]];return x};
for(const t of F){f(t[0]);for(const k of [1,2])p[f(t[k])]=f(t[0])}
const comp={};
for(const t of F){const r=f(t[0]);const a=V[t[0]],b=V[t[1]],c=V[t[2]];
 const v=(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
 const o=comp[r]||(comp[r]={n:0,vol:0,zmin:1e9,zmax:-1e9});o.n++;o.vol+=v;for(const q of [a,b,c]){o.zmin=Math.min(o.zmin,q[2]);o.zmax=Math.max(o.zmax,q[2])}}
for(const k in comp)console.log(k,JSON.stringify(comp[k]));
// edge manifold check
const E=new Map();for(const t of F)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3];const k=a+'_'+b;E.set(k,(E.get(k)||0)+1)}
let bad=0,open=0;for(const [k,n] of E){const [a,b]=k.split('_');if(n>1)bad++;if(!E.has(b+'_'+a))open++}
console.log('dup directed edges',bad,'open edges',open,'faces',F.length);
