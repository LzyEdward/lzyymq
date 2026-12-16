import test from 'node:test';
import assert from 'node:assert/strict';
import {FootPlant,PushOff,ScissorStep,courtGait,courtStep,lungeStep,splitStep} from '../footwork.mjs';

test('a planted sole stays fixed while the body travels through a stance',()=>{
 const foot=new FootPlant();const anchor=foot.sample([.2,.076,.3],.02);
 for(let t=.04;t<.5;t+=.02)assert.deepEqual(foot.sample([.2,.076,.3+t],t),anchor);
});
test('a lunge resets the support point once and keeps the foot anchored through the drive',()=>{
 const foot=new FootPlant(),feet=[];
 for(let i=0;i<32;i++){
  const lunge=i>=3&&i<24,ideal=[i*.03,.076,i*.02];
  feet.push(foot.sample(ideal,.12,true,lunge));
 }
 const entry=feet[3];
 for(let i=3;i<24;i++)assert.ok(Math.hypot(feet[i][0]-entry[0],feet[i][2]-entry[2])<1e-9,JSON.stringify(feet[i]));
 assert.notDeepEqual(feet[3],feet[0]);
});

test('a lifted foot blends smoothly and resets safely after a teleport or stop',()=>{
 const foot=new FootPlant();foot.sample([0,0,0],.01);
 assert.ok(foot.sample([.1,.1,.1],.53)[1]>0);
 assert.deepEqual(foot.sample([.2,.1,.3],.8),[.2,.1,.3]);
 assert.deepEqual(foot.sample([6,0,6],.2),[6,0,6]);
 assert.deepEqual(foot.sample([.1,0,.1],.2,false),[.1,0,.1]);
});

test('chasse, crossover, forward run and retreat have different foot paths at equal speed',()=>{
 const chase=courtGait(3,0,3),shuffle=courtGait(3,3,0),retreat=courtGait(3,0,-3),cross=courtGait(3,3,0,1);
 assert.ok(shuffle.frequency>retreat.frequency&&retreat.frequency>chase.frequency);
 const peak=gait=>courtStep(gait,-1,(1+gait.stanceEnd)/2);
 assert.ok(peak(shuffle).y<peak(retreat).y&&peak(retreat).y<peak(chase).y);
 assert.ok(peak(cross).z>peak(shuffle).z+.14&&peak(cross).x>0);
 for(const dir of [-1,1]){
  const sprint=courtGait(8,8*dir,0);
  assert.ok(sprint.frequency/Math.PI<7&&sprint.stanceEnd<.4);
  for(let i=0;i<60;i++){
   const lead=courtStep(sprint,dir,i/60),trail=courtStep(sprint,-dir,(i/60+.5)%1);
   assert.ok(dir*(lead.x-trail.x)>.1);
  }
 }
});

test('the racket foot reaches across to the backhand and plants shorter for a high finish',()=>{
 const right=lungeStep(-1,-.87),left=lungeStep(-1,.87),high=lungeStep(-1,.87,1);
 assert.ok(left.x-right.x>.67&&left.toe>0&&right.toe<0);
 assert.ok(high.z<left.z&&lungeStep(1,.87).z<0);
});

test('split step unloads before impact and opens farther for an overhead attack',()=>{
 const before=splitStep(-.035),landing=splitStep(.055),againstSmash=splitStep(.055,1);
 assert.ok(before.hop>.03&&before.load<.1);
 assert.ok(landing.load>.95&&landing.hop===0);
 assert.ok(againstSmash.width-landing.width>.10);
 assert.equal(splitStep(.27,1).width,0);
});

test('height-only jumps exchange the feet on an overhead and keep the rear support through touchdown',()=>{
 const step=new ScissorStep();
 for(const height of [.14,.27,.38,.46,.51,.54,.54,.51,.46,.38,.27,.14]){
  step.update(.04,height,null,height>.50);
 }
 assert.ok(step.leg(true,0).z>step.leg(false,0).z+.5);
 step.update(.04,0,null,false);
 assert.equal(step.leg(false,0).support,true);
 assert.equal(step.leg(true,0).support,false);
 step.update(.07,0,null,false);
 assert.equal(step.leg(true,0).support,true);
 for(let i=0;i<6;i++)step.update(.04,0,null,false);
 assert.equal(step.weight,0);
 step.update(.04,.14,null,false);
 assert.equal(step.weight,0,'a plain jump is not a scissor kick');
});

test('on an immediate cut the outside foot supports and the lead shoe opens, whatever the old phase',()=>{
 for(const direction of [-1,1])for(const phase of [.05,.33,.49,.85]){
  const push=new PushOff(),dt=1/60;
  push.update(.1,courtGait(0,0,0),0,phase,true);
  for(const dir of [direction,-direction]){
   const gait=courtGait(4,dir*4,0);
   push.update(dt,gait,4,phase,true);
   const inside=(phase+push.offset+(dir<0?.5:0))%1;
   assert.ok(inside>gait.stanceEnd&&(inside+.5)%1<gait.stanceEnd);
   assert.equal(push.impulse,dir);
   assert.equal(push.turn,Number(dir!==direction));
   for(let i=1;i<7;i++)push.update(dt,gait,4,phase+i*.05,true);
  }
 }
});

test('a loaded sole holds both the anchor and heading through braking, then rolls off',()=>{
 const plant=new FootPlant();
 const options={dt:1/60,gait:courtGait(4,4,0),speed:4,yaw:.5,split:0,lunge:0,lead:true,ground:.064};
 plant.place([0,.09,0],.99,options);
 const anchor=plant.place([.035,.064,.04],.01,options);
 for(let i=1;i<6;i++){
  const during=plant.place([.035+i*.035,.064,.04],.01+.045*i,{...options,yaw:.5-.04*i});
  assert.deepEqual(during,anchor);
 }
 const first=plant.place([.3,.064,.04],.47,{...options,speed:0});
 assert.ok(first.point[1]>.064&&first.point[0]>.035&&first.point[0]<.10);
 let end;
 for(let i=0;i<9;i++)end=plant.place([.3,.064,.04],.47,{...options,speed:0});
 assert.deepEqual(end.point,[.3,.064,.04]);
});
