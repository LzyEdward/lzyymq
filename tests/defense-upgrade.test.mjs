import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeContact} from '../gameplay.mjs';
import {defensiveExtension,reachableContact} from '../controls.mjs';
import {playReturn,meetsRacket} from '../rally-play.mjs';
import {readMovement} from '../online-match.mjs';

test('a balanced forward lunge controls the net without eliminating the cost of desperate reaches',()=>{
 const base={position:{x:.25,y:1.3,z:1.2},player:{x:0,z:1.9},kind:'net',stamina:100};
 const settled=gradeContact(base),moving=gradeContact({...base,speed:4,bodyLoad:.3});
 const desperate=gradeContact({...base,position:{x:1.2,y:.55,z:.9},speed:7,bodyLoad:1,incomingSpeed:20});
 assert.ok(moving.quality>.80&&moving.quality<settled.quality);
 assert.ok(desperate.quality<moving.quality-.25);
 const mirror=gradeContact({...base,position:{...base.position,z:-1.2},player:{...base.player,z:-1.9},side:-1,speed:4,bodyLoad:.3});
 assert.ok(Math.abs(mirror.quality-moving.quality)<1e-12);
});
test('buffering an early compact defensive stroke does not heavily punish its quality',()=>{
 const base={position:{x:.15,y:1.1,z:3.7},player:{x:0,z:4.25},kind:'lift',target:{x:1,z:-5.8},speed:1,stamina:100,stats:readMovement({}).stats,incomingSpeed:20};
 const timely=playReturn({...base,lead:.16}).shot,queued=playReturn({...base,lead:1}).shot;
 assert.ok(timely.quality-queued.quality<.055);
 assert.ok(queued.quality>.70);
});
test('small fast-defense reach is shared by prediction and actual contact and never extends attacks',()=>{
 const feet={x:0,z:4},ball={x:1.43,y:1.42,z:3.84},fast={x:0,y:0,z:20};
 const ext=defensiveExtension('lift',fast);
 assert.equal(ext,.1);assert.equal(defensiveExtension('smash',fast),0);
 assert.equal(reachableContact(ball,feet),false);
 assert.equal(reachableContact(ball,feet,0,ext),true);
 assert.equal(meetsRacket(ball,fast,ball,feet,0,1,'lift'),true);
 assert.equal(meetsRacket(ball,fast,ball,feet,0,1,'smash'),false);
 assert.equal(meetsRacket({...ball,x:1.75},fast,{...ball,x:1.75},feet,0,1,'lift'),false);
});
