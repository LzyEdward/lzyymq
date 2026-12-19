import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdContext,spectatorGesture} from '../crowd-behavior.mjs';
import {trainingRep,gradeTrainingRep} from '../training.mjs';
test('crowd anticipation follows the score and net play, and supporters react to their player',()=>{
 const ordinary=crowdContext({phase:'rally',rally:4}),net=crowdContext({phase:'rally',rally:4,net:true,score:[10,10]});
 assert.ok(net.attention>ordinary.attention);assert.equal(net.kind,'net');
 const context=crowdContext({phase:'point',rally:12,winner:'player'});
 assert.equal(context.kind,'surprise');
 const happy=spectatorGesture(0,1,context),sad=spectatorGesture(1,1,context);
 assert.ok(happy.clap>sad.clap&&happy.wave>sad.wave&&sad.sag>happy.sag);
 assert.equal(crowdContext({finished:true}).kind,'celebrate');
});
test('new drills grade the actual approach and appropriate serve return',()=>{
 const rep=trainingRep('recovery',0),landing={x:0,z:-5};
 assert.ok(gradeTrainingRep('recovery',{rep,landing,recovered:true,shot:{quality:.8,contact:{x:1.6,z:5.3}}}).success);
 assert.ok(!gradeTrainingRep('recovery',{rep,landing,recovered:false,shot:{quality:.8,contact:{x:1.6,z:5.3}}}).success);
 assert.ok(!gradeTrainingRep('recovery',{rep,landing,shot:{quality:.5,contact:{x:1.6,z:5.3}}}).success);
 assert.ok(!gradeTrainingRep('recovery',{rep,landing,shot:{quality:1,contact:{x:0,z:rep.startZ}}}).success);
 const short=trainingRep('serveReceive',0),deep=trainingRep('serveReceive',4);
 assert.ok(short.target.z<3&&deep.target.z>5);
 assert.ok(gradeTrainingRep('serveReceive',{rep:short,landing,shot:{type:'net'}}).success);
 assert.ok(!gradeTrainingRep('serveReceive',{rep:deep,landing,shot:{type:'net'}}).success);
});
