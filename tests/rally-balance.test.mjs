import test from 'node:test';
import assert from 'node:assert/strict';
import {opponentLevel} from '../competition.mjs';
import {advance,solveShot,predict,netCollision} from '../physics.mjs';
import {defensiveReach} from '../controls.mjs';
import {gradeContact,strokeOutcome} from '../gameplay.mjs';
import {defensiveIntercept,opponentFootwork,opponentContactWindow,opponentStance,coverStraightAttack,planOpponentStroke} from '../opponent-ai.mjs';
import {chooseReturn,naturalReturn,playReturn,splitDelay} from '../rally-play.mjs';
import {OpponentMemory,rallyConstruction,MatchTactics} from '../tactics.mjs';
import {OnlineMatch,readMovement,readStroke,courtView} from '../online-match.mjs';

const stats=readMovement({}).stats;
const high={position:{x:.32,y:2.91,z:4.9},player:{x:.14,z:5.37},kind:'smash',
  target:{x:1.9,z:-5.98},speed:.7,stamina:100,jump:0,stats,lead:.16};

test('physical defense can brake out of recovery and meet the same passing push at a later point',()=>{
  const ball={x:1.18,y:1.8,z:4.48},v=solveShot(ball,{x:-2.29,z:-5.91},'push',{speed:22});
  const feet={x:.34,z:-4.33},level=opponentLevel('legend'),reaction=.14;
  const select=velocity=>defensiveIntercept(ball,v,feet,level,1,reaction,100,{velocity});
  let velocity={x:2.65,z:-4.25},position=feet;
  const point=select(velocity),early=select({x:-3,z:4.5});
  assert.ok(point.time>early.time);
  for(let i=0;i<Math.round(point.time*120);i++){
    const waiting=i<Math.floor(reaction*120);
    const target=waiting?feet:opponentStance(point);
    ({velocity,position}=opponentFootwork({position,velocity,target,waiting,level},1/120));
    advance(ball,v,1/120);
  }
  assert.ok(Math.hypot(ball.x-point.x,ball.z-point.z,ball.y-point.y)<1e-6);
  assert.ok(opponentContactWindow({ball,position,level})&&defensiveReach(ball,position,0,-1));
});

test('after a short lift, defend the straight side without retreating to the baseline',()=>{
  const level=opponentLevel('legend'),base={x:-.3,z:-4.6};
  const left=coverStraightAttack(base,{x:-2,z:3.5},level);
  const right=coverStraightAttack(base,{x:2,z:3.5},level);
  const deep=coverStraightAttack(base,{x:2,z:6.1},level);
  assert.ok(left.x<0&&right.x>0&&right.z>deep.z&&deep.z>base.z);
});

test('different contact positions, pace, pressure and fatigue change actual flight',()=>{
  const ready=playReturn(high),early=playReturn({...high,lead:1.25});
  const tired=playReturn({...high,stamina:14,speed:5.2});
  assert.equal(ready.shot.rating,'perfect');
  assert.ok(ready.shot.heavy&&!tired.shot.heavy);
  assert.ok(Math.abs(ready.velocity.z)>Math.abs(early.velocity.z)*1.15);
  assert.ok(tired.shot.quality<early.shot.quality&&Math.abs(tired.velocity.z)<Math.abs(early.velocity.z));
  const drive={position:{x:.02,y:1.6,z:2.4},player:{x:0,z:2.92},kind:'drive'};
  assert.ok(gradeContact(drive).quality>gradeContact({...drive,incomingSpeed:25}).quality+.2);
  const lift={...high,kind:'lift',position:{x:.75,y:.95,z:1.5},player:{x:.55,z:2.1}};
  const balanced=playReturn(lift),late=playReturn({...lift,player:{x:-.17,z:2.43},speed:7.4,incomingSpeed:19});
  const depth=reply=>predict(lift.position,reply.velocity,-1).landing.z;
  assert.equal(late.shot.fault,null);
  assert.ok(depth(late)>depth(balanced)+1.3);
  assert.ok(late.shot.target.x<balanced.shot.target.x);
});

test('a rushed block clears the tape higher and sits deeper than a prepared touch',()=>{
  const input={...high,kind:'net',target:{x:1.22,z:-.95},position:{x:1.2,y:1.29,z:1.6},player:{x:.92,z:2.14}};
  function block(extra){
    const p={...input.position},{velocity,shot}=playReturn({...input,...extra});
    const landing=predict(p,velocity,-1).landing;
    while(p.z>0){
      const prev={...p};advance(p,velocity,1/120);
      assert.equal(netCollision(prev,p),null);
      if(p.z<=0)return {height:prev.y+(p.y-prev.y)*prev.z/(prev.z-p.z),landing,shot};
    }
  }
  const clean=block({}),late=block({speed:7.4,player:{x:.4,z:2.55},incomingSpeed:17});
  assert.equal(late.shot.fault,null);
  assert.ok(late.height>clean.height+.16&&late.landing.z<clean.landing.z-.6);
});

test('a counter-drive changes lanes and a close cross-court brush stays short without overriding manual aim',()=>{
  const opponent={x:1.88,z:-4.67};
  const drive={position:{x:.75,y:1.52,z:2.56},kind:'drive',opponent};
  assert.ok(naturalReturn(drive).x< -2);
  const angle={...drive,kind:'netcross',position:{x:1.42,y:1.38,z:.6}};
  const low={...angle,position:{...angle.position,y:.81}};
  const tight=naturalReturn(angle);
  assert.ok(tight.x< -2&&tight.z>naturalReturn(low).z+.15);
  const marked={x:1.36,z:-4.52};
  assert.deepEqual(naturalReturn({...drive,target:marked}),marked);
  assert.deepEqual(naturalReturn({...angle,target:marked,auto:true}),marked);
});

test('a disguised clear needs both height and timing, and arrives earlier at the same depth',()=>{
  const hit=extra=>playReturn({...high,kind:'clear',...extra});
  const punch=hit({}),defense=hit({lead:1}),low=hit({position:{...high.position,y:1.7}});
  assert.ok(punch.shot.punch&&!defense.shot.punch&&!low.shot.punch);
  const landing=result=>predict(high.position,result.velocity,-1).landing;
  assert.ok(landing(punch).time<landing(defense).time-.35);
  assert.ok(Math.abs(landing(defense).z-landing(punch).z)<.25);
});

test('a short command at knee height blocks safely while an overhead attack still hits the net',()=>{
  const low={...high,position:{x:.3,y:.83,z:2.56},player:{x:0,z:3.14},velocity:{x:0,y:-2,z:12}};
  assert.equal(chooseReturn({...low,kind:'drop'}),'net');
  assert.equal(chooseReturn({...low,kind:'lift'}),'lift');
  assert.equal(strokeOutcome({...low,kind:'net',target:{x:.3,z:-1.4}}).fault,null);
  assert.equal(strokeOutcome(low).fault,'net');
});

test('an underarm return offers blocks and lifts but cannot generate a cut smash',()=>{
  const choices=new Set();
  for(let i=0;i<150;i++){
    const plan=planOpponentStroke({level:opponentLevel('pro'),position:{x:1.1,y:.94,z:-3.2},
      player:{x:-.3,z:3.6},match:{incoming:'smash'},random:()=>(i+.5)/150});
    choices.add(plan.type);
  }
  assert.ok(choices.has('net')&&choices.has('lift'));
  assert.ok([...choices].every(kind=>['net','netcross','lift','drive'].includes(kind)));
});

test('a credible switch of length costs a first step, but a fault or sloppy touch does not',()=>{
  const memory=new OpponentMemory();
  const place=(type,z,quality=1,fault=null)=>memory.observe({type,target:{x:.4,z},quality,fault,
    position:{x:.4,z:-5.4},level:opponentLevel('pro')});
  place('clear',-6);
  assert.ok(place('drop',-1).wrongStep>0);
  assert.equal(place('drop',-1).wrongStep,0);
  place('clear',-6);
  assert.equal(place('drop',-1,.4).wrongStep,0);
  assert.equal(place('drop',-1,1,'net').wrongStep,0);
});

test('recognize five scoring patterns only after a matching sequence on court',()=>{
  const stroke=(type,x,y,z,tx,tz,hitter='player')=>({hitter,type,position:{x,y,z},target:{x:tx,z:tz},quality:.81});
  const block=stroke('net',.5,1.23,-2.12,.3,1.5,'opponent');
  const kill=stroke('netkill',.3,2.1,.82,-1.9,-3.5);
  const clear=stroke('clear',1,2.66,4.8,-2,-6);
  const smash=stroke('smash',-1.25,2.8,-4.8,.1,4.5,'opponent');
  const cases=[
    ['followKill',stroke('smash',1,2.8,4,1,-5),block,kill],
    ['intercept',stroke('drive',1,1.6,3,1,-4.4),block,kill],
    ['holdDeep',stroke('net',1,1.3,2.8,1,-1.3),block,stroke('push',1,1.7,1.2,-2,-5.8)],
    ['counterDrive',clear,smash,stroke('drive',.7,1.5,3.1,2,-4.6)],
    ['splitCorner',clear,smash,stroke('drop',1.28,2.6,3.8,2,-1.7)]
  ];
  for(const [name,setup,reply,finish] of cases){
    assert.equal(rallyConstruction([setup,reply,finish]),name);
    assert.equal(rallyConstruction([setup,{...reply,fault:'net'},finish]),null);
    assert.equal(rallyConstruction([setup,reply,{...finish,fault:'out'}]),null);
  }
});

test('the point review separates five weak-lift setups even if every winner is a smash',()=>{
  for(const [type,name] of [['net','tightLift'],['netcross','crossLift'],['slicedrop','dropLift'],['drive','flatLift'],['smash','secondAttack']]){
    const match=new MatchTactics();
    match.stroke({hitter:'player',type,quality:.83,position:{x:1.3,z:1.2},target:{x:-2,z:type==='drive'?-5.4:-1.1}});
    match.stroke({hitter:'opponent',type:'lift',pressureStrength:.5,position:{x:-1.75,y:1,z:-1.4},target:{x:1,z:3.75}});
    match.stroke({hitter:'player',type:'smash',quality:.8,position:{x:.75,y:2.8,z:3},target:{x:1.8,z:-4.8}});
    const result=match.finish({playerWon:true,lastHitter:'player'});
    assert.equal(result.construction,name);
    assert.equal(result.method,'smash');
    assert.equal(match.counts.nonSmash,0);
    match.rally[1].target.z=6.1;
    assert.equal(rallyConstruction(match.rally),null);
  }
});

test('both LAN seats report identical contact quality and a mirrored flight, with no serve delay',()=>{
  assert.equal(splitDelay('serve',24),0);
  assert.ok(splitDelay('drive',31)>splitDelay('net',5));
  const serve=seat=>{
    const m=new OnlineMatch(seat);
    for(const p of m.players)p.move=readMovement({assist:true,sprintAssist:true});
    m.swing(seat,readStroke({}));
    m.swing(1-seat,readStroke({kind:'push'}));
    for(let i=0;i<360&&m.rally<2;i++)m.step();
    const snap=m.snapshot();
    assert.equal(snap.rally,2);
    assert.ok(snap.players[1-seat].quality>0&&snap.players[1-seat].quality<=1);
    assert.ok(m.players[seat].readUntil>m.tick);
    return {quality:snap.players[1-seat].quality,velocity:courtView(snap.ball.vel,seat)};
  };
  assert.deepEqual(serve(0),serve(1));
});
