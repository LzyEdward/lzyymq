// Bake small rigid parts once. Colours are linear vertex attributes, so even
// a multi-colour mascot or a camera cart needs only one draw per moving part.
export function sculpt(T, parent, name, position=[0,0,0], material) {
 const xyz=[], normal=[], rgb=[], indices=[];
 const color=new T.Color(), v=new T.Vector3(), transform=new T.Object3D(), normals=new T.Matrix3();
 function part(geo,paint,p,size=[1,1,1],rotation=[0,0,0]){
  transform.position.fromArray(p);transform.scale.fromArray(size);
  if(rotation.isQuaternion)transform.quaternion.copy(rotation);
  else transform.rotation.set(...rotation);
  transform.updateMatrix();normals.getNormalMatrix(transform.matrix);color.set(paint);
  const base=xyz.length/3,attr=geo.attributes;
  for(let i=0;i<attr.position.count;i++){
   v.fromBufferAttribute(attr.position,i).applyMatrix4(transform.matrix);xyz.push(v.x,v.y,v.z);
   v.fromBufferAttribute(attr.normal,i).applyNormalMatrix(normals);normal.push(v.x,v.y,v.z);
   rgb.push(color.r,color.g,color.b);
  }
  if(geo.index)for(const n of geo.index.array)indices.push(n+base);
  else for(let i=0;i<attr.position.count;i++)indices.push(base+i);
  geo.dispose();
 }
 const ball=(c,p,size,r,n=16)=>part(new T.SphereGeometry(1,n,Math.max(5,Math.floor(n*.65))),c,p,size,r);
 const box=(c,p,size,r)=>part(new T.BoxGeometry(),c,p,size,r);
 const cone=(c,p,rt,rb,h,r,n=16)=>part(new T.CylinderGeometry(rt,rb,h,n),c,p,undefined,r);
 const ring=(c,p,radius,width,r=[Math.PI/2,0,0])=>part(new T.TorusGeometry(radius,width,7,32),c,p,undefined,r);
 function rod(c,a,b,r1,r2=r1,n=9){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),axis=end.clone().sub(start);
  cone(c,start.lerp(end,.5).toArray(),r2,r1,axis.length(),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()),n);
 }
 function curve(c,points,r,n=16){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  part(new T.TubeGeometry(path,n,r,7,false),c,[0,0,0]);
 }
 function finish(){
  if(!indices.length){const empty=new T.Group();empty.name=name;empty.position.fromArray(position);parent.add(empty);return empty;}
  const g=new T.BufferGeometry();
  for(const [key,values] of [['position',xyz],['normal',normal],['color',rgb]])g.setAttribute(key,new T.Float32BufferAttribute(values,3));
  g.setIndex(indices);g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material||new T.MeshStandardMaterial({vertexColors:true,roughness:.68}));
  mesh.name=name;mesh.position.fromArray(position);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 return {part,ball,box,cone,ring,rod,curve,finish};
}
