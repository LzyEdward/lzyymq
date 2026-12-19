import test from 'node:test';
import assert from 'node:assert/strict';
import {RallyRecorder,replayAt} from '../rally-replay.mjs';
import {courtCamera,courtLift} from '../centre-court.mjs';
test('recordings retain real positions, interpolate and preserve the last point across serve resets',()=>{
 const r=new RallyRecorder(),p={x:0,y:1,z:3},frame={ball:p,player:{x:0,z:4},opponent:{x:0,z:-4},rally:3};
 r.sample(10,frame);p.x=2;r.sample(10.1,frame);
 r.stroke(10.05,{hitter:'player',type:'net',target:{x:1,z:-1},position:p});
 r.finish({tip:'先回位'});assert.equal(r.last.frames[0].ball.x,0);
 const f=replayAt(r.last,.05);assert.ok(Math.abs(f.ball.x-1)<1e-10);assert.equal(f.event.type,'net');
 assert.equal(replayAt(r.last,99).ball.x,2);assert.equal(replayAt(r.last,-1).ball.x,0);
 r.reset();assert.equal(r.frames.length,0);assert.equal(r.last.result.tip,'先回位');
 assert.equal(replayAt(null,0),null);
});
test('long rallies have bounded memory and monotonically normalized timestamps',()=>{
 const r=new RallyRecorder(),frame={ball:{x:0,y:1,z:1},player:{x:0,z:3},opponent:{x:0,z:-3}};
 for(let i=0;i<12000;i++)r.sample(i/120,frame);
 r.finish();assert.equal(r.last.frames.length,720);assert.equal(r.last.frames[0].time,0);assert.ok(r.last.duration<25);
});
test('all broadcast framings retain both baselines and adjust high-clear tracking',()=>{
 for(const aspect of [16/9,4/3,375/720])for(const framing of ['standard','high','close']){
  const view=courtCamera(aspect,0,framing);assert.ok(view.fov>=46&&view.fov<145&&view.y>6&&view.z>12);
  for(const lift of [0,.3,.68])for(const x of [-2.59,2.59])for(const z of [-6.7,6.7]){
   const c=courtCamera(aspect,lift,framing),tangent=Math.tan(c.fov*Math.PI/360);
   const depth=(c.z-z)*Math.cos(c.pitch)+c.y*Math.sin(c.pitch);
   const screenX=x/(depth*tangent*aspect);
   const screenY=((c.z-z)*Math.sin(c.pitch)-c.y*Math.cos(c.pitch))/(depth*tangent);
   assert.ok(Math.abs(screenX)<1&&Math.abs(screenY)<1,`${framing} crops a court corner`);
  }
  const low=courtLift({x:0,y:1,z:2},{x:0,y:0,z:0},framing);
  const high=courtLift({x:0,y:11,z:4},{x:0,y:1,z:0},framing);assert.equal(low,0);assert.ok(high>0);
 }
 assert.ok(courtCamera(16/9,0,'high').y>courtCamera(16/9).y);
});
