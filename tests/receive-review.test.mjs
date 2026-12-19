import test from 'node:test';
import assert from 'node:assert/strict';
import {ReceiveReview,RallyRecorder,replayAt} from '../rally-replay.mjs';
import {trainingRep,defenseTrainingOptions,gradeTrainingRep} from '../training.mjs';
import {advance,groundCrossing,landingCall,netHeightAt} from '../physics.mjs';
import {recoveryTarget} from '../rally-play.mjs';

test('receive review resets per incoming shot and reports observed input conservatively',()=>{
 const r=new ReceiveReview(),feet={x:0,z:4};
 assert.match(r.diagnosis(),/没有检测到/);
 r.press(1,'lift');r.sample(1.2,{x:3,y:1.2,z:3.7},feet);
 assert.match(r.diagnosis(),/可能超出/);
 r.reset();r.press(2,'net');r.sample(2.1,{x:.1,y:1.2,z:3.5},feet);
 assert.match(r.diagnosis(),/未触拍/);
 r.hit(2.15,.8);assert.equal(r.diagnosis(),null);
 r.reset();assert.equal(r.pressed,null);assert.equal(r.planned,null);assert.match(r.diagnosis(),/没有检测到/);
});
test('replay copies and displays the planned contact independently of later mutation',()=>{
 const r=new RallyRecorder(),p={x:0,y:1,z:3},frame={ball:p,player:{x:0,z:4},opponent:{x:0,z:-4}},planned={x:1,y:1,z:3};
 r.sample(1,frame);r.stroke(1.01,{hitter:'player',type:'prepare',planned});planned.x=99;r.sample(1.1,frame);r.finish();
 assert.equal(replayAt(r.last,.02).event.planned.x,1);
});
test('defense feeds remain legal across speed and lane settings, repeat is deterministic',()=>{
 assert.deepEqual(defenseTrainingOptions({pace:10,lane:'bad'}),{pace:1.3,lane:'alternate',repeat:false});
 for(const pace of [.7,.85,1,1.15,1.3])for(const lane of ['alternate','left','right']){
  for(let i=0;i<8;i++){
   const r=trainingRep('defense',i,{pace,lane}),p={...r.origin},v={...r.velocity};let net=null,land=null;
   for(let t=0;t<480&&!land;t++){const before={...p};advance(p,v,1/120);if(before.z<0&&p.z>=0)net=before.y+(p.y-before.y)*before.z/(before.z-p.z);land=groundCrossing(before,p);}
   assert.ok(net>netHeightAt(0));assert.ok(land&&landingCall(land).inside);assert.ok(Math.hypot(land.x-r.target.x,land.z-r.target.z)<.08);
   if(lane==='left')assert.ok(land.x<0);if(lane==='right')assert.ok(land.x>0);
   assert.deepEqual(trainingRep('defense',i,{pace,lane,repeat:true}),trainingRep('defense',0,{pace,lane,repeat:true}));
  }
 }
 const left=trainingRep('defense',0,{lane:'left',repeat:true}),right=trainingRep('defense',0,{lane:'right',repeat:true});
 assert.equal(left.target.x,-right.target.x);assert.equal(left.velocity.z,right.velocity.z);assert.equal(left.velocity.y,right.velocity.y);
 assert.equal(gradeTrainingRep('defense',{shot:{type:'drive'},landing:{x:0,z:-5}}).success,true);
});
test('loose returns lead to a modest deeper recovery, mirrored across both lanes',()=>{
 for(const kind of ['net','smash','drive','lift']){
  const left=recoveryTarget(kind,{x:-2,z:-1},.35),right=recoveryTarget(kind,{x:2,z:-1},.35),clean=recoveryTarget(kind,{x:2,z:-1},.95);
  assert.equal(left.x,-right.x);assert.equal(left.z,right.z);assert.ok(right.z>clean.z);assert.ok(right.z-clean.z<=.32);
 }
});
import {OnlineMatch,courtView} from '../online-match.mjs';
test('LAN contact allows the same short follow-through window for both seats',()=>{
 for(const seat of [0,1]){
  const match=new OnlineMatch();match.phase='rally';match.hitter=1-seat;match.tick=40;
  const player=match.players[seat];player.pos={x:0,y:0,z:4};player.swing=.06;player.contactTime=.05;
  const planned={x:.15,y:1.3,z:3.4};player.swinging={kind:'lift',target:{x:0,z:-5.8},contact:planned,created:1,due:40};
  match.ball.pos=courtView({...planned,z:3.1},seat);match.ball.vel=courtView({x:0,y:0,z:15},seat);
  match.finishSwing(seat);assert.ok(player.swinging,'first frame misses');
  match.tick++;match.ball.pos=courtView(planned,seat);match.finishSwing(seat);
  assert.equal(player.swinging,null);assert.equal(match.hitter,seat,'next frame makes physical contact');
  const miss=new OnlineMatch();miss.phase='rally';miss.hitter=1-seat;miss.tick=40;
  const p=miss.players[seat];p.pos={x:0,y:0,z:4};p.swing=.06;p.swinging={kind:'lift',target:{x:0,z:-5},contact:planned,created:1,due:40};
  miss.ball.pos=courtView({x:2,y:1.3,z:3.4},seat);miss.ball.vel=courtView({x:0,y:0,z:15},seat);
  for(let tick=40;tick<=42;tick++){miss.tick=tick;miss.finishSwing(seat)}
  assert.equal(p.swinging,null);assert.equal(miss.hitter,1-seat,'distant ball is never hit');
 }
});
import {opponentSmashSpeed} from '../opponent-ai.mjs';
test('opponent smash pace reflects slice, contact pressure, height and fatigue',()=>{
 const clean={power:60,type:'smash',heavy:true,energy:100,pressure:0,height:2.8};
 const speed=opponentSmashSpeed(clean);
 assert.equal(speed,60);assert.ok(opponentSmashSpeed({...clean,type:'slicesmash'})<speed);
 assert.ok(opponentSmashSpeed({...clean,heavy:false})<speed);
 assert.ok(opponentSmashSpeed({...clean,energy:20,pressure:.8,height:1.7})<speed*.85);
 assert.ok(opponentSmashSpeed({...clean,energy:20,pressure:.8,height:1.7})>speed*.6);
});
