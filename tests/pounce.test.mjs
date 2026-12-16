import test from 'node:test';
import assert from 'node:assert/strict';
import {keyCommand} from '../interaction.mjs';
import {netKillOpportunity,netAttackZone,swingWindow} from '../controls.mjs';
import {chooseReturn,playReturn} from '../rally-play.mjs';
import {advance,groundCrossing,landingCall,netHeightAt,solveShot} from '../physics.mjs';
import {OnlineMatch,courtView,readMovement,readStroke,quietInput} from '../online-match.mjs';
import {trainingRep,gradeTrainingRep,TRAINING_REPS} from '../training.mjs';
import {opponentStrokeExecution} from '../opponent-ai.mjs';
import {opponentLevel} from '../competition.mjs';

test('both zero keys queue a wrist kill, including a first return above the old waiting height',()=>{
 for(const code of ['Digit0','Numpad0'])assert.deepEqual(keyCommand(code),{action:'hit',kind:'netkill'});
 const request={position:{x:.12,y:2.5,z:.48},velocity:{x:0,y:-.2,z:2},player:{x:0,z:1.1},
  jump:0,active:true,lastHitter:'opponent',rally:1,age:1,lookAhead:4/120,kind:'netkill'};
 const p=swingWindow(request);
 assert.ok(p&&p.y>2.15);
 for(const kind of ['auto','smash','netkill'])assert.equal(chooseReturn({...request,kind}),'netkill');
 const aim={x:.5,z:-5.9};
 assert.equal(chooseReturn({...request,kind:'smash',aim}),'netkill');
 assert.equal(chooseReturn({...request,kind:'auto',aim}),'clear');
 assert.equal(chooseReturn({...request,kind:'net'}),'net');
 assert.equal(chooseReturn({...request,position:{x:.1,y:1.3,z:.61}}),'net');
 assert.equal(chooseReturn({...request,position:{x:.1,y:1.65,z:.61}}),'push');
 for(const [x,y,z] of [[0,1.49,.55],[0,2.1,-.1],[0,2.15,1.45],[2,2.4,.55],[0,1.8,2.05]]){
  const position={x,y,z};
  assert.ok(!netKillOpportunity(position,request.player));
  assert.equal(swingWindow({...request,position}),null);
 }
});

test('both LAN seats can put away every alternating feed, with early and timed inputs',()=>{
 for(const seat of [0,1])for(const kind of ['netkill','smash','auto'])for(let i=0;i<TRAINING_REPS;i++){
  const rep=trainingRep('pounce',i),match=new OnlineMatch(1-seat),p=match.players[seat];
  p.pos={x:0,y:0,z:rep.startZ};
  p.move=readMovement({assist:true});
  match.ball.pos=courtView(rep.origin,seat);
  match.hit(1-seat,rep.feedType,courtView(rep.target,seat),{velocity:courtView(rep.velocity,seat)});
  if(i%2)for(let t=0;t<42;t++)match.step();
  match.swing(seat,readStroke({kind,target:kind==='smash'?{x:1.8,z:-5.8}:null}));
  for(let t=0;t<180&&match.phase==='rally'&&match.hitter!==seat;t++)match.step();
  assert.equal(match.hitter,seat);
  assert.equal(p.kind,'netkill');
  assert.ok(netKillOpportunity(courtView(p.contact,seat),p.pos));
  const launch=courtView(match.ball.vel,seat);
  assert.ok(launch.y<0&&launch.z<0);
  for(let t=0;t<220&&match.phase==='rally';t++)match.step();
  assert.equal(match.score[seat],1);
  const landing=courtView(match.ball.pos,seat);
  const shot={type:p.kind,kmh:match.launchSpeed,launchY:launch.y};
  assert.ok(gradeTrainingRep('pounce',{shot,landing}).success);
  assert.ok(!gradeTrainingRep('pounce',{shot:{...shot,launchY:.01},landing}).success);
  assert.ok(!gradeTrainingRep('pounce',{shot:{...shot,type:'push'},landing}).success);
 }
});

test('a short pointer target still yields a descending shot with real tape clearance and an in-bounds landing',()=>{
 for(const z of [.38,.53,.88,1.2,1.7,2.12])for(const x of [0,2.35,-2.35])
 for(const y of [1.77,1.83,1.96,2.06,2.14,2.25,2.45,2.68])for(const aim of [-2.35,0,2.35]){
  const position={x,y,z};
  if(!netAttackZone(position))continue;
  const {velocity,shot}=playReturn({kind:'netkill',position,player:{x:x-.10,z:z+.45},
   target:{x:aim,z:-.65},speed:2,jump:0,stamina:100,assisted:true,stats:quietInput().stats});
  assert.ok(Math.abs(shot.target.x-aim)<.05);
  assert.ok(velocity.y<0);
  let clearance=0,landing;
  for(let i=0;i<200&&!landing;i++){
   const previous={...position};advance(position,velocity,1/120);
   if(previous.z>0&&position.z<=0){
    const t=previous.z/(previous.z-position.z);
    clearance=previous.y+(position.y-previous.y)*t-netHeightAt(previous.x+(position.x-previous.x)*t);
   }
   landing=groundCrossing(previous,position);
  }
  assert.ok(clearance>.035&&landing.z<0&&landingCall(landing).inside);
 }
});

test('rushing a low block produces a chance, a balanced net brush stays tight',()=>{
 const chance=pressure=>{
  const level=opponentLevel('hard'),origin={x:0,y:.9,z:-1.2},target={x:.4,z:1.66};
  const play=opponentStrokeExecution({type:'net',level,target,pressure,height:origin.y,random:()=>.5});
  const velocity=solveShot(origin,play.target,'net',{late:play.late,touch:.6+level.netSkill});
  for(let i=0;i<200&&origin.y>.05;i++){
   advance(origin,velocity,1/120);
   if(netKillOpportunity(origin,{x:.1,z:1.22}))return true;
  }
  return false;
 };
 assert.equal(chance(.03),false);assert.equal(chance(.74),true);
});
