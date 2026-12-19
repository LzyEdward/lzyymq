// The baseline and tramlines are fixed references. Only tilt/zoom for a high
// clear, keeping both baselines in view, even on the way down.
const rad = Math.PI / 180;
export function courtCamera(aspect, lift = 0, framing='standard') {
  const [y,z,angle]=framing==='high'?[8.3,13.8,33.6]:framing==='close'?[6.2,12.3,30]:[6.85,12.95,30.2];
  const pitch = angle * rad - lift / 2;
  const nearDepth = (z - 7.35) * Math.cos(pitch) + y * Math.sin(pitch);
  const horizontalFit = 2 * Math.atan(3.9 / (nearDepth * Math.max(.3, aspect)));
  return { y, z, pitch, fov: Math.max(46 + lift / rad, horizontalFit / rad) };
}

export function courtLift(ball, velocity,framing='standard') {
  if (!ball || ball.y < 2.7) return 0;
  const ahead = .15;
  const view=courtCamera(16/9,0,framing);
  const elevation = Math.atan2(ball.y + Math.max(0, velocity.y) * ahead - view.y,
    Math.max(4.9, view.z - ball.z - velocity.z * ahead));
  return Math.min(.68, Math.max(0, elevation + 11 * rad));
}

// Intersect the viewing ray with the actual mat. Outside the opponent's
// rectangle a mouse click retains the usual automatic shot selection.
export function courtCursor(eye, ray) {
  if (ray.y >= 0) return null;
  const distance = -eye.y / ray.y;
  const x = eye.x + ray.x * distance, z = eye.z + ray.z * distance;
  if (Math.abs(x) > 2.59 || z > 0 || z < -6.7) return null;
  return {x: Math.max(-2.46, Math.min(2.46, x)), z: Math.max(-6.45, Math.min(-.72, z))};
}

// Project the animated joints onto the mat under two banks of overhead
// lights. All blurred segments share a single draw in the balanced renderer.
export function floorShadows(T, scene) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),soft=ctx.createRadialGradient(32,32,3,32,32,32);
  soft.addColorStop(0,'#041222');soft.addColorStop(.52,'#041222ad');soft.addColorStop(1,'#04122200');
  ctx.fillStyle=soft;ctx.fillRect(0,0,64,64);
  const layer=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,opacity:.14,depthWrite:false,toneMapped:false}),56);
  layer.frustumCulled=false;layer.visible=false;scene.add(layer);
  const temp=new T.Object3D(),a=new T.Vector3(),b=new T.Vector3();
  const segments=[
    ['head','head',.33],['spine01','spine05',.54],
    ...['L','R'].flatMap(s=>[
      ['upperarm01.'+s,'lowerarm01.'+s,.19],['lowerarm01.'+s,'wrist.'+s,.16],
      ['upperleg01.'+s,'lowerleg01.'+s,.29],['lowerleg01.'+s,'foot.'+s,.21],
      ['foot.'+s,'foot.'+s,.24]
    ])
  ];
  return (active,players)=>{
    layer.visible=active;
    if(!active)return;
    let i=0;
    for(const actor of players) {
      if(!actor?.root.visible)continue;
      actor.root.updateMatrixWorld(true);
      for(const [from,to,width] of segments){
        a.setFromMatrixPosition(actor.bones[from].matrixWorld);
        b.setFromMatrixPosition(actor.bones[to].matrixWorld);
        for(const side of [-1,1]){
          const ax=a.x+side*a.y*.52,bx=b.x+side*b.y*.52;
          const az=a.z+a.y*.29,bz=b.z+b.y*.29,spread=width+.14*(a.y+b.y);
          temp.position.set((ax+bx)/2,.006,(az+bz)/2);
          temp.rotation.set(-Math.PI/2,0,-Math.atan2(bz-az,bx-ax),'YXZ');
          temp.scale.set(Math.hypot(ax-bx,az-bz)*1.4+spread,spread,1);
          temp.updateMatrix();layer.setMatrixAt(i++,temp.matrix);
        }
      }
    }
    layer.count=i;layer.instanceMatrix.needsUpdate=true;
  };
}

// Printed courtside hoardings and mat stencils use one atlas. The upper
// third of the stands stays out of the main pools of competition lighting.
export function dressCentreCourt(T, scene, merge) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 1024;
  const c = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const rows = 4, h = canvas.height / rows;
  const surfaces = [];
  function panel(row, width, height, x, y, z, yaw = 0, tilt = -.13) {
    const g = new T.PlaneGeometry(width, height);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + .01 + (1 - uv.getY(i)) * .98) / rows);
    g.rotateX(tilt); g.rotateY(yaw); g.translate(x, y, z);
    surfaces.push(g);
  }
  const backs = [];
  function board(row,x,z,yaw) {
    panel(row, 3.54,.72,x,.37,z,yaw);
    const wedge = new T.BoxGeometry(3.57,.74,.19);
    wedge.rotateX(-.13); wedge.translate(0,0,-.1);
    wedge.rotateY(yaw); wedge.translate(x,.37,z); backs.push(wedge);
  }
  for (const side of [-1,1]) {
    for (let i=-1;i<=1;i++) board(i===0?0:i<0?1:2,i*3.61,side*9.68,side<0?0:Math.PI);
    for (let i=-2;i<=2;i++) board([1,2,0,1,2][i+2],side*6.85,i*3.62,-side*Math.PI/2);
    panel(3,3.6,.53,0,.003,side*7.38,0,-Math.PI/2);
    panel(3,3.1,.49,side*4.65,.003,-3.75,side*Math.PI/2,-Math.PI/2);
  }
  const ink = new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  scene.add(new T.Mesh(merge(surfaces,false),ink));
  scene.add(new T.Mesh(merge(backs,false),new T.MeshStandardMaterial({color:'#101d31',roughness:.94})));
  [...surfaces,...backs].forEach(g=>g.dispose());
  function print(spec = {}) {
    const accent = spec.accent || '#7ae1db';
    const city = (spec.city || '巴黎').toUpperCase();
    c.clearRect(0,0,2048,1024);
    function strip(i,ink,base) {
      c.save(); c.translate(0,i*h);
      if(base) {
        const gradient = c.createLinearGradient(0,0,2048,100);
        gradient.addColorStop(0,base); gradient.addColorStop(1,'#101e39');
        c.fillStyle=gradient; c.fillRect(0,0,2048,h);
        c.fillStyle=accent;
        for(let j=0;j<3;j++){
          c.save(); c.translate(1880+j*74,0); c.transform(1,0,-.52,1,0,0);
          c.globalAlpha=.24+j*.22; c.fillRect(0,0,42,h); c.restore();
        }
      }
      c.fillStyle=ink; c.textAlign='center'; c.textBaseline='middle';
    }
    strip(0,'#f1f6ff','#2d3175');
    c.font='bold 126px "Microsoft YaHei",sans-serif';c.fillText(spec.name||'羽毛球单打',980,130,1570);c.restore();
    strip(1,'#f3fbff','#004d55');
    c.save();c.translate(415,53);c.transform(1,0,-.6,1,0,0);
    for(let j=0;j<3;j++){c.fillStyle=['#f5ce64','#78efce','#f3fbff'][j];c.fillRect(j*91,0,65,150);}
    c.restore();c.font='italic 900 185px Arial';c.fillText('LZYYMQ',1165,140);c.restore();
    strip(2,accent,'#1f2d53');c.font='bold 156px "Microsoft YaHei",sans-serif';c.fillText(city,485,128,680);
    c.fillStyle='#f0f6fa';c.font='bold 113px Arial';c.fillText('COURT  01',1300,135);c.restore();
    strip(3,'#f6ffffd9');c.font='bold 159px Arial';c.fillText('F E A T H E R    C O U R T',1024,143,1960);c.restore();
    map.needsUpdate=true;
  }
  return print;
}
