import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createAthlete} from '../athlete.mjs';
import {NUMBER_STROKES,keyCommand,pointerCommand,MovementOwnership} from '../interaction.mjs';
import {naturalReturn,playReturn} from '../rally-play.mjs';
import {Dash} from '../gameplay.mjs';
import {OnlineMatch,courtView,readMovement,readStroke} from '../online-match.mjs';
import {advance,groundCrossing,netCollision} from '../physics.mjs';
import {moveVelocity,swingPose} from '../motion.mjs';
import {strokeTiming} from '../controls.mjs';
import {OpponentMemory,readOpening,rallyConstruction} from '../tactics.mjs';
import {opponentLevel} from '../competition.mjs';

const opponent={x:1.45,z:-4.1};
const stats=readMovement({}).stats;
function hit(kind,x,low=false){
 const front=['net','netcross','push'].includes(kind);
 const y=low?.72:front?(kind==='push'?1.8:1.44):kind==='drive'?1.92:2.96;
 const position={x,y,z:front?1.2:3.5};
 const target=naturalReturn({position,kind,opponent});
 const launch=playReturn({position,player:{x:x-.15,z:position.z+.55},kind,target,speed:low?7:0,
    jump:0,stamina:100,assisted:true,stats,racketStyle:'control',lead:low?.9:.16});
 return {...launch,position,target};
}

test('all nine actions have distinct neutral trajectories with legal landings on either wing',()=>{
 assert.equal(new Set(NUMBER_STROKES).size,9);
 assert.equal(keyCommand('KeyJ').kind,'auto');assert.equal(pointerCommand(0).kind,'auto');
 for(const x of [-1.32,1.32]){
  const zones=new Set();
  for(const [i,kind] of NUMBER_STROKES.entries()){
   for(const prefix of ['Digit','Numpad'])assert.equal(keyCommand(prefix+(i+1)).kind,kind);
   const {position,velocity,shot,target}=hit(kind,x);
   assert.equal(shot.fault,null);
   let landing;
   for(let n=0;n<600&&!landing;n++){
    const before={...position};advance(position,velocity,1/120);
    assert.equal(netCollision(before,position),null,kind);
    landing=groundCrossing(before,position);
   }
   assert.ok(landing&&Math.abs(landing.x)<2.59&&landing.z<0&&landing.z>=-6.7,kind);
   assert.ok(Math.hypot(landing.x-target.x,landing.z-target.z)<.08,kind);
   zones.add([landing.x.toFixed(1),landing.z.toFixed(1)].join('/'));
   if(['netcross','slicesmash','slicedrop'].includes(kind))assert.ok(landing.x*x<0);
   if(['drop','net'].includes(kind))assert.ok(landing.x*x>0);
   const pointed={x:-.6,z:-2.04};
   assert.deepEqual(naturalReturn({position,kind,opponent,target:pointed}),pointed);
  }
  assert.equal(zones.size,9);
 }
});

test('nine shots have different racket paths in both cameras, with a shared impact time',()=>{
 const old=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
 try{
  const actor=createAthlete(T,()=>new T.Group()),ends=[];
  const cockpit=new Set();
  for(const kind of NUMBER_STROKES){
   const timing=strokeTiming(kind);
   const follow=swingPose({kind,contact:[.32,.16,-1.21],contactTime:timing.contact,elapsed:timing.recovery*.56});
   cockpit.add(follow.position.map(x=>x.toFixed(2)).join('/'));
   actor.update({shot:kind,swing:.25,contact:[-.32,1.72,.6],dt:0});
   actor.root.updateWorldMatrix(true,true);
   const position=actor.racket.localToWorld(new T.Vector3(0,.51,0));
   for(const other of ends)assert.ok(other.position.distanceTo(position)>.045,kind+' and '+other.kind);
   ends.push({kind,position});
  }
  assert.equal(cockpit.size,9);
 }finally{globalThis.document=old}
});

test('first step, change of direction and release work without a full-rally assist lock',()=>{
 let v=0;
 for(let i=0;i<6;i++)v=moveVelocity(v,6.12,1/120);
 assert.ok(v>4.7);
 for(let i=0;i<4;i++)v=moveVelocity(v,-6.12,1/120);
 assert.ok(v<-3);
 const o=new MovementOwnership(),input={phase:'rally',rally:5,lastHitter:'opponent',assist:true};
 assert.equal(o.step({...input,active:true}),true);
 for(let i=0;i<6;i++)assert.equal(o.step(input),true);
 for(let i=0;i<3;i++)o.step(input);
 assert.equal(o.manual,false);
 for(const seat of [0,1]){
  const m=new OnlineMatch(1-seat),p=m.players[seat];
  m.swing(m.server,readStroke({high:true}));
  p.move=readMovement({assist:true,x:1});
  for(let tick=0;tick<20;tick++)m.step();
  assert.ok(p.vel.x>5&&p.ownership.manual);
  p.move=readMovement({assist:true});
  for(let tick=0;tick<19;tick++)m.step();
  assert.ok(!p.ownership.manual&&p.vel.x<0);
  assert.equal(m.rally,1);
 }
});

test('opposite input brakes an active lunge without a second free start',()=>{
 const dash=new Dash();assert.ok(dash.start(1,0,100));
 let x=0;
 for(let i=0;i<24;i++)x+=dash.step(1/120,-1,0).x;
 assert.ok(x>.5&&x<.7);
 assert.equal(dash.remaining,0);assert.ok(dash.cooldown>0);assert.equal(dash.start(-1,0,100),false);
});

test('both network seats send the nine trajectories to the same local lanes',()=>{
 for(const kind of NUMBER_STROKES){
  const observed=[];
  for(const seat of [0,1]){
   const m=new OnlineMatch(1-seat),p=m.players[seat],other=m.players[1-seat];
   const {position}=hit(kind,1.32);
   p.pos={x:1.17,y:0,z:position.z+.55};
   other.pos=courtView({...opponent,y:0},1);
   m.phase='rally';m.rally=4;m.hitter=1-seat;
   m.ball={pos:courtView(position,seat),vel:courtView({x:0,y:-.14,z:.29},seat)};
   m.swing(seat,readStroke({kind}));
   for(let i=0;i<18&&m.hitter!==seat;i++)m.step();
   assert.equal(m.hitter,seat,kind);assert.equal(p.kind,kind);
   const actor=m.snapshot().players[seat];
   assert.equal(actor.swing,actor.contactTime);
   assert.equal(actor.contactTime,Math.ceil(strokeTiming(kind).contact*120)/120);
   const v=courtView(m.ball.vel,seat);
   assert.ok(v.z<0);
   observed.push([p.lastTarget.x,p.lastTarget.z,v.x,v.y,v.z]);
  }
  assert.deepEqual(observed[0],observed[1],kind);
 }
});

test('jam, reverse, and tumbling net pressure depend on actual position and velocity',()=>{
 const {position:contact,target}=hit('drive',1.32);
 const drive={contact,type:'drive',target,defender:opponent,speed:29};
 assert.equal(readOpening(drive),'body');
 assert.equal(readOpening({...drive,speed:14}),null);
 assert.equal(readOpening({...drive,defender:{x:-1,z:-4}}),null);
 const cut={type:'slicedrop',contact,defender:{x:0,z:-3},target:{x:-2,z:-1}};
 assert.equal(readOpening({...cut,velocity:{x:4,z:0}}),'reverse');
 assert.equal(readOpening({...cut,velocity:{x:-4,z:0}}),null);
 const net=hit('net',1.2),late=hit('net',1.2,true);
 assert.equal(readOpening({type:'net',contact:net.position,target:net.target,defender:opponent}),'pinNet');
 assert.ok(late.shot.target.z<net.shot.target.z-.5);
});

test('only repeated, observed replies shape a defender’s anticipation, and a new game clears it',()=>{
 const m=new OpponentMemory(),level=opponentLevel('legend'),position={x:1.6,z:-5};
 for(let i=0;i<3;i++){
  if(i<2)assert.equal(m.read(position,level),null);
  m.observe({type:'drop',target:{x:-2,z:-1.1},position,level});
 }
 const read=m.read(position,level);
 assert.ok(read.x<0&&read.z>-2.3&&read.weight>.5);
 assert.equal(m.read({x:1,z:-2},level),null);
 assert.equal(m.read(position,opponentLevel('easy')),null);
 m.reset();assert.equal(m.read(position,level),null);
});

test('scoring patterns require a real setup and reply, with no credit for a fault',()=>{
 for(const [first,response,end,result] of [['net','net','push','flick'],['clear','clear','slicedrop','cutBack'],['drive','net','net','jamBlock'],['lift','smash','netcross','counter']]){
  const rally=[{hitter:'player',type:first,target:{x:2,z:first==='net'?-1:-6},pressure:{key:'body'}},
    {hitter:'opponent',type:response,position:{x:1,y:1.4,z:first==='net'?-1.9:-5}},
    {hitter:'player',type:end,quality:.85,target:{x:-2.2,z:end==='push'?-5.8:-1.12},position:{x:1,y:1.2,z:1}}];
  assert.equal(rallyConstruction(rally),result);
  rally[2].fault='out';assert.equal(rallyConstruction(rally),null);
 }
});
