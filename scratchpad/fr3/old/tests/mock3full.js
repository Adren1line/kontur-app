const B=require('./mock3.js');const V3=B.Vector3;
V3.prototype.distanceTo=function(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z)};V3.prototype.set=function(x,y,z){this.x=x;this.y=y;this.z=z;return this};V3.prototype.copy=function(v){this.x=v.x;this.y=v.y;this.z=v.z;return this};V3.prototype.project=function(){return this.clone()};V3.prototype.addScaledVector=function(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this};V3.prototype.setScalar=function(s){this.x=this.y=this.z=s;return this};
let ID=0;
class O3{constructor(){this.id=++ID;this.children=[];this.parent=null;this.visible=true;this.position=new V3();this.rotation={x:0,y:0,z:0,set(){}};this.scale=new V3(1,1,1);this.userData={};this.up=new V3(0,1,0);this.castShadow=false;this.receiveShadow=false}
 add(...o){for(const c of o){if(c.parent)c.parent.remove(c);c.parent=this;this.children.push(c)}return this}remove(...o){for(const c of o){const i=this.children.indexOf(c);if(i>=0){this.children.splice(i,1);c.parent=null}}return this}
 traverse(f){f(this);for(const c of this.children.slice())c.traverse(f)}traverseVisible(f){if(!this.visible)return;f(this);for(const c of this.children)c.traverseVisible(f)}
 updateMatrixWorld(){}lookAt(){}updateProjectionMatrix(){}clone(){return new this.constructor()}}
class Mesh extends O3{constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true}}
class LS extends O3{constructor(g,m){super();this.geometry=g;this.material=m;this.isLineSegments=true}}
class Mat{constructor(o={}){this.userData={};Object.assign(this,o);this.color=o.color||{}}clone(){const m=new this.constructor({});Object.assign(m,this);m.__clone=true;return m}dispose(){}}
class LBM extends Mat{constructor(o){super(o);this.isLineBasicMaterial=true}}
class Geo{constructor(){this.attributes={}}setAttribute(k,a){this.attributes[k]=a}computeVertexNormals(){}dispose(){}setFromPoints(){return this}setIndex(){}computeBoundingBox(){}}
class EG extends Geo{constructor(g){super();this.attributes=g?g.attributes:{}}}
class BA{constructor(a,n){this.array=a;this.itemSize=n;this.count=a.length/n}}
class Box3{constructor(a,b){this.min=a||new V3(Infinity,Infinity,Infinity);this.max=b||new V3(-Infinity,-Infinity,-Infinity)}isEmpty(){return this.max.x<this.min.x}
 expandByPoint(p){this.min.x=Math.min(this.min.x,p.x);this.min.y=Math.min(this.min.y,p.y);this.min.z=Math.min(this.min.z,p.z);this.max.x=Math.max(this.max.x,p.x);this.max.y=Math.max(this.max.y,p.y);this.max.z=Math.max(this.max.z,p.z);return this}
 expandByObject(o){o.traverse(m=>{const p=m.geometry&&m.geometry.attributes&&m.geometry.attributes.position;if(!p||!p.array)return;let off=new V3();for(let q=m;q;q=q.parent)off.add(q.position);for(let i=0;i<p.array.length;i+=3*Math.max(1,Math.floor(p.array.length/300/3)))this.expandByPoint(new V3(p.array[i]+off.x,p.array[i+1]+off.y,p.array[i+2]+off.z))});return this}
 setFromObject(o){this.min=new V3(Infinity,Infinity,Infinity);this.max=new V3(-Infinity,-Infinity,-Infinity);return this.expandByObject(o)}getCenter(t){return t.set((this.min.x+this.max.x)/2,(this.min.y+this.max.y)/2,(this.min.z+this.max.z)/2)}getSize(t){return t.set(this.max.x-this.min.x,this.max.y-this.min.y,this.max.z-this.min.z)}}
class Color{constructor(){}setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this}convertSRGBToLinear(){return this}set(){return this}}
global.RENDERS=[];
class Renderer{constructor(){this.domElement=document.createElement('canvas');this.shadowMap={};this.clippingPlanes=[]}setPixelRatio(){}setSize(){}setClearColor(){}
 render(scene){const vis=[];const walk=(o,v)=>{if(!o.visible)return;if((o.isMesh)&&o.userData.part!==undefined)vis.push({part:o.userData.part,ghost:!!o.material.__clone});for(const c of o.children)walk(c)};walk(scene);RENDERS.push(vis)}}
class Plane{constructor(n,c){this.normal=n;this.constant=c}}
class Cam extends O3{constructor(){super();this.isCamera=true}}
module.exports=Object.assign({},B,{OctahedronGeometry:Geo,Object3D:O3,Group:O3,Scene:O3,Mesh,LineSegments:LS,MeshStandardMaterial:Mat,MeshBasicMaterial:Mat,LineBasicMaterial:LBM,LineDashedMaterial:LBM,BufferGeometry:Geo,EdgesGeometry:EG,BufferAttribute:BA,Float32BufferAttribute:BA,Box3,Color,WebGLRenderer:Renderer,Plane,OrthographicCamera:Cam,PerspectiveCamera:Cam,DoubleSide:2,
 HemisphereLight:O3,AmbientLight:O3,DirectionalLight:class extends O3{constructor(){super();this.target=new O3();this.shadow={mapSize:{set(){}},camera:{updateProjectionMatrix(){}}}}},GridHelper:O3});
