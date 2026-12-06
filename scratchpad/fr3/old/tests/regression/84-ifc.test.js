setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 // a second level with a copy of the walls, so the storeys and the elevations are exercised
 const L=LV();const lv2={id:L.nid++,n:'Мансарда',z:6000,h:3000,top:-80,slab:200};L.list.push(lv2);L.ents[lv2.id]=S.ents.filter(e=>e.type==='wall').slice(0,4).map(e=>({...JSON.parse(JSON.stringify(e)),id:S.nextId++}));
 const {text,stats}=writeIFC();console.log('types',JSON.stringify(L.list.map(l=>(l.id===L.cur?S.ents:L.ents[l.id]).reduce((m,e)=>(m[e.type]=(m[e.type]||0)+1,m),{}))));console.log('ifc',(text.length/1e6).toFixed(2),'MB',JSON.stringify(stats));
 if(!/^ISO-10303-21;/.test(text)||!text.includes("FILE_SCHEMA(('IFC4'))")||!/END-ISO-10303-21;\s*$/.test(text))throw new Error('envelope');
 const lines=text.split('\n').filter(l=>l.startsWith('#'));const ids=new Set();let max=0;
 for(const l of lines){const m=/^#(\d+)=([A-Z0-9]+)\((.*)\);$/.exec(l);if(!m)throw new Error('line '+l.slice(0,80));ids.add(+m[1]);max=Math.max(max,+m[1])}
 for(const l of lines){const body=l.replace(/'(?:[^']|'')*'/g,"''");for(const r of body.matchAll(/#(\d+)/g))if(r.index>0&&!ids.has(+r[1]))throw new Error('dangling #'+r[1]+' in '+l.slice(0,60))}
 // attribute counts of the IFC4 entities
 const argc=l=>{const b=l.slice(l.indexOf('(')+1,l.lastIndexOf(')')).replace(/'(?:[^']|'')*'/g,"''");let d=0,n=1;for(const c of b){if(c==='(')d++;else if(c===')')d--;else if(c===','&&!d)n++}return n};
 const need={IFCWALL:9,IFCDOOR:13,IFCWINDOW:13,IFCSLAB:9,IFCOPENINGELEMENT:9,IFCBUILDINGSTOREY:10,IFCSITE:14,IFCBUILDING:12,IFCPROJECT:9,IFCSPACE:11,IFCMATERIALLAYER:7,IFCMATERIALLAYERSETUSAGE:5,IFCWALLTYPE:10,IFCTRIANGULATEDFACESET:5,IFCRELVOIDSELEMENT:6,IFCRELFILLSELEMENT:6,IFCFURNITURE:9,IFCPROPERTYSET:5,IFCELEMENTQUANTITY:6,IFCSTYLEDITEM:3};
 const seen={};for(const l of lines){const t=/^#\d+=([A-Z0-9]+)\(/.exec(l)[1];seen[t]=(seen[t]||0)+1;if(need[t]&&argc(l)!==need[t])throw new Error(t+' has '+argc(l)+' attributes: '+l.slice(0,120))}
 console.log('classes',JSON.stringify(Object.fromEntries(Object.entries(seen).filter(([k])=>need[k]))));
 for(const k of ['IFCWALL','IFCDOOR','IFCWINDOW','IFCOPENINGELEMENT','IFCRELVOIDSELEMENT','IFCRELFILLSELEMENT','IFCMATERIALLAYERSETUSAGE','IFCFURNITURE','IFCCOVERING','IFCSPACE','IFCOUTLET'])if(!seen[k])throw new Error('missing '+k);
 if(stats.storeys!==L.list.length||seen.IFCBUILDINGSTOREY!==L.list.length)throw new Error('storeys');
 if(!text.includes("IFCBUILDINGSTOREY(")||!/IFCBUILDINGSTOREY\([^;]*,6000\.\);/.test(text))throw new Error('elevation');
 const walls=L.list.reduce((s,l)=>s+(l.id===L.cur?S.ents:L.ents[l.id]).filter(e=>e.type==='wall').length,0);if(seen.IFCWALL!==walls)throw new Error('walls '+seen.IFCWALL+' vs '+walls);
 if(seen.IFCRELVOIDSELEMENT!==stats.openings||seen.IFCRELFILLSELEMENT!==seen.IFCDOOR+seen.IFCWINDOW)throw new Error('voids / fills');
 // stable GlobalIds: same project, same ids
 const g1=text.match(/IFCWALL\('([^']+)'/)[1];const g2=writeIFC().text.match(/IFCWALL\('([^']+)'/)[1];if(g1!==g2||g1.length!==22||!/^[0-9A-Za-z_$]{22}$/.test(g1))throw new Error('guid '+g1+' '+g2);
 const all=new Set(text.match(/\('[0-9A-Za-z_$]{22}',\$/g));const n=text.match(/\('[0-9A-Za-z_$]{22}',\$/g).length;if(all.size!==n)throw new Error('duplicate GlobalId '+(n-all.size));
 // cyrillic as \X2\
 if(!text.includes('\\X2\\')||/[^\x00-\x7f]/.test(text))throw new Error('non-ascii');
 if(stepStr("Д'Б\\")!=="'\\X2\\0414\\X0\\''\\X2\\0411\\X0\\\\\\'")throw new Error('stepStr '+stepStr("Д'Б\\"));
 // native placement from a mesh: oriented rectangle of a wall
 const r=minRect([[0,0],[4000,0],[4000,200],[0,200],[1000,0],[1000,200]].map(([x,y])=>[x*Math.cos(0.5)-y*Math.sin(0.5),x*Math.sin(0.5)+y*Math.cos(0.5)]));console.log('minRect',JSON.stringify(r));
 if(Math.abs(r.L-4000)>1e-6||Math.abs(r.W-200)>1e-6||r.fill<0.99)throw new Error('minRect');
 // round trip through the app's own IFC reader: a small exact THREE (vectors, 4×4 matrices) for the parser in Node
 class V2{constructor(x=0,y=0){this.x=x;this.y=y}set(x,y){this.x=x;this.y=y;return this}clone(){return new V2(this.x,this.y)}}
 class V3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}clone(){return new V3(this.x,this.y,this.z)}copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this}subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this}
  multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}length(){return Math.hypot(this.x,this.y,this.z)}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}
  normalize(){const l=this.length()||1;return this.multiplyScalar(1/l)}dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}cross(v){return this.crossVectors(this.clone(),v)}
  crossVectors(a,b){const x=a.y*b.z-a.z*b.y,y=a.z*b.x-a.x*b.z,z=a.x*b.y-a.y*b.x;this.x=x;this.y=y;this.z=z;return this}distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z)}
  applyMatrix4(m){const e=m.elements,x=this.x,y=this.y,z=this.z,w=1/(e[3]*x+e[7]*y+e[11]*z+e[15]||1);this.x=(e[0]*x+e[4]*y+e[8]*z+e[12])*w;this.y=(e[1]*x+e[5]*y+e[9]*z+e[13])*w;this.z=(e[2]*x+e[6]*y+e[10]*z+e[14])*w;return this}}
 class M4{constructor(){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
  set(a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p){const t=this.elements;t[0]=a;t[4]=b;t[8]=c;t[12]=d;t[1]=e;t[5]=f;t[9]=g;t[13]=h;t[2]=i;t[6]=j;t[10]=k;t[14]=l;t[3]=m;t[7]=n;t[11]=o;t[15]=p;return this}
  identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)}clone(){const m=new M4();m.elements=this.elements.slice();return m}copy(m){this.elements=m.elements.slice();return this}
  makeScale(x,y,z){return this.set(x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1)}makeBasis(x,y,z){return this.set(x.x,y.x,z.x,0,x.y,y.y,z.y,0,x.z,y.z,z.z,0,0,0,0,1)}
  setPosition(x,y,z){if(typeof x==='object'){z=x.z;y=x.y;x=x.x}const t=this.elements;t[12]=x;t[13]=y;t[14]=z;return this}
  multiply(m){return this.multiplyMatrices(this,m)}premultiply(m){return this.multiplyMatrices(m,this)}
  multiplyMatrices(a,b){const A=a.elements,B=b.elements,r=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=A[k*4+i]*B[j*4+k];r[j*4+i]=s}this.elements=r;return this}
  invert(){const m=this.elements,inv=new Array(16);
   inv[0]=m[5]*m[10]*m[15]-m[5]*m[11]*m[14]-m[9]*m[6]*m[15]+m[9]*m[7]*m[14]+m[13]*m[6]*m[11]-m[13]*m[7]*m[10];inv[4]=-m[4]*m[10]*m[15]+m[4]*m[11]*m[14]+m[8]*m[6]*m[15]-m[8]*m[7]*m[14]-m[12]*m[6]*m[11]+m[12]*m[7]*m[10];
   inv[8]=m[4]*m[9]*m[15]-m[4]*m[11]*m[13]-m[8]*m[5]*m[15]+m[8]*m[7]*m[13]+m[12]*m[5]*m[11]-m[12]*m[7]*m[9];inv[12]=-m[4]*m[9]*m[14]+m[4]*m[10]*m[13]+m[8]*m[5]*m[14]-m[8]*m[6]*m[13]-m[12]*m[5]*m[10]+m[12]*m[6]*m[9];
   inv[1]=-m[1]*m[10]*m[15]+m[1]*m[11]*m[14]+m[9]*m[2]*m[15]-m[9]*m[3]*m[14]-m[13]*m[2]*m[11]+m[13]*m[3]*m[10];inv[5]=m[0]*m[10]*m[15]-m[0]*m[11]*m[14]-m[8]*m[2]*m[15]+m[8]*m[3]*m[14]+m[12]*m[2]*m[11]-m[12]*m[3]*m[10];
   inv[9]=-m[0]*m[9]*m[15]+m[0]*m[11]*m[13]+m[8]*m[1]*m[15]-m[8]*m[3]*m[13]-m[12]*m[1]*m[11]+m[12]*m[3]*m[9];inv[13]=m[0]*m[9]*m[14]-m[0]*m[10]*m[13]-m[8]*m[1]*m[14]+m[8]*m[2]*m[13]+m[12]*m[1]*m[10]-m[12]*m[2]*m[9];
   inv[2]=m[1]*m[6]*m[15]-m[1]*m[7]*m[14]-m[5]*m[2]*m[15]+m[5]*m[3]*m[14]+m[13]*m[2]*m[7]-m[13]*m[3]*m[6];inv[6]=-m[0]*m[6]*m[15]+m[0]*m[7]*m[14]+m[4]*m[2]*m[15]-m[4]*m[3]*m[14]-m[12]*m[2]*m[7]+m[12]*m[3]*m[6];
   inv[10]=m[0]*m[5]*m[15]-m[0]*m[7]*m[13]-m[4]*m[1]*m[15]+m[4]*m[3]*m[13]+m[12]*m[1]*m[7]-m[12]*m[3]*m[5];inv[14]=-m[0]*m[5]*m[14]+m[0]*m[6]*m[13]+m[4]*m[1]*m[14]-m[4]*m[2]*m[13]-m[12]*m[1]*m[6]+m[12]*m[2]*m[5];
   inv[3]=-m[1]*m[6]*m[11]+m[1]*m[7]*m[10]+m[5]*m[2]*m[11]-m[5]*m[3]*m[10]-m[9]*m[2]*m[7]+m[9]*m[3]*m[6];inv[7]=m[0]*m[6]*m[11]-m[0]*m[7]*m[10]-m[4]*m[2]*m[11]+m[4]*m[3]*m[10]+m[8]*m[2]*m[7]-m[8]*m[3]*m[6];
   inv[11]=-m[0]*m[5]*m[11]+m[0]*m[7]*m[9]+m[4]*m[1]*m[11]-m[4]*m[3]*m[9]-m[8]*m[1]*m[7]+m[8]*m[3]*m[5];inv[15]=m[0]*m[5]*m[10]-m[0]*m[6]*m[9]-m[4]*m[1]*m[10]+m[4]*m[2]*m[9]+m[8]*m[1]*m[6]-m[8]*m[2]*m[5];
   const det=m[0]*inv[0]+m[1]*inv[4]+m[2]*inv[8]+m[3]*inv[12];this.elements=inv.map(v=>v/(det||1));return this}}
 const sig=a=>a.filter(e=>e.type==='door'||e.type==='window').map(e=>e.type+Math.round(e.w)+'x'+Math.round(e.h)+'@'+Math.round(+e.sill||0)).sort().join(' ');const ops0=sig(L.list.flatMap(l=>l.id===L.cur?S.ents:L.ents[l.id]));
 const T0=globalThis.THREE;globalThis.THREE={Vector2:V2,Vector3:V3,Matrix4:M4,ShapeUtils:{triangulateShape:c=>c.slice(2).map((_,i)=>[0,i+1,i+2])}};
 const walls0=walls,doors0=seen.IFCDOOR,wins0=seen.IFCWINDOW,lens0=L.list.reduce((s,l)=>s+(l.id===L.cur?S.ents:L.ents[l.id]).filter(e=>e.type==='wall').reduce((a,w)=>a+Math.hypot(w.b.x-w.a.x,w.b.y-w.a.y),0),0);
 parseIFC(text).then(els=>{try{globalThis.THREE=T0;
  const c={};for(const e of els)c[e.cls]=(c[e.cls]||0)+1;console.log('parsed',els.length,JSON.stringify(c),'storeys',JSON.stringify(els.storeys));
  if(els.storeys.length!==3||Math.abs(els.storeys[2].z-6000)>1e-6)throw new Error('parsed storeys');
  if(c.IFCWALL!==walls0||c.IFCDOOR!==doors0||c.IFCWINDOW!==wins0)throw new Error('parsed classes');
  const vd=els.filter(e=>e.void).length,hd=els.filter(e=>!e.void&&e.host!=null).length;console.log('voids',vd,'hosted',hd);if(vd!==stats.openings||hd!==doors0+wins0)throw new Error('voids/fills read');
  const w0=els.find(e=>e.cls==='IFCWALL');if(!w0.psets['Qto_WallBaseQuantities']||!w0.psets['Контур']||!w0.type)throw new Error('psets / type '+JSON.stringify(w0.psets).slice(0,200));
  // into an empty project: levels by the storeys, native walls with the doors and windows in them
  S.ents.length=0;S.x.lv=null;const Ln=LV();let inst=0;
  const r=ifcToProject(els,{levels:true,native:true},P(0,0),el=>{S.ents.push({id:S.nextId++,type:'inst',asset:'x',p:P(0,0),rot:0,z:0,layer:'0'});inst++});
  console.log('import',JSON.stringify(r),JSON.stringify(Ln.list.map(l=>[l.n,l.z])));
  if(Ln.list.length!==3||Ln.list[2].n!=='Мансарда'||Ln.list[2].z!==6000)throw new Error('levels');
  if(r.walls!==walls0||r.doors!==doors0||r.windows!==wins0)throw new Error('native '+JSON.stringify(r));
  const W=Ln.list.flatMap(l=>(l.id===Ln.cur?S.ents:Ln.ents[l.id]).filter(e=>e.type==='wall'));const lens=W.reduce((a,w)=>a+Math.hypot(w.b.x-w.a.x,w.b.y-w.a.y),0);
  console.log('wall length',Math.round(lens0),'→',Math.round(lens),'z of the top walls',W.slice(-1)[0].z);if(Math.abs(lens-lens0)>lens0*0.12)throw new Error('wall lengths');
  const D=Ln.list.flatMap(l=>(l.id===Ln.cur?S.ents:Ln.ents[l.id]).filter(e=>e.type==='door'||e.type==='window'));if(D.some(d=>!W.some(w=>w.id===d.host)))throw new Error('hosts');
  if(sig(D)!==ops0)throw new Error('opening sizes\n'+ops0+'\n'+sig(D));const win=D.find(d=>d.type==='window');console.log('window',win.w,win.h,win.sill);if(!(win.sill>300))throw new Error('sill');
  console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}}).catch(err=>{globalThis.THREE=T0;console.log('ERR',err.stack)});
 return;
 }catch(err){console.log('ERR',err.stack)}},150);
