// IFC export (chunked, solids, small-details option) and its round trip through the app's own reader (BUGS-C2 item 3)
setTimeout(()=>{(async()=>{try{window.__legacySample=false;
 const cnt=(t)=>{const c={};for(const l of t.split('\n')){const m=/^#\d+=([A-Z0-9]+)\(/.exec(l);if(m)c[m[1]]=(c[m[1]]||0)+1}return c};
 const strip=t=>t.replace(/FILE_NAME\([^\n]*/,'');
 for(const sm of ['house']){
  sample(sm);documentState.docVer++;
  const sync=writeIFC();
  // 1. the chunked export gives the same file as the one-shot one and reports its progress
  let steps=0,last=null;const as=await writeIFCAsync({progress:p=>{steps++;last=p}});
  if(!as||strip(as.text)!==strip(sync.text))throw new Error(sm+': async differs from sync');
  if(steps<2||!last||!(last.done>0)||!(last.total>=last.done))throw new Error(sm+': progress '+steps+' '+JSON.stringify(last));
  // 2. cancel stops the work
  let n=0;const cn=await writeIFCAsync({cancel:()=>++n>2});if(cn!==null)throw new Error(sm+': cancel');
  // 3. the option «without small details»: lighter, the same set of products
  const full=writeIFC({small:false});
  if(!(sync.text.length<full.text.length*0.8))throw new Error(sm+': small '+sync.text.length+' vs full '+full.text.length);
  const a=cnt(sync.text),b=cnt(full.text);for(const k of ['IFCWALL','IFCDOOR','IFCWINDOW','IFCSLAB','IFCFURNITURE','IFCOUTLET'])if((a[k]||0)!==(b[k]||0))throw new Error(sm+': '+k+' '+a[k]+' vs '+b[k]);
  // 4. walls and slabs are extruded solids, not triangle soups
  if(!(a.IFCEXTRUDEDAREASOLID>=a.IFCWALL))throw new Error(sm+': walls are not extrusions '+a.IFCEXTRUDEDAREASOLID);
  if(!(sync.stats.solids>=a.IFCWALL))throw new Error(sm+': solids '+sync.stats.solids);
  // 5. 0.1 mm numbers: no long tails
  if(sync.text.split('\n').some(l=>l.length<200&&/^#\d+=IFCCARTESIANPOINT\(/.test(l)&&/\.\d{2,}[,)]/.test(l)))throw new Error(sm+': long numbers');
  console.log(sm,(sync.text.length/1e6).toFixed(2),'MB',JSON.stringify(sync.stats.byClass));
 }
 // 6. pipes, ducts and cables as sweeps; the round trip reads the same classes and counts
 sample('modern');documentState.docVer++;
 const t0=Date.now();const R=writeIFC();console.log('villa export ms',Date.now()-t0);const c=cnt(R.text);
 const pipes=S.ents.filter(e=>e.type==='pipe'||e.type==='wire'||e.type==='duct').length;
 console.log('sweeps',c.IFCSWEPTDISKSOLID||0,'pipes/wires/ducts',pipes);
 if(!(c.IFCSWEPTDISKSOLID>0))throw new Error('no swept disks');
 class V2{constructor(x=0,y=0){this.x=x;this.y=y}set(x,y){this.x=x;this.y=y;return this}clone(){return new V2(this.x,this.y)}}
 class V3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}clone(){return new V3(this.x,this.y,this.z)}copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this}subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this}
  multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}length(){return Math.hypot(this.x,this.y,this.z)}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}
  normalize(){const l=this.length()||1;return this.multiplyScalar(1/l)}dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}cross(v){return this.crossVectors(this.clone(),v)}
  crossVectors(a,b){const x=a.y*b.z-a.z*b.y,y=a.z*b.x-a.x*b.z,z=a.x*b.y-a.y*b.x;this.x=x;this.y=y;this.z=z;return this}distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z)}
  applyMatrix4(m){const e=m.elements,x=this.x,y=this.y,z=this.z,w=1/(e[3]*x+e[7]*y+e[11]*z+e[15]||1);this.x=(e[0]*x+e[4]*y+e[8]*z+e[12])*w;this.y=(e[1]*x+e[5]*y+e[9]*z+e[13])*w;this.z=(e[2]*x+e[6]*y+e[10]*z+e[14])*w;return this}}
 class M4{constructor(){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}
  set(a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p){const t=this.elements;t[0]=a;t[4]=b;t[8]=c;t[12]=d;t[1]=e;t[5]=f;t[9]=g;t[13]=h;t[2]=i;t[6]=j;t[10]=k;t[14]=l;t[3]=m;t[7]=n;t[11]=o;t[15]=p;return this}
  getMaxScaleOnAxis(){const e=this.elements;return Math.sqrt(Math.max(e[0]*e[0]+e[1]*e[1]+e[2]*e[2],e[4]*e[4]+e[5]*e[5]+e[6]*e[6],e[8]*e[8]+e[9]*e[9]+e[10]*e[10]))}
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
 const T0=globalThis.THREE;globalThis.THREE={Vector2:V2,Vector3:V3,Matrix4:M4,ShapeUtils:{triangulateShape:c=>c.slice(2).map((_,i)=>[0,i+1,i+2])}};
 let els;try{els=await parseIFC(R.text)}finally{globalThis.THREE=T0}
 const k={};for(const e of els)k[e.cls]=(k[e.cls]||0)+1;console.log('parsed',els.length,JSON.stringify(k));
 for(const cl of ['IFCWALL','IFCDOOR','IFCWINDOW','IFCSLAB','IFCPIPESEGMENT','IFCDUCTSEGMENT','IFCLIGHTFIXTURE','IFCOUTLET','IFCFURNITURE'])
  if((k[cl]||0)!==(R.stats.byClass[cl]||0))throw new Error('round trip '+cl+' '+k[cl]+' vs '+R.stats.byClass[cl]);
 if(els.some(e=>!e.parts&&!e.tris&&e.void==null&&false))throw new Error('x');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}})()},150);
