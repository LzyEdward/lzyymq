// Extend the two original shorts hems into loose track pants. Existing hem
// vertices keep their skinning weights; each lower ring follows the knee/ankle.
export function extendTrackPants(T,g){
 const a=g.attributes,attrs=Object.fromEntries(Object.entries(a).map(([k,v])=>[k,Array.from(v.array)]));
 const indices=Array.from(g.index.array),edges=new Map(),original=new Map();
 function key(id){return [a.position.getX(id),a.position.getY(id),a.position.getZ(id)].map(v=>v.toFixed(5)).join(',');}
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
  const id=indices[i+j],next=indices[i+(j+1)%3],from=key(id),to=key(next);
  original.set(from,id);const k=[from,to].sort().join('/');
  if(edges.has(k))edges.delete(k);else edges.set(k,[from,to]);
 }
 for(const side of [-1,1]){
  const rim=new Set();
  for(const pair of edges.values())for(const k of pair){
   const id=original.get(k);
   if(a.position.getY(id)<.68&&Math.sign(a.position.getX(id))===side)rim.add(id);
  }
  const center=new T.Vector3(),v=new T.Vector3();
  for(const id of rim)center.add(v.fromBufferAttribute(a.position,id));
  center.divideScalar(rim.size);
  const angle=id=>Math.atan2(a.position.getX(id)-center.x,a.position.getZ(id)-center.z);
  const top=[...rim].sort((a,b)=>angle(a)-angle(b));
  const thigh=g.userData.joints['upperleg01.'+(side===1?'L':'R')],shin=g.userData.joints['lowerleg01.'+(side===1?'L':'R')];
  let last=top;
  for(const [y,cx,cz,rx,rz,weight] of [
   [.612,.134,.026,.081,.088,.03],[.586,.14,.026,.08,.086,.07],
   [.557,.147,.023,.08,.085,.17],[.533,.154,.021,.08,.084,.32],
   [.511,.159,.019,.081,.084,.50],[.489,.162,.017,.079,.082,.68],
   [.466,.164,.014,.076,.079,.84],[.445,.166,.012,.075,.078,.94],
   [.405,.17,.006,.075,.076,1],[.35,.175,.002,.072,.072,1],
   [.285,.182,.002,.065,.067,1],[.222,.188,.002,.061,.061,1],
   [.184,.19,.003,.058,.061,1],[.16,.193,.006,.061,.061,1],
   [.142,.195,.007,.057,.057,1],[.129,.196,.008,.058,.056,1],
   [.119,.197,.009,.055,.054,1],[.108,.198,.009,.053,.053,1]]){
   const ring=[];
   for(const id of top){
    const t=angle(id),crease=Math.exp(-(((y-.489)/.072)**2))+.65*Math.exp(-(((y-.16)/.038)**2));
    const wave=.0021*Math.cos(t*5+y*17)+.0016*Math.sin(t*3-y*30)+crease*.0034*Math.sin(y*149+side*t*2);
    ring.push(attrs.position.length/3);attrs.position.push(side*cx+(rx+wave)*Math.sin(t),y,cz+(rz+wave)*Math.cos(t));
    attrs.normal.push(Math.sin(t),0,Math.cos(t));attrs.uv.push(t/(Math.PI*2)+.5,y);attrs.color.push(1,1,1);
    attrs.skinIndex.push(thigh,shin,0,0);attrs.skinWeight.push(1-weight,weight,0,0);
   }
   for(let j=0;j<top.length;j++){
    const n=(j+1)%top.length;indices.push(last[j],ring[j],last[n],last[n],ring[j],ring[n]);
   }
   last=ring;
  }
 }
 for(const [name,old] of Object.entries(a))g.setAttribute(name,new T.BufferAttribute(new old.array.constructor(attrs[name]),old.itemSize));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
}

export function schoolPolo(T,texture,weave){
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 const m=new T.MeshPhysicalMaterial({color:'#244daf',roughness:.9,bumpMap:weave,bumpScale:.00024,sheen:.22});
 m.onBeforeCompile=shader=>{
  shader.uniforms.uPoloPhoto={value:texture};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float necklineDistance; varying float vNeck; varying vec3 vPolo;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvPolo=position;vNeck=necklineDistance;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uPoloPhoto; varying vec3 vPolo; varying float vNeck;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 whiteTrim=vec3(.90,.945,.998);
    float ax=abs(vPolo.x),y=vPolo.y,z=vPolo.z;
    float sideX=ax+.047*(1.2-y)+.025*sin((y-1.)*7.);
    float side=smoothstep(.141,.146,sideX)*(1.-smoothstep(.081,.087,abs(z)))*(1.-smoothstep(1.28,1.34,y));
    float collar=1.-smoothstep(.015,.018,vNeck);
    float sleeve=smoothstep(.202,.245,ax);
    float cuffDist=(ax-.311)*.657-(y-1.3)*.754;
    float cuff=sleeve*smoothstep(-.023,-.021,cuffDist);
    float inset=1.-smoothstep(.001,.002,abs(cuffDist+.015));
    float placket=(1.-smoothstep(.014,.0155,ax))*smoothstep(1.343,1.345,y)*smoothstep(.05,.074,z);
    float stitch=1.-smoothstep(.0006,.0014,abs(ax-.011));
    diffuseColor.rgb=mix(diffuseColor.rgb,whiteTrim,max(max(side,collar),max(cuff*(1.-.87*inset),placket*(1.-.14*stitch))));
    float front=smoothstep(.07,.10,z);
    float topBand=front*(1.-smoothstep(.071,.084,ax))*smoothstep(1.478,1.487,y);
    diffuseColor.rgb=mix(diffuseColor.rgb,whiteTrim,topBand);
    diffuseColor.rgb*=1.-.12*collar*(1.-smoothstep(.001,.003,abs(vNeck-.012)));
    vec2 uv=vec2(.5+(vPolo.x+.003)/.28,(vPolo.y-1.308)/.202);
    if(front>.65&&uv.x>.80&&uv.x<1.&&uv.y>0.&&uv.y<1.){
     vec4 detail=texture2D(uPoloPhoto,uv);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.98,.91),detail.a);
    }
    float seam=1.-smoothstep(.001,.0026,abs(y-1.476+.21*ax));
    diffuseColor.rgb*=1.-.18*seam*smoothstep(.085,.136,ax)-.13*(1.-smoothstep(.001,.0025,abs(y-.962)));
    float thread=(1.-smoothstep(.0005,.0015,abs(ax-.154)))*smoothstep(.92,.96,y)*(1.-smoothstep(1.28,1.32,y))*(1.-smoothstep(.07,.1,abs(z)));
    float stitchDash=smoothstep(.25,.4,sin(y*1600.));
    diffuseColor.rgb=mix(diffuseColor.rgb,whiteTrim,thread*.14*stitchDash);
    float underarm=smoothstep(.13,.21,ax)*(1.-smoothstep(.23,.29,ax))*(1.-smoothstep(.02,.065,abs(y-1.275)));
    diffuseColor.rgb*=1.-.065*underarm;
    float ripples=sin(y*89.+vPolo.x*36.+sin(y*21.))*sin(y*35.+z*18.);
    diffuseColor.rgb*=1.+.052*ripples*(1.-smoothstep(1.12,1.39,y));
   `);
 };m.customProgramCacheKey=()=> 'shenzhen-tailored-3';return m;
}

export function schoolTrousers(T,weave){
 const m=new T.MeshPhysicalMaterial({color:'#202d49',roughness:.92,bumpMap:weave,bumpScale:.00025,sheen:.28});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPants;').replace('#include <begin_vertex>','#include <begin_vertex>\nvPants=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vPants;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    float y=vPants.y,center=.209-.101*y;
    float outer=smoothstep(.008,.034,abs(vPants.x)-center);
    float z=vPants.z-mix(.007,.026,smoothstep(.35,.75,y));
    float stripe=1.-smoothstep(.016,.0175,abs(z));
    float piping=1.-smoothstep(.002,.003,abs(z+.024));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.93,.98),outer*max(stripe,piping*.84));
    diffuseColor.rgb*=1.-.13*(1.-smoothstep(.001,.003,abs(y-.119)));
    float knee=exp(-pow((y-.49)/.075,2.));
    float ankle=exp(-pow((y-.16)/.036,2.));
    float fold=sin(y*165.+vPants.x*42.)*(.032*knee+.024*ankle);
    float pocket=(1.-smoothstep(.001,.003,abs(z-(.045-(y-.76)*.32))))*smoothstep(.75,.78,y)*(1.-smoothstep(.87,.90,y))*outer;
    diffuseColor.rgb*=1.+fold-.11*pocket;
   `);
 };m.customProgramCacheKey=()=> 'shenzhen-track-piping-3';return m;
}

// Folded, double-sided polo collar. Sample the finished shirt to follow its
// contour and interpolate the same skin weights as the cloth underneath it.
export function tailoredCollar(T,torso){
 const rest=new T.Mesh(torso.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster(),A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),bary=new T.Vector3();
 const pos=[],skinIndex=[],skinWeight=[],colors=[],indices=[];
 const {position,skinIndex:joints,skinWeight:weights}=torso.geometry.attributes;
 function vertex(x,y,lift,color){
  ray.set(new T.Vector3(x,y,.35),new T.Vector3(0,0,-1));
  const hit=ray.intersectObject(rest,false)[0],blend=new Map();
  if(hit){
   const {a,b,c}=hit.face;
   T.Triangle.getBarycoord(hit.point,A.fromBufferAttribute(position,a),B.fromBufferAttribute(position,b),C.fromBufferAttribute(position,c),bary);
   for(const [id,f] of [[a,bary.x],[b,bary.y],[c,bary.z]])for(let k=0;k<4;k++){
    const j=joints.getComponent(id,k);
    blend.set(j,(blend.get(j)||0)+Math.max(0,f)*weights.getComponent(id,k));
   }
  }else blend.set(3,1);
  const bones=[...blend].sort((a,b)=>b[1]-a[1]).slice(0,4),total=bones.reduce((s,p)=>s+p[1],0);
  for(let k=0;k<4;k++){skinIndex.push(bones[k]?.[0]||0);skinWeight.push((bones[k]?.[1]||0)/total);}
  pos.push(x,y,(hit?.point.z??.083)+lift);colors.push(...new T.Color(color).toArray());
 }
 for(const s of [-1,1]){
  const base=pos.length/3;
  for(let i=0;i<=20;i++)for(let j=0;j<=12;j++){
   const u=i/20,v=j/12;
   const x=T.MathUtils.lerp(.003+.076*u,.041+.059*u,v);
   const y=T.MathUtils.lerp(1.485+.006*u,1.439+.037*u,v)+.004*Math.sin(Math.PI*u);
   vertex(s*x,y,.006+.008*(1-v)+.005*Math.sin(v*Math.PI),j===11?'#dae3ed':j===0?'#becde4':'#fcfbf4');
   if(i<20&&j<12){const n=base+i*13+j;indices.push(n,n+13,n+1,n+1,n+13,n+14);}
  }
 }
 for(const y of [1.462,1.372]){
  const start=pos.length/3;
  vertex(0,y,.004,'#dadad6');
  for(let j=0;j<=16;j++){
   const a=j*Math.PI/8;vertex(.006*Math.sin(a),y+.006*Math.cos(a),.002,'#fffdf5');
   if(j)indices.push(start,start+j,start+j+1);
  }
 }
 rest.material.dispose();
 const g=new T.BufferGeometry();
 for(const [name,a,n] of [['position',pos,3],['color',colors,3],['skinWeight',skinWeight,4]])g.setAttribute(name,new T.Float32BufferAttribute(a,n));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndex,4));g.setIndex(indices);g.computeVertexNormals();
 const m=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86}));
 m.name='深圳校服 · 立体翻领和纽扣';m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
 return m;
}
