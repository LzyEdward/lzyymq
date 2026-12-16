import test from 'node:test';
import assert from 'node:assert/strict';
import {FootPlant,courtGait,courtStep,lungeStep} from '../footwork.mjs';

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
