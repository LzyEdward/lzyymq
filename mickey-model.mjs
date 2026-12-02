// Build a complete 3D mouse character on the opponent's existing animated rig.
// The existing athlete meshes are hidden, while these parts follow its bones.
export function createMickeyModel(THREE, athlete) {
  const {body, bones, bind} = athlete;
  for(const mesh of athlete.meshes)mesh.visible=false;
  for(const shoe of athlete.shoes)shoe.visible=false;
  bones.head.traverse(part=>{if(part.isMesh)part.visible=false;});

  const black=new THREE.MeshStandardMaterial({color:'#111116',roughness:.82});
  const skin=new THREE.MeshStandardMaterial({color:'#f3c5a3',roughness:.86});
  const white=new THREE.MeshStandardMaterial({color:'#fffaf0',roughness:.72});
  const red=new THREE.MeshStandardMaterial({color:'#ed1526',roughness:.78});
  const yellow=new THREE.MeshStandardMaterial({color:'#ffd22d',roughness:.72});
  const dark=new THREE.MeshStandardMaterial({color:'#24212a',roughness:.86});

  const mascot=new THREE.Group();
  mascot.name='神秘米老鼠 · 全身3D骨骼模型';
  body.add(mascot);

  function sphere(parent,name,material,position,scale){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),material);
    mesh.name=name;
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }

  function boneSegment(startName,endName,radius,material){
    const start=new THREE.Vector3(...bind[startName]);
    const delta=new THREE.Vector3(...bind[endName]).sub(start);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius*.72,radius,delta.length(),16),material);
    mesh.name=`Mickey ${startName} 3D segment`;
    mesh.position.copy(delta).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    bones[startName].add(mesh);
    sphere(bones[startName],`Mickey ${startName} joint`,material,[0,0,0],[radius,radius,radius]);
  }

  sphere(mascot,'Mickey black torso',black,[0,1.24,.015],[.205,.285,.135]);
  sphere(mascot,'Mickey red shorts',red,[0,.965,.028],[.225,.145,.145]);
  sphere(mascot,'Mickey gold shorts button L',yellow,[-.078,1.02,.151],[.022,.022,.012]);
  sphere(mascot,'Mickey gold shorts button R',yellow,[.078,1.02,.151],[.022,.022,.012]);

  const head=new THREE.Group();
  head.name='Mickey 3D head and face';
  bones.head.add(head);
  sphere(head,'Mickey round black head',black,[0,.055,.025],[.165,.16,.13]);
  for(const side of [-1,1])sphere(head,'Mickey round ear',black,[side*.145,.174,.008],[.091,.099,.062]);
  sphere(head,'Mickey peach face',skin,[0,.035,.145],[.119,.106,.042]);
  sphere(head,'Mickey muzzle left',skin,[-.045,-.027,.166],[.066,.046,.037]);
  sphere(head,'Mickey muzzle right',skin,[.045,-.027,.166],[.066,.046,.037]);
  for(const side of [-1,1]){
    sphere(head,'Mickey eye white',white,[side*.043,.067,.182],[.023,.036,.014]);
    sphere(head,'Mickey eye pupil',dark,[side*.043,.059,.194],[.009,.019,.008]);
  }
  sphere(head,'Mickey black nose',dark,[0,-.005,.205],[.029,.019,.014]);
  const smileCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.045,-.062,.178),
    new THREE.Vector3(0,-.077,.187),
    new THREE.Vector3(.045,-.062,.178),
  ]);
  const smile=new THREE.Mesh(new THREE.TubeGeometry(smileCurve,16,.004,6,false),dark);
  smile.name='Mickey smile';
  head.add(smile);

  for(const side of ['L','R']){
    boneSegment(`upperarm01.${side}`,`lowerarm01.${side}`,.047,black);
    boneSegment(`lowerarm01.${side}`,`wrist.${side}`,.035,black);
    sphere(bones[`wrist.${side}`],`Mickey white glove ${side}`,white,[0,0,.018],[.066,.061,.066]);
    boneSegment(`upperleg01.${side}`,`lowerleg01.${side}`,.075,black);
    boneSegment(`lowerleg01.${side}`,`foot.${side}`,.055,black);
    sphere(bones[`foot.${side}`],`Mickey yellow shoe ${side}`,yellow,[0,-.018,.052],[.095,.052,.145]);
    sphere(bones[`foot.${side}`],`Mickey shoe sole ${side}`,dark,[0,-.052,.052],[.091,.015,.14]);
  }

  const floorShadow=new THREE.Mesh(new THREE.CircleGeometry(.32,32),new THREE.MeshBasicMaterial({color:'#08201b',transparent:true,opacity:.24,depthWrite:false}));
  floorShadow.name='Mickey ground shadow';
  floorShadow.rotation.x=-Math.PI/2;
  floorShadow.position.set(0,.012,.02);
  mascot.add(floorShadow);
  return mascot;
}
