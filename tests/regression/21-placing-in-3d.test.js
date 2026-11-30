setTimeout(()=>{try{
 if(!V3.inited)init3D();
 const fakeRay=(pt,hitObj)=>()=>({rc:{intersectObjects:()=>hitObj?[{object:hitObj,point:new THREE.Vector3(pt[0],pt[1],pt[2]),face:null}]:[],ray:{intersectPlane:(pl,t)=>{t.x=pt[0];t.y=pt[1];t.z=-pl.constant;return t}}},mx:400,my:300,rect:{width:800,height:600,left:0,top:0}});
 modes.osnap=false;modes.ortho=false;
 const n0=S.ents.filter(e=>e.type==='wall').length;
 startCmd('wall');
 ray3=fakeRay([10000,20000,0]);gen3Click({});
 ray3=fakeRay([14000,20000,0]);gen3Move({});console.log('ghost',!!W3.gh,'marker',!!W3.mk&&W3.mk.visible,'cur',fmt(cur.r.p.x));
 gen3Click({});
 ray3=fakeRay([14000,23000,0]);gen3Click({});
 endCmd();
 const ws=S.ents.filter(e=>e.type==='wall');console.log('walls added',ws.length-n0,'last',JSON.stringify(ws.slice(-2).map(w=>[w.a,w.b].map(p=>[Math.round(p.x),Math.round(p.y)]))));
 // socket on wall face at z=1100
 const w=ws[ws.length-1];const o=new THREE.Object3D();o.userData.id=w.id;
 const d0=S.ents.filter(e=>e.type==='dev').length;
 const dn='socket';
 startCmd('socket');
 ray3=fakeRay([14000,21500,1103],o);gen3Click({});endCmd();
 const nd=S.ents.filter(e=>e.type==='dev');console.log('devices added',nd.length-d0,'z',nd.length?nd[nd.length-1].z:'-','z3 reset',mkDevice.z3);
 // workplane toggle
 W3.z=S.ceil;ray3=fakeRay([0,0,0]);startCmd('line');const r=gen3Pick({});console.log('plane z',r.z===S.ceil);endCmd();W3.z=0;
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
