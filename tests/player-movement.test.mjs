import test from 'node:test';
import assert from 'node:assert/strict';
import {MOVEMENT_DEFAULTS,movementSettings,movementResponse,BurstEnergy,MovementBalance} from '../player-movement.mjs';
import {gradeContact} from '../gameplay.mjs';
test('movement settings survive missing, malformed and out of range input',()=>{
 assert.deepEqual(movementSettings(null),MOVEMENT_DEFAULTS);
 assert.deepEqual(movementSettings({acceleration:NaN,turn:9,braking:-1,assistance:.84}),{acceleration:.85,turn:1.6,braking:.4,assistance:.84});
});
test('acceleration, braking and turning have independent effects and converge to the same speed',()=>{
 const basic={acceleration:1,braking:1,turn:1,assistance:1},slow={...basic,acceleration:.4};
 assert.ok(movementResponse(0,6,.02,basic)>movementResponse(0,6,.02,slow));
 assert.equal(movementResponse(6,0,.02,basic),movementResponse(6,0,.02,slow));
 assert.ok(movementResponse(6,0,.02,{...basic,braking:1.6})<movementResponse(6,0,.02,basic));
 assert.ok(movementResponse(6,-6,.02,{...basic,turn:1.6})<movementResponse(6,-6,.02,basic));
 let speed=0;for(let i=0;i<240;i++)speed=movementResponse(speed,6,1/120,slow);
 assert.ok(Math.abs(speed-6)<1e-10);
 assert.equal(movementResponse(2,5,-1),2);
});
test('burst reserve recovers with a delay and never removes ordinary movement',()=>{
 const energy=new BurstEnergy();
 for(let i=0;i<720;i++)energy.step(1/120,{sprint:1,speed:8});
 assert.equal(energy.value,0);assert.equal(energy.power,.5);
 energy.step(.1,{speed:3});assert.equal(energy.value,0);
 energy.step(1,{speed:3});assert.ok(energy.value>15&&energy.value<30);
 energy.spend(200);assert.equal(energy.value,0);
 energy.step(4,{resting:true});assert.equal(energy.value,100);
});
test('reserve recovery is frame invariant',()=>{
 const a=new BurstEnergy(),b=new BurstEnergy();a.spend(65);b.spend(65);
 for(let i=0;i<120;i++)a.step(1/120);
 b.step(1);assert.ok(Math.abs(a.value-b.value)<1e-8);
});
test('a change of direction disturbs balance and a planted stance recovers it',()=>{
 const balance=new MovementBalance();balance.step(1/120,{x:5,z:0});
 for(let i=0;i<120;i++)balance.step(1/120,{x:5,z:0});
 assert.ok(balance.load<.001);
 balance.step(1/120,{x:-5,z:0});assert.ok(balance.load>.8);
 for(let i=0;i<120;i++)balance.step(1/120,{x:0,z:0});
 assert.ok(balance.load<.001);
});
test('body load lowers real contact quality at the same position and speed',()=>{
 const contact={position:{x:.6,y:1.4,z:1.3},player:{x:.6,z:2},kind:'net',speed:2};
 const planted=gradeContact(contact),turning=gradeContact({...contact,bodyLoad:1});
 assert.ok(turning.quality<planted.quality&&turning.balance<planted.balance);
});
