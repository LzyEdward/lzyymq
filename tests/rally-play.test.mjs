import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {courtCamera,courtLift,courtCursor} from '../centre-court.mjs';
import {netHeightAt,netCollision,advance,solveShot} from '../physics.mjs';
import {COURT_JUMP,JumpMotion,keyCommand} from '../interaction.mjs';
import {takeoffVelocity} from '../rally-play.mjs';
import {reachableContact,swingWindow} from '../controls.mjs';
import {footSpeed,recoveryTarget,chooseReturn,meetsRacket,playReturn,approachVelocity} from '../rally-play.mjs';
import {OnlineMatch,readMovement,readStroke,courtView} from '../online-match.mjs';
import {planOpponentStroke,opponentFootwork} from '../opponent-ai.mjs';
import {opponentLevel} from '../competition.mjs';

test('match jumps use gravity and preserve bounded horizontal takeoff momentum',()=>{
  const jump=new JumpMotion(COURT_JUMP),velocity={x:-6,z:8};
  takeoffVelocity(velocity);
  assert.ok(Math.abs(Math.hypot(velocity.x,velocity.z)-2.2)<.001);
  jump.request();let top=0;
  for(let i=0;i<84;i++)top=Math.max(top,jump.step(1/120).height);
  assert.ok(top>.54&&top<.56);assert.equal(jump.height,0);
  assert.deepEqual(keyCommand('KeyI'),{action:'hit',kind:'drive'});
});

function camera(aspect,lift){
  const view=courtCamera(aspect,lift);
  const lens=new T.PerspectiveCamera(view.fov,aspect,.045,100);
  lens.position.set(0,view.y,view.z);
  lens.rotation.x=-view.pitch;lens.updateMatrixWorld(true);
  return lens;
}
test('baseline view keeps tramlines, player and overhead flight visible and raycasts the real mat',()=>{
  for(const aspect of [16/9,4/3,1,.46]){
    for(const height of [1.2,4,6,8,9]){
      const shuttle=new T.Vector3(2,height,5);
      const lens=camera(aspect,courtLift(shuttle,{x:0,y:0,z:0}));
      for(const x of [-3.05,3.05])for(const z of [-6.7,6.7,7.35]){
        const screen=new T.Vector3(x,0,z).project(lens);
        assert.ok(Math.abs(screen.x)<1&&Math.abs(screen.y)<1);
      }
      assert.ok(Math.abs(shuttle.clone().project(lens).y)<1);
      const ray=new T.Raycaster();
      for(const x of [-2,0,2])for(const z of [-6,-1,3]){
        ray.setFromCamera(new T.Vector3(x,0,z).project(lens),lens);
        const click=courtCursor(ray.ray.origin,ray.ray.direction);
        if(z>0)assert.equal(click,null);
        else assert.ok(Math.hypot(x-click.x,z-click.z)<1e-5);
      }
    }
  }
});

test('the exact tape height is used at the crossing from either end, including a zero-z tick',()=>{
  for(const s of [-1,1]){
    const testBall=x=>netCollision({x,y:1.57,z:s*.12},{x,y:1.57,z:0});
    assert.equal(testBall(0),null);assert.equal(testBall(2.52).x,2.52);
    const p={x:2.39,y:2.78,z:s*5},v=solveShot(p,{x:2.45,z:-s*1.65},'drop',{touch:1.55});
    let crossing;
    for(let i=0;i<200&&p.y>0;i++){
      const prev={...p};advance(p,v,1/120);
      assert.equal(netCollision(prev,p),null);
      if(prev.z*p.z<=0)crossing=prev.y+(p.y-prev.y)*prev.z/(prev.z-p.z);
    }
    assert.ok(crossing>netHeightAt(2.4)+.035&&crossing<netHeightAt(2.4)+.095);
  }
});

test('placement selects short touch or a deep return and a well timed full swing adds speed',()=>{
  const position={x:.2,y:2.96,z:3.2},player={x:0,z:3.8};
  const setup={position,player,jump:0,velocity:{x:0,y:-1,z:0},stamina:100,rally:4,kind:'auto'};
  assert.equal(chooseReturn({...setup,aim:{x:1,z:-1.4}}),'drop');
  assert.equal(chooseReturn({...setup,aim:{x:1,z:-6}}),'clear');
  assert.equal(chooseReturn({...setup,aim:{x:1,z:-4.7}}),'smash');
  const swing=lead=>playReturn({...setup,speed:0,lead,kind:'smash',target:{x:1.8,z:-5},
    stats:readMovement({}).stats,racketStyle:'control'});
  const early=swing(.9),timed=swing(.16);
  assert.ok(timed.shot.timed&&!early.shot.timed);
  assert.ok(Math.abs(timed.velocity.z)>Math.abs(early.velocity.z)*1.04);
  assert.ok(meetsRacket(position,setup.velocity,position,player,0));
  assert.equal(meetsRacket(position,setup.velocity,{...position,x:.55},player,0),false);
  assert.equal(reachableContact({...position,x:1.75},player),false);
  assert.ok(reachableContact({...position,y:3.45},player,.6));
});

test('a net kill requires a reachable front-court contact, even with a buffered input',()=>{
  const attempt=z=>swingWindow({position:{x:.1,y:2.05,z},velocity:{x:0,y:-.2,z:1},
    player:{x:0,z:z+1},active:true,lastHitter:'opponent',kind:'netkill',age:.35,lookAhead:.05});
  assert.ok(attempt(1.05));
  assert.equal(attempt(4),null);
});

test('assisted recovery covers the straight reply and brakes at the approach stance',()=>{
  const net=recoveryTarget('net',{x:-2,z:-.9}),deep=recoveryTarget('lift',{x:2,z:-6});
  assert.ok(net.z<deep.z-1&&net.x<0&&deep.x>0);
  const p={x:0,z:5},v={x:0,z:0};
  for(let i=0;i<160;i++){
    approachVelocity(p,v,net,8,1/120);p.x+=v.x/120;p.z+=v.z/120;
    assert.ok(p.z>net.z-.06);
  }
  assert.ok(Math.hypot(p.x-net.x,p.z-net.z)<.025);
});

test('assisted footwork cuts across the old run and recovers two metres without overrunning',()=>{
 const dt=1/120,stats={speed:1,defense:1};
 for(const sign of [-1,1]){
  const chase=footSpeed(stats,100,'chase'),recover=footSpeed(stats,100,'recover');
  const p={x:0,z:4},v={x:sign*chase,z:0};
  const walk=(target,top,n)=>{
   for(let i=0;i<n;i++){
    approachVelocity(p,v,target,top,dt);
    p.x+=dt*v.x;p.z+=dt*v.z;
   }
  };
  walk({x:-2.4*sign,z:4},chase,15);
  assert.ok(v.x*sign<=-.8*chase);
  walk({x:p.x,z:2},chase,7);
  assert.ok(Math.abs(v.x)<1&&v.z< -4);
  p.x=0;p.z=4;v.x=v.z=0;
  walk({x:0,z:1.9},recover,50);
  assert.ok(p.z<1.98&&p.z>=1.9);
  walk({x:0,z:1.9},recover,10);
  assert.ok(Math.abs(v.z)<.2&&p.z>=1.9);
 }
});

test('personal speed scales manual runs, sprint, chase and recovery without changing the other seat or the shuttle',()=>{
  const slow=readMovement({stats:{speed:.85}}).stats;
  const standard=readMovement({}).stats;
  for(const mode of ['manual','chase','recover'])for(const sprint of [0,1]){
    assert.ok(Math.abs(footSpeed(slow,100,mode,sprint)/footSpeed(standard,100,mode,sprint)-.85)<1e-9);
  }
  for(const seat of [0,1]){
    const run=speed=>{
      const match=new OnlineMatch(1-seat);
      match.players[seat].move=readMovement({x:1,stats:{speed}});
      match.swing(1-seat,readStroke({high:true}));
      const start=match.players[seat].pos.x;
      for(let i=0;i<24;i++)match.step();
      return {dist:match.players[seat].pos.x-start,other:match.players[1-seat].pos,ball:match.ball};
    };
    const base=run(1);
    for(const speed of [.4,.85,1.6]){
      const sample=run(speed);
      assert.ok(base.dist>1&&Math.abs(sample.dist/base.dist-speed)<1e-8);
      assert.deepEqual(sample.other,base.other);
      assert.deepEqual(sample.ball,base.ball);
    }
  }
});

test('LAN dash spends energy once, has a cooldown and respects both mirrored courts',()=>{
  for(const seat of [0,1]){
    const m=new OnlineMatch(1-seat),p=m.players[seat];
    m.swing(m.server,readStroke({high:true}));p.move=readMovement({x:-1,z:-1});
    const before={...p.pos};
    m.dash(seat);m.dash(seat);assert.equal(p.energy,92);assert.equal(p.burst.value,74);
    for(let i=0;i<23;i++)m.step();
    assert.ok(p.pos.x<before.x-1&&p.pos.z<before.z-1);
    assert.ok(Math.hypot(p.pos.x-before.x,p.pos.z-before.z)<1.62);
    const used=p.energy;m.dash(seat);assert.equal(p.energy,used);
  }
});

test('both LAN receivers can change queued returns and exchange fast shots without automatic repeats',()=>{
  for(const seat of [0,1])for(const kind of ['push','drive','clear']){
    const match=new OnlineMatch(seat);
    for(const p of match.players)p.move=readMovement({assist:true,sprintAssist:true});
    match.swing(seat,readStroke({}));
    let stroke=0;
    for(let i=0;i<2600&&match.phase==='rally'&&match.rally<8;i++){
      if(stroke!==match.stroke){
        stroke=match.stroke;
        assert.ok(courtView(match.ball.vel,match.hitter).z<0);
        const receiver=1-match.hitter;
        match.swing(receiver,readStroke({kind:'smash'}));
        match.swing(receiver,readStroke({kind}));
        assert.equal(match.players[receiver].pending.kind,kind);
      }
      match.step();
    }
    assert.equal(match.rally,8,kind+' seat '+seat);
    assert.equal(match.players[match.hitter].kind,kind);
    for(let i=0;i<480&&match.phase==='rally';i++)match.step();
    assert.equal(match.phase,'point');assert.equal(match.rally,8);
  }
});

test('elite singles mixes pace, attacks recovery and cannot reverse like a teleport',()=>{
  const level=opponentLevel('legend');
  const samples=(x,z)=>Array.from({length:600},(_,i)=>planOpponentStroke({level,
    position:{x:.45,y:2.74,z:-4.85},player:{x:.55,z:3.5},playerVelocity:{x,z},
    random:()=>(i+.5)/600}));
  const moving=samples(3,-2),still=samples(0,0);
  assert.ok(moving.some(p=>p.up<12&&p.type==='clear'));
  assert.ok(moving.some(p=>p.action==='反向点杀'&&p.target.x<0));
  assert.ok(still.every(p=>p.action!=='反向点杀'));
  const step=opponentFootwork({position:{x:0,z:-4},velocity:{x:5,z:0},target:{x:-2,z:-4},level},1/120);
  assert.ok(step.velocity.x>4);
});
