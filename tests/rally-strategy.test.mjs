import test from 'node:test';
import assert from 'node:assert/strict';
import {OpponentStrategy,strategyWeight} from '../rally-strategy.mjs';
import {playerServe,serveSettings,netContactDescription} from '../serve-play.mjs';
import {advance,solveShot,netCollision,groundCrossing,COURT} from '../physics.mjs';
test('an opponent keeps a plan across real strokes and switches after the setup',()=>{
 const s=new OpponentStrategy();
 assert.equal(s.read({player:{x:0,z:5},random:()=>0}).id,'rearFront');
 s.record({type:'clear',target:{x:-2,z:6}});
 const finish=s.read({player:{x:0,z:5},random:()=>.99});
 assert.equal(finish.id,'rearFront');assert.equal(finish.stage,1);
 const front={type:'drop',target:{x:1.7,z:1.3}},rear={type:'clear',target:{x:1.7,z:6}};
 assert.ok(strategyWeight(front,finish,{x:0,z:4.3})>strategyWeight(rear,finish,{x:0,z:4.3})*2);
 assert.equal(strategyWeight(front,{...finish,safe:true},{x:0,z:4}),1);
 s.record(front);assert.equal(s.stage,0);assert.equal(s.completed,1);
 s.record({...rear,fault:'net'});assert.equal(s.stage,0);
});
test('a plan expires, uses observed replies only and resets for a new rally',()=>{
 const s=new OpponentStrategy();s.read({random:()=>0});const first=s.plan;
 for(let i=0;i<4;i++){s.record({fault:'net'});s.read({reply:{type:'clear',target:{x:i,z:-6}},random:()=>0});}
 assert.notEqual(s.plan,first);assert.ok(s.replies.length<=6);
 s.reset();assert.equal(s.plan,null);assert.deepEqual(s.replies,[]);
});
test('repeated short replies affect the next plan using completed strokes',()=>{
 const a=new OpponentStrategy(),b=new OpponentStrategy();
 for(const s of [a,b]){s.read({random:()=>0});s.record({type:'clear',target:{x:0,z:6}});}
 for(let i=0;i<2;i++)a.read({reply:{type:'net',target:{x:1,z:-1.2}}});
 a.age=b.age=4;
 assert.equal(a.read({random:()=>.99}).id,'frontBack');
 assert.equal(b.read({random:()=>.99}).id,'bodyNet');
});
test('nine serve combinations stay in the diagonal service court and clear the net from either lane',()=>{
 for(const score of [0,1])for(const style of ['low','high','flick'])for(const placement of ['t','body','wide']){
  const lane=score===0?1:-1,plan=playerServe({score,style,placement}),p={x:lane*.72,y:1.06,z:2.65};
  const v=solveShot(p,plan.target,'serve',{up:plan.up});
  let landed=null;
  for(let i=0;i<720&&!landed;i++){
   const previous={...p};advance(p,v,1/120);assert.equal(netCollision(previous,p),null);
   landed=groundCrossing(previous,p);
  }
  assert.ok(landed&&landed.x*lane<0&&Math.abs(landed.x)<COURT.halfWidth&&landed.z<-COURT.shortServiceLine&&landed.z>-COURT.halfLength);
  assert.ok(Math.hypot(landed.x-plan.target.x,landed.z-plan.target.z)<.04);
 }
 assert.deepEqual(serveSettings({style:'bad',placement:'bad'}),{style:'low',placement:'body'});
});
test('net feedback distinguishes a stable brush from an emergency block and an actual kill',()=>{
 const input={kind:'net',position:{x:1,y:1.4,z:1},quality:.9,timed:true};
 assert.equal(netContactDescription(input).label,'贴网搓球');
 assert.equal(netContactDescription({...input,balance:.4}).label,'借力挡网');
 assert.equal(netContactDescription({...input,kind:'netcross'}).label,'收腕勾对角');
 assert.equal(netContactDescription({...input,kind:'netkill'}).label,'抢高点扑压');
 assert.equal(netContactDescription({...input,position:{...input.position,z:5}}),null);
});
