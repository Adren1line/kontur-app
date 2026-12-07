const fs=require('fs');
const t=fs.readFileSync(process.argv[2],'utf8').split('\n');
const V=[],F=[];
for(const l of t){if(l.startsWith('v '))V.push(l.trim().split(/\s+/).slice(1).map(Number));else if(l.startsWith('f ')){F.push(l.trim().split(/\s+/).slice(1).map(x=>+x.split('/')[0]-1))}}
const key=v=>v.map(x=>Math.round(x*1000)).join(',');
const id=new Map(),W=V.map(v=>{const k=key(v);if(!id.has(k))id.set(k,id.size);return id.get(k)});
const Fw=F.map(f=>f.map(i=>W[i])).filter(f=>f[0]!==f[1]&&f[1]!==f[2]&&f[0]!==f[2]);
const E=new Map();Fw.forEach((f,fi)=>{for(let i=0;i<3;i++){const k=f[i]+'_'+f[(i+1)%3];if(!E.has(k))E.set(k,[]);E.get(k).push(fi)}});
let same=0,opp=0,open=0,nm=0;
const seen=new Set();
for(const [k,fs_] of E){const [a,b]=k.split('_');const r=E.get(b+'_'+a);if(fs_.length>1)nm++;
 if(!r)open++;}
// pairs same direction = inconsistent: edge a_b appears in 2 faces
for(const [k,fs_] of E)if(fs_.length>1)same+=1;
console.log('welded verts',id.size,'faces',Fw.length,'edges w/ 2 same-dir faces',same,'open dir edges',open);
const und=new Map();for(const [k,f] of E){const [a,b]=k.split('_').map(Number);const u=a<b?a+'_'+b:b+'_'+a;und.set(u,(und.get(u)||0)+f.length)}
let c1=0,c2=0,c3=0;for(const n of und.values()){if(n===1)c1++;else if(n===2)c2++;else c3++}
console.log('undirected edges: boundary',c1,'manifold',c2,'nonmanifold',c3);
let inc=0,tot=0;const ud=new Map();
for(const [k,f] of E){const [a,b]=k.split('_').map(Number);const u=a<b?a+'_'+b:b+'_'+a;if(!ud.has(u))ud.set(u,[]);ud.get(u).push(a<b?1:-1)}
for(const l of ud.values())if(l.length===2){tot++;if(l[0]===l[1])inc++}
console.log('manifold edges inconsistent',inc,'of',tot);
