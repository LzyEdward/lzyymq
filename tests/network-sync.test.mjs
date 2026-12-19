import test from 'node:test';
import assert from 'node:assert/strict';
import {NetworkQuality,SnapshotBuffer,LocalMovementPrediction} from '../network-sync.mjs';
import {readMovement,OnlineMatch} from '../online-match.mjs';
const frame=(tick,x,stroke=1)=>({tick,stroke,phase:'rally',players:[0,1].map(()=>({pos:{x,y:0,z:4},vel:{x:1,y:0,z:0},jump:0})),ball:{pos:{x,y:2,z:2},vel:{x:1,y:0,z:-1}}});
test('both online players recover burst and stamina between points',()=>{
 const match=new OnlineMatch();
 for(const player of match.players){player.energy=55;player.burst.spend(75);}
 match.point(0,'落地');
 for(let tick=0;tick<120;tick++)match.step();
 for(const player of match.players){
  assert.ok(player.energy>55&&player.energy<100);
  assert.ok(player.burst.value>45&&player.burst.value<100);
 }
 assert.equal(match.players[0].energy,match.players[1].energy);
 assert.equal(match.players[0].burst.value,match.players[1].burst.value);
});
test('network metrics measure real echoes and choose a bounded jitter buffer',()=>{
 const m=new NetworkQuality();assert.equal(m.label,'测量延迟中');m.pong(100,140);assert.equal(m.rtt,40);
 for(const n of [100,133,166,199])m.arrival(n);assert.ok(m.delay>=32&&m.delay<35);
 for(const n of [300,480,490,680])m.arrival(n);assert.ok(m.delay>35&&m.delay<=90);
 m.pong(NaN,100);m.pong(200,100);assert.equal(m.rtt,40);
});
test('remote snapshots interpolate real ticks and reject duplicate or late packets',()=>{
 const b=new SnapshotBuffer();b.push(frame(0,0),1000);b.push(frame(4,4),1033);
 const sample=b.sample(1033,1000/60);assert.equal(sample.players[0].pos.x,2);assert.equal(sample.ball.pos.x,2);
 assert.equal(b.push(frame(3,3),1034),false);assert.equal(b.push(frame(4,9),1034),false);
 b.push(frame(8,8,2),1066);assert.equal(b.sample(1066,33).ball.pos.x,8);
 for(let i=9;i<100;i++)b.push(frame(i,i,2),i*8.3+1000);assert.equal(b.frames.length,24);
});
test('local prediction responds immediately, remains bounded and resets at a serve',()=>{
 const p=new LocalMovementPrediction(),match=new OnlineMatch(),player={...match.snapshot().players[0],burst:100};
 const input=readMovement({x:1});p.reconcile(player,input,{snap:true});const before=p.pos.x;
 p.step(1/120,input,player);assert.ok(p.pos.x>before);
 for(let i=0;i<1000;i++)p.step(1/120,input,player);
 assert.ok(p.pos.x<=3.4&&p.pos.x>=-3.4&&Number.isFinite(p.pos.x));
 p.reconcile({...player,pos:{x:-1,z:3}},input,{snap:true});assert.equal(p.pos.x,-1);
});
test('buffered ball never travels backwards when a new stroke enters the interpolation window',()=>{
 const b=new SnapshotBuffer();
 b.push(frame(0,0),0);b.push(frame(4,4),1000/30);
 b.push(frame(8,8,2),2000/30);
 let previous=b.sample(2000/30,33).ball.pos.x;
 for(let tick=12;tick<=40;tick+=4){
  const now=tick/120*1000;b.push(frame(tick,tick,2),now);
  for(const elapsed of [0,.1,1,4,8]){
   const sample=b.sample(now+elapsed,33);
   assert.ok(sample.ball.pos.x>=previous,`${sample.ball.pos.x} moved back from ${previous}`);
   previous=sample.ball.pos.x;
  }
 }
 const serve={...frame(44,-2,3),phase:'serve'};b.push(serve,400);
 assert.equal(b.sample(400,90).players[0].pos.x,-2);
 assert.equal(b.sample(400,90).ball.pos.x,-2);
});
test('presentation time stays forward through variable arrival gaps and buffer changes',()=>{
 const b=new SnapshotBuffer();let previous=-Infinity,now=1000;
 for(let tick=0;tick<=100;tick+=4){
  now+=[18,26,75,24,52][tick/4%5];b.push(frame(tick,tick),now);
  for(const elapsed of [0,4,8,12,16]){
   const sample=b.sample(now+elapsed,tick%8?90:32);
   assert.ok(sample.tick>=previous);
   previous=sample.tick;
  }
 }
 b.reset();b.push(frame(0,0),0);assert.ok(b.sample(0,40).tick<0);
});
