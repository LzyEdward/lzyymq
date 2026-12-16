// Cross sections of the head, top to chin, in the athlete's metre-scale bind pose.
// The vertical coordinate also locates the corresponding row in the photo atlas.
const rings = [
  [0, .002, .003, .040], [.012,.029,.040,.040], [.035, .048, .062, .040], [.065,.06,.077,.041], [.09, .067, .085, .043],
  [.18, .082, .099, .045], [.30, .088, .103, .046], [.42, .088, .101, .046],
  [.52, .085, .098, .046], [.64, .083, .094, .048], [.74, .080, .090, .050],
  [.83, .074, .084, .053], [.91, .063, .073, .057], [.965, .046, .055, .068], [.985,.035,.046,.076], [.997,.023,.030,.083],
  [1, .012, .016, .085]
];

export function createPortraitHead(THREE, texture, headOrigin, {headphones=true, name='林楠 · 照片头模'}={}) {
  const group = new THREE.Group();
  group.name = name;
  group.position.copy(headOrigin).multiplyScalar(-1);
  const positions = [], uv = [], indices = [];
  const columns = 80, rows = 56;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const end = rings.findIndex((ring, i) => i > 0 && ring[0] >= t);
    const a = rings[end - 1], b = rings[end];
    const mix = (t - a[0]) / (b[0] - a[0]);
    const interpolate = i => a[i] + (b[i] - a[i]) * mix;
    for (let col = 0; col <= columns; col++) {
      const u = col / columns, angle = (u - .5) * Math.PI * 2;
      const x = Math.sin(angle) * interpolate(1), forward = Math.cos(angle);
      const jaw = THREE.MathUtils.smoothstep(t,.74,.99);
      const y = 1.82 - t * .257 + jaw*(1-forward)*.014;
      let z = interpolate(3) + forward * interpolate(2);
      if (forward > 0) {
        const bump = (cx, cy, width, height) => Math.exp(-(((x-cx)/width)**2 + ((t-cy)/height)**2));
        const nose = .013*bump(0,.59,.011,.105) + .023*bump(0,.674,.014,.038);
        const eyes = -.008*bump(Math.sign(x)*.037,.51,.018,.041);
        const cheeks = .005*bump(Math.sign(x)*.046,.65,.025,.09);
        z += forward * (nose + eyes + cheeks + .007*bump(0,.83,.03,.044));
      }
      positions.push(x,y,z);
      uv.push(u,1-t);
      if (row < rows && col < columns) {
        const i = row*(columns+1)+col, below = i+columns+1;
        indices.push(i,below,i+1,i+1,below,below+1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({map:texture,roughness:.91,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:.28});
  function attach(geometry, material) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  const faceMesh=attach(geometry,face);
  faceMesh.name='Portrait surface';
  // One skull, two calibrated profiles. Leave the seam at the neck fixed.
  const second=geometry.clone(),vertex2=second.attributes.position;
  for(let i=0;i<vertex2.count;i++){
    const x=vertex2.getX(i),y=vertex2.getY(i),z=vertex2.getZ(i);
    const v=(1.82-y)/.257;
    const cheeks=Math.exp(-(((v-.63)/.22)**2));
    vertex2.setXYZ(i,x*(.987+.048*cheeks),y+.003*Math.sin(v*Math.PI),z+.0026*cheeks*(x/.086)**2);
  }
  second.computeVertexNormals();
  const blink={value:0};
  face.onBeforeCompile=shader=>{
    shader.uniforms.uBlink=blink;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uBlink;')
    .replace('#include <map_fragment>',`
      vec2 faceUV=vMapUv;
      vec2 eyes=vec2(abs(faceUV.x-.5)-.073,faceUV.y-.487);
      float lid=(1.-smoothstep(.018,.035,abs(eyes.x)))*(1.-smoothstep(.006,.045,abs(eyes.y)));
      faceUV.y+=lid*uBlink*mix(-.040,.044,smoothstep(-.002,.003,eyes.y));
      diffuseColor*=texture2D(map,faceUV);`)
    .replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=texture2D(emissiveMap,faceUV).rgb;');
  };
  face.customProgramCacheKey=()=> 'portrait-blink-1';
  group.userData.blink=blink;
  group.userData.selectFace=(map,alternate)=>{
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    face.map=face.emissiveMap=map;
    faceMesh.geometry=alternate?second:geometry;
    group.userData.alternate=alternate;
  };
  if(!headphones)return group;
  const cushion = new THREE.MeshStandardMaterial({color:0x242221,roughness:.83});
  const housing = new THREE.MeshStandardMaterial({color:0x302e2d,metalness:.28,roughness:.45});
  const metal = new THREE.MeshStandardMaterial({color:0xb69e68,metalness:.55,roughness:.35});
  const wire = new THREE.MeshStandardMaterial({color:0x373438,metalness:.35,roughness:.46});
  const vec = (x,y,z) => new THREE.Vector3(x,y,z);
  function pad(material,x,y,z,rx,ry,rz) {
    const mesh = attach(new THREE.SphereGeometry(1,28,20),material);
    mesh.position.set(x,y,z);
    mesh.scale.set(rx,ry,rz);
    return mesh;
  }
  function arc(material,points,radius) {
    return attach(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),32,radius,8,false),material);
  }
  for (const side of [-1,1]) {
    pad(cushion,side*.085,1.682,.043,.018,.048,.038);
    pad(housing,side*.097,1.683,.043,.013,.045,.035);
    pad(metal,side*.105,1.686,.041,.006,.038,.029);
    pad(housing,side*.108,1.686,.041,.005,.034,.025);
    arc(metal,[vec(side*.101,1.69,.070),vec(side*.103,1.727,.060),vec(side*.096,1.755,.044)],.0028);
    arc(wire,[vec(side*.078,1.694,.090),vec(side*.084,1.694,.079),vec(side*.088,1.688,.050)],.0015);
  }
  const band = [];
  for (let i=0;i<=20;i++) {
    const angle = (i/20)*Math.PI;
    band.push(vec(.101*Math.cos(angle),1.70+.122*Math.sin(angle),.042));
  }
  const bridge = arc(housing,band,.006);
  // Flatten the padded headband vertically and give it depth from front to back.
  const vertex = bridge.geometry.attributes.position;
  for (let i=0;i<vertex.count;i++) vertex.setZ(i,.042+(vertex.getZ(i)-.042)*2.3);
  bridge.geometry.computeVertexNormals();
  const headset=group.children.slice(1);
  const ear=new THREE.MeshStandardMaterial({color:'#ba8270',roughness:.8});
  const shell=new THREE.MeshStandardMaterial({color:'#93594d',roughness:.75});
  for(const s of [-1,1]){
    pad(ear,s*.084,1.677,.04,.014,.031,.019);
    pad(shell,s*.093,1.678,.048,.006,.02,.010);
    arc(ear,[[.09,1.665,.058],[.096,1.685,.058],[.093,1.702,.044],[.09,1.685,.027]].map(([x,y,z])=>vec(x*s,y,z)),.004);
  }
  // A lifted fringe and short crown taper into the photographed hairline.
  const tuft=[],shades=[],tri=[];
  let seed=83198;
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  for(let n=0;n<1280;n++){
   const id=(1+Math.floor(rand()*(7+rand()*4)))*(columns+1)+Math.floor(rand()*columns);
   const start=new THREE.Vector3().fromBufferAttribute(second.attributes.position,id);
   const normal=new THREE.Vector3().fromBufferAttribute(second.attributes.normal,id);
   const side=new THREE.Vector3(normal.z,0,-normal.x).normalize();
   const flow=new THREE.Vector3(.33+.79*(rand()-.5),.56,-.22+rand()*.29).addScaledVector(normal,.24).normalize();
   const end=start.clone().addScaledVector(flow,.0035+rand()*.008);
   const base=tuft.length/3,width=.0006+.0013*rand();
   const tone=new THREE.Color().setHSL(.055,.092,.045+.048*rand());
   for(const [f,w] of [[0,1],[0,-1],[.53,.79],[.53,-.79],[1,0]]){
    const p=start.clone().lerp(end,f).addScaledVector(side,w*width+.003*f*f).addScaledVector(normal,.002*Math.sin(f*Math.PI)-.0022);
    tuft.push(...p.toArray());shades.push(...tone.toArray());
   }
   tri.push(base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4);
  }
  const cut=new THREE.BufferGeometry();
  cut.setAttribute('position',new THREE.Float32BufferAttribute(tuft,3));
  cut.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));cut.setIndex(tri);cut.computeVertexNormals();
  const fringe=attach(cut,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.94}));
  fringe.visible=false;
  group.userData.headset=visible=>{
   for(const p of headset)p.visible=visible;
   fringe.visible=!!group.userData.alternate;
  };
  return group;
}

// Sew the lower edge to the shirt vertices using their original bone weights.
// The upper edge sits inside the jaw and follows the head as the player looks up.
export function createPortraitNeck(THREE,torso,neckBone,headBone){
  const {position,skinIndex,skinWeight,necklineDistance}=torso.geometry.attributes;
  const rim=new Map();
  for(const id of torso.geometry.index.array){
    if(necklineDistance.getX(id)>1e-6)continue;
    const x=position.getX(id), y=position.getY(id), z=position.getZ(id);
    rim.set([x,y,z].join(','),{id,x,y,z,angle:Math.atan2(x,z-.011)});
  }
  const edge=[...rim.values()].sort((a,b)=>a.angle-b.angle);
  const pos=[],normals=[],bones=[],weights=[],indices=[];
  const sections=[[1.543,.062,.059,.018],[1.577,.055,.055,.024],[1.61,.055,.057,.035],[1.651,.057,.057,.039]];
  for(let layer=0;layer<=sections.length;layer++)for(let i=0;i<edge.length;i++){
    const {id,x,y,z,angle}=edge[i];
    // Unevenly spaced seam vertices must still light as a smooth neck.
    const normal=new THREE.Vector3(Math.sin(angle),[.52,.30,.03,-.06,-.05][layer],Math.cos(angle)*1.08).normalize();
    normals.push(normal.x,normal.y,normal.z);
    if(layer===0){
      pos.push(x,y,z);
      for(let j=0;j<4;j++){bones.push(skinIndex.getComponent(id,j));weights.push(skinWeight.getComponent(id,j));}
    }else{
      const [height,rx,rz,center]=sections[layer-1];
      pos.push(rx*Math.sin(angle),height,center+rz*Math.cos(angle));
      const headWeight=(layer-1)/(sections.length-1);
      bones.push(neckBone,headBone,0,0);weights.push(1-headWeight,headWeight,0,0);
    }
    if(layer<sections.length){
      const a=layer*edge.length+i,b=layer*edge.length+(i+1)%edge.length;
      indices.push(a,b,a+edge.length,b,b+edge.length,a+edge.length);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(bones,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  g.setIndex(indices);
  return new THREE.SkinnedMesh(g,new THREE.MeshStandardMaterial({color:0xb88a73,roughness:.9}));
}
