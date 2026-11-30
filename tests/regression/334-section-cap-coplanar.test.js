// A face lying in the cut plane (a wall face on a face of the section cube) makes no section cap (black triangles in «3D-вид с секущим кубом»);
// a plane through the wall still gives its cap. Also: raw (software 3D) groups of a ceiling are carried in userData.rawKids, not added to a THREE group.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 S.ents.length=0;
 addEnt({type:'wall',a:P(0,0),b:P(4000,1500),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:'Стены'});syncWalls();documentState.docVer++;
 const G=soft3dGeo({allLv:true});console.log('tris',G.n);ok(G.n>0,'geometry');
 const L=Math.hypot(4000,1500),dx=4000/L,dy=1500/L;
 const nrm=[-dy,dx,0];            // perpendicular to the wall axis; the wall face is at +100 along it
 const caps=off=>{const cv=document.createElement('canvas').getContext('2d');
  const cam=camOf({dir:[nrm[0]*0.8+dx*0.3,nrm[1]*0.8+dy*0.3,-0.5],tgt:[2000,750,1350],N:20});
  return soft3dPaint(cv,G,cam,{k:1,w:300,h:300,clip:[{n:nrm.slice(),d:off,cap:true}],style:'revit'}).caps};
 const face=caps(-100),mid=caps(0);
 console.log('caps: plane on the face',face,'plane through the wall',mid);
 ok(mid>0,'a plane through the wall gives a cap');
 ok(face===0,'a plane on the wall face gives no cap: '+face);
 // raw groups
 const g={userData:{},add(){throw new Error('THREE group must not receive a raw group')}};
 const raw={isRaw:true,raw:[],children:[],userData:{}};groupAddMesh(g,raw);ok(g.userData.rawKids&&g.userData.rawKids[0]===raw,'raw group carried');
 const real={isObject3D:true};let got=null;const g2={userData:{},add(c){got=c}};groupAddMesh(g2,real);ok(got===real&&!g2.userData.rawKids,'THREE object added');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
