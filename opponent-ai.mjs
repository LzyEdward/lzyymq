import {advance} from './physics.mjs';
import {netAttackZone} from './controls.mjs';
import {matchIntent,characterWeight} from './match-mind.mjs';
import {strategyWeight} from './rally-strategy.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// Rushed or low contacts lose some pace even when the player selected a
// smash. Existing shot choice, body balance and physical flight remain in use.
export function opponentSmashSpeed({power,type,heavy,energy=100,pressure=0,height=2.8}){
 const fatigue=1-.07*(1-clamp(energy/100,0,1));
 const position=1-.09*clamp((2.6-height)/1.15,0,1);
 const rush=1-.09*clamp(pressure,0,1);
 return power*(type==='slicesmash'?.73:1)*(heavy?1:.79)*fatigue*position*rush;
}

export function peakLinDan(level, opponentId){
 if(opponentId!=='linDan'||level.tier!==10)return level;
 return {...level,name:'巅峰林丹',peak:true,speed:level.speed*1.23,acceleration:level.acceleration*1.34,
  reaction:level.reaction*.50,reach:level.reach*1.09,anticipation:Math.min(.999,level.anticipation+.07),
  accuracy:Math.min(.998,level.accuracy+.025),power:Math.min(110,level.power*1.08),stamina:level.stamina*1.24};
}

export function peakLinZhiyuan(level,opponentId){
 if(opponentId!=='linZhiyuan')return peakLinDan(level,opponentId);
 return {...level,name:'巅峰林致远',boss:true,peak:true,tier:11,rating:5000,
  speed:12,acceleration:72,reaction:.018,reach:2.85,
  anticipation:.9999,accuracy:.99999,attack:.9999,power:110,netSkill:.99999,stamina:1.85};
}

export function peakMickey(level,opponentId){
 if(opponentId!=='mysteriousMickey')return level;
 return {...level,name:'神秘米老鼠',boss:true,peak:true,tier:11,rating:5000,
  mickeyBoss:true,speed:12.2,acceleration:65,reaction:.016,reach:2.72,
  anticipation:.9999,accuracy:.9998,attack:.999,power:110,netSkill:.999,stamina:1.62};
}

export function opponentFacingPlayer(shotAngle,playerAngle,limit=.42){
 const offset=Math.atan2(Math.sin(shotAngle-playerAngle),Math.cos(shotAngle-playerAngle));
 return playerAngle+clamp(offset,-limit,limit);
}

// Weaknesses are deliberately expressed as readable tactical lanes.  They
// are stable for a match, but the caller can reduce them after the opponent
// has seen the same pattern repeatedly.  This gives the player something to
// discover and exploit instead of a hidden random miss roll.
const STYLE_WEAKNESS = Object.freeze({
 allround:{backhand:1.12,rear:.94,net:1.08,body:.90,recovery:1.02},
 linDan08:{backhand:.82,rear:.72,net:.94,body:.88,recovery:.78},
 leeChongWei:{backhand:.88,rear:.90,net:.72,body:.86,recovery:.68},
 chenLong:{backhand:.90,rear:.82,net:.78,body:.84,recovery:.72},
 taufik:{backhand:.86,rear:.95,net:.62,body:.92,recovery:.88},
});

export function opponentWeaknessProfile({level,style='allround',profile='balanced'}={}){
 const tier=clamp(Number(level?.tier)||1,1,10);
 const base=level?.mickeyBoss ? .58 : level?.boss ? 0.009 : clamp(.52-(tier-1)*.038,.16,.52), factor=STYLE_WEAKNESS[style]||STYLE_WEAKNESS.allround;
 const technique={backhand:1-(level?.accuracy??.7)*.26,rear:1-(level?.anticipation??.4)*.22,net:1-(level?.netSkill??.4)*.28,body:1-(level?.anticipation??.4)*.25,recovery:1-(level?.anticipation??.4)*.30};
 const styleRisk=profile==='attack'?{net:1.16,recovery:1.16,rear:.9}:profile==='defend'?{net:.86,rear:1.14,body:1.12}:{};
 return Object.fromEntries(Object.entries(factor).map(([key,mult])=>[key,clamp(base*mult*technique[key]*(styleRisk[key]||1),level?.boss ? 0.001 : 0.045,.58)]));
}

export function opponentWeaknessKey({position={x:0,y:1.5,z:-3},shot='clear'}={}){
 if (position.z>-2.35 || ['net','netcross','netkill','drop','slicedrop'].includes(shot)) return 'net';
 if (position.z<-5.05) return 'rear';
 if (Math.abs(position.x)<.52 || ['drive','push'].includes(shot)) return 'body';
 return position.x<0?'backhand':'recovery';
}

export function opponentReceiveBase({serverX=.45,high=false}={}){
 return {x:-Math.sign(serverX||1)*.75,z:high?-4.4:-2.4};
}
// Choose a playable point along the descent. A defender covering the back
// half can wait for a drive instead of chasing its first crossing near the net.
// At shoulder height leave space for a defensive swing. For an overhead,
// get under the cork with the racket shoulder slightly behind it.
export function opponentStance(point,level=null){
 // Prediction snapshots normally include height, but a compact caller may
 // only provide the court coordinates. Keep the stance finite so a partial
 // snapshot never silently freezes the receiver's footwork.
 const height=Number.isFinite(point?.y)?point.y:1.75;
 const overhead=clamp((height-1.85)/.65,0,1);
 const lowSetback=level?Math.min(.61,level.reach*(.61+level.netSkill*.17)*.82):.61;
 return {x:clamp(point.x+.13,-3.1,3.1),z:clamp(point.z-lowSetback+overhead*(lowSetback-.26),-7.05,-.7)};
}
export function defensiveIntercept(origin,velocity,feet,level,pace=1,reaction=level.reaction*.50,energy=100,
  movement={}) {
 const p={...origin},v={...velocity},dt=1/120;
 const fast=Math.hypot(v.x,v.z)>25 && v.y<0;
 const preferredHeight=fast?1.12+level.anticipation*.28:1.63+level.anticipation*1.20+
   (level.tier>=4?.24*(1-level.anticipation):0)+(level.peak?.09:0);
 // Predict through the split with real incoming momentum. A lateral drive
 // can pass the nominal intercept before the defender has even turned.
 const moveLevel={...level,speed:level.speed*(movement.speedFactor||1)};
 let position={x:feet.x,z:feet.z},speed=movement.velocity||{x:0,z:0};
 const wait=Math.max(0,Math.floor(reaction/dt));
 for(let i=0;i<wait;i++){
  const step=opponentFootwork({position,velocity:speed,target:movement.splitTarget||feet,level:moveLevel,energy,waiting:true},dt);
  position=step.position;speed=step.velocity;
 }
 let best=null,bestCost=Infinity;
 for(let i=1;i<=480;i++){
  advance(p,v,dt*pace);
  if(p.y<.34)break;
  if(i<=wait||i%2||p.z>-.55||p.z<-6.8)continue;
  const sitter=level.tier>=4&&netAttackZone({x:p.x,y:p.y,z:-p.z});
  if(!sitter&&(v.y>1||p.y>(fast?2.25:preferredHeight+.14)))continue;
  const stance=opponentStance(p,level);
  let at=position,vel=speed;
  // Sample the same acceleration and braking laws as live play. Two-tick
  // steps are enough here; the real contact still uses the swept cork.
  for(let n=i-wait;n>0;n-=2){
   const step=opponentFootwork({position:at,velocity:vel,target:stance,level:moveLevel,energy},Math.min(n,2)*dt);
   at=step.position;vel=step.velocity;
   if(Math.hypot(vel.x,vel.z)<.01&&Math.hypot(at.x-stance.x,at.z-stance.z)<.04)break;
  }
  const time=i*dt,front=p.z-at.z,across=p.x-at.x+.16,low=clamp((1.32-p.y)*.52,0,.46);
  const height=p.y-1.42+low-(p.y>2.38&&time>.31?.30:0);
  const extension=Math.hypot(across,front-.16,height);
  const shortfall=Math.max(0,extension-1.12,-front-.08,Math.hypot(p.x-at.x,front)-level.reach*(p.y<1.5?.61+level.netSkill*.17:1));
  const distance=Math.hypot(stance.x-at.x,stance.z-at.z);
  const cost=shortfall*6+distance*.52+Math.abs(p.y-preferredHeight)*(.28+level.anticipation*.56)+time*.19+Math.hypot(vel.x,vel.z)*.022-(sitter?.65*level.anticipation:0);
  if(cost<bestCost){bestCost=cost;best={...p,time};}
 }
 return best;
}
export function opponentContactWindow({ball,position,level,training=false}){
 const distance=Math.hypot(ball.x-position.x,ball.z-position.z),reach=training?1.25:level.reach;
 const lowReach=ball.y<1.5?reach*(.61+level.netSkill*.17):reach;
 return distance<lowReach&&ball.z-position.z>-.18&&ball.z<-.55&&ball.y>(.3)&&ball.y<(training?2.55:level.rating>=1350?3.05:2.6);
}

// Readable singles short serve: mostly central, with only modest lane
// variation so a receiver can set their feet and choose a return.
export function opponentServeTarget({level,serverSide=-1,random=Math.random}={}){
 const tier=clamp(Math.round(level?.tier||1),1,10),progress=(tier-1)/9;
 const r=()=>clamp(random(),0,.999999);
 const width=r()<.78 ? .15+r()*(.22+progress*.10) : .36+r()*(.18+progress*.08);
 const x=-Math.sign(serverSide||-1)*width;
 const z=3.55-progress*.08+(r()-.5)*.24;
 return {x:clamp(x,-.62,.62),z:clamp(z,3.32,3.72)};
}

// Probability of imperfect reception after a real string contact. The caller
// can turn that into a loose block or a weak lift, never a phantom miss.
export function opponentReceiveMissChance({level,shot='clear',position,distance,reach,energy=100,weaknesses=null,weaknessKey=null,adaptation=0,attackPressure=0,incomingSpeed=0,footSpeed=0,chased=0}){
 const ratio=distance/Math.max(.1,reach);
 const stretch=clamp((ratio-.58)/.48,0,1);
 const netShot=['drop','slicedrop','net','netcross'].includes(shot)&&position.z>-3.8;
 const low=clamp((1.15-position.y)/.95,0,1);
 const fatigue=1-clamp(energy/100,0,1);
 // Beginners should visibly struggle with tight net play. Scale the base
 // error by their technical level, then add a meaningful penalty for a
 // short, low ball; elite players still occasionally misjudge a brush shot.
 const routine=clamp((position.y-1.05)/.9,0,1)*(1-stretch);
 let chance=(.018+(1-level.accuracy)*.23)*(1-routine*.65);
 chance+=stretch*(.04+.12*(1-level.anticipation));
 if(netShot)chance+=(.035+.29*(1-level.netSkill))*(.72+low*.45)*(1-.45*level.netSkill**2);
 chance+=fatigue*.075;
 // A receiver still braking after covering the court has less control.
 // A high clear gives time to settle, but changing ends and taking a tight
 // ball on the run can force a miss even against a skilled receiver.
 const braking=clamp((footSpeed-.8)/4.1,0,1);
 const travel=clamp((chased-.6)/2.6,0,1);
 chance+=travel*(.06+braking*.22+low*.045)*(1-.58*level.anticipation**2);
 const lane=weaknessKey||opponentWeaknessKey({position,shot});
 const weakness=Number(weaknesses?.[lane])||0;
 // A discovered weakness matters, while repeated identical attacks let the
 // opponent partially close it.  Adaptation is supplied per lane by game.js.
 chance+=weakness*(.08+.18*clamp(stretch+.35*low,0,1))*(1-clamp(adaptation,0,.82));
 // A steep, fast, well-positioned attack creates a real defensive problem.
 // The pressure is bounded so low contact or a poor line never becomes a free point.
 const attack=clamp(Number(attackPressure)||0,0,1);
 chance+=attack*(.042+.18*clamp(level.reaction/.56,0,1))*(.72+clamp(incomingSpeed/80,0,1)*.28);
 if(level.mickeyBoss)chance=Math.max(chance,.11);
 const settled=clamp((level.tier-6)/4,0,1)*(1-braking*.65)*(1-stretch*.55);
 return clamp(chance*(level.mickeyBoss ? 1 : level.boss ? 0.008 : level.peak ? 0.47 : 1-.65*settled),0,.72);
}

// Low grades can mishit under pressure and fall short on clears more often.
export function opponentStrokeExecution({level,type,target,quality=1,energy=100,pressure=0,height=1.5,random=Math.random}){
 const fatigue=1-clamp(energy/100,0,1);
 const netShot=['drop','slicedrop','net','netcross','lift'].includes(type);
 const faultChance=clamp((1-level.accuracy)*.095+Math.max(0,.76-quality)**2*.26+fatigue*.035+(netShot?(1-level.netSkill)*.022:0),0,.18)*(level.mickeyBoss ? .85 : level.boss ? 0.004 : level.peak ? 0.42 : 1);
 if(random()<faultChance){
  const fault=random()<.55?'net':'out';
  return {target:{...target,x:fault==='out'?Math.sign(target.x||1)*3.35:target.x},fault};
 }
 const imprecision=1-level.accuracy;
 const xError=(random()*2-1)*imprecision*.80;
 const zError=(random()*2-1)*imprecision*.87;
 const shortfall=['clear','lift'].includes(type)?imprecision*2.48+clamp(pressure,0,1)*(1-level.accuracy*.6)*1.12:0;
 let depth=target.z+zError-shortfall,up;
 if(type==='lift'){
  const low=clamp((1.52-height)/1.15,0,1);
  const late=low*clamp(pressure*1.65+.36*low-.12,0,1);
  const undercut=clamp(late*(1.48-level.netSkill*.61)+imprecision*.17,0,1);
  // At a low contact the shared shot model has already shortened the
  // lift. Only apply the remaining loss of depth from this late scoop.
  const remaining=clamp((target.z-2.8)/2.4,0,1);
  depth=Math.max(1.4,depth-undercut*2.15*remaining);
  up=18-undercut*(10+random()*2.5);
 }
 // A rushed block or brush needs extra clearance. Balanced net returns
 // stay tight, particularly for players with good control at the tape.
 const low=clamp((1.53-height)/1.10,0,1);
 const late=type==='net'||type==='netcross'
  ?clamp((pressure*1.25+low*.68+(1-quality)*.42-.32)*(1.22-.72*level.netSkill),0,1):0;
 return {target:{x:target.x+xError,z:depth},fault:null,up,late};
}

// All choices use observed court positions, never the player's pending input.
const attackingStrokes=new Set(['smash','slicesmash','netkill']);
const flightTimes={smash:.47,slicesmash:.56,netkill:.33,drive:.58,push:.65,net:.72,netcross:.79,drop:.87,slicedrop:.95,clear:1.55,lift:1.55};

function attackOpening(candidate, contact, receiver){
 const dx=candidate.target.x-receiver.x,dz=candidate.target.z-receiver.z;
 const range=Math.hypot(contact.x-candidate.target.x,contact.z-candidate.target.z);
 const flight=flightTimes[candidate.type]+(range-7)*.047;
 const chase=Math.hypot(dx,dz)-(candidate.target.z<2.5?.50:.76);
 const attack=attackingStrokes.has(candidate.type)? .32 : 0;
 return clamp(chase-Math.max(.15,flight-.14)*4.9,-3,4)+attack;
}

export function planOpponentStroke({level,position,player,playerVelocity={x:0,z:0},energy=100,profile='balanced',tactic='balanced',history=[],pressure=0,match={},random=Math.random}){
 const intent=matchIntent({...match,profile,energy});
 const net=position.z>-2.6,low=position.y<.83,skill=level.netSkill,tier=level.tier;
 const anticipatedX=clamp(player.x+playerVelocity.x*(.12+level.anticipation*.24),-2.4,2.4);
 const anticipatedZ=clamp(player.z+playerVelocity.z*(.12+level.anticipation*.24),1.2,6.15);
 const precision=clamp((tier-5)/5,0,1)*level.accuracy;
 const peak=level.peak?clamp(.68+energy*.0032,.68,1):0;
 const boss=level.boss?1:0;
 const edge=2.03+.32*precision+.08*peak;
 const openX=anticipatedX>.2?-edge:anticipatedX<-.2?edge:(random()<.5?-1:1)*(edge-.13);
 const straight=clamp(position.x*.9,-2.12,2.12),cross=position.x>.1?-1.98:position.x<-.1?1.98:openX;
 // Lead the player's run instead of aiming at a stale snapshot. This creates
 // useful pressure on a player who is sprinting across the court.
 const bodyX=clamp(anticipatedX*.62+playerVelocity.x*.2,-1.35,1.35);
 const candidates=[];
 const add=(type,x,z,weight,action,extra={})=>candidates.push({type,target:{x,z},weight,action,...extra});
 // A defender leaning into their recovery exposes the lane they just left.
 // Only commit to a hold-and-flick when there is time to disguise it.
 const reversing=precision>0&&Math.abs(playerVelocity.x)>2.25&&pressure<.36;
 const behind=-Math.sign(playerVelocity.x)*edge;
 if(reversing&&net&&position.y>1.16){
  add('push',behind,5.98,3.4+skill*2.7,'停顿推身后');
 }
 if(!net&&tier>=7&&position.y>2.34&&pressure<.45){
  const front=anticipatedZ<3.7;
  if(front||playerVelocity.z< -1.4)
   add('clear',reversing?behind:openX,6.14,front?6:2.6,'平高压底线',{up:10.2});
  if(reversing)add('smash',behind,4.8,5.8,'反向点杀',{pace:.76});
  if(Math.abs(player.x)<1.35&&position.z>-5.3){
   const hip=clamp(anticipatedX+(anticipatedX>0?-.31:.31),-1.85,1.85);
   add('smash',hip,4.6,2.2+level.attack*2.1,'追身半杀',{pace:.70});
  }
  if(anticipatedZ>3.45&&position.z<=-3.1)
   add('drop',straight,1.85,2+2.2*skill,'快吊直线');
 }
 if(net){
  add('lift',openX,5.9,low?14:1.7,'挑后场');
  if(!low){
   // A late contact or a stretched approach needs more margin over the tape.
   const margin=clamp((1.48-position.y)/.65,0,1)*.40+clamp(pressure,0,1)*.44;
   if(tier>=3&&position.y>1.05&&pressure<.48){
    // Lift over a closing racket with a flatter arc. The straight line
    // arrives earlier than the diagonal high lift and is easier to control.
    const line=Math.abs(position.x)>.6?Math.sign(position.x)*edge:openX;
    const guarded=player.z<3.3||position.z< -1.35;
    add('lift',line,6.28,(anticipatedZ<3.45?3.1:1.1)+skill,'停顿挑直线',{up:guarded?12.6:position.y>1.25?8.2:10.4});
   }
   add('net',straight,1.04+(1-skill)*.65+margin,1.25+skill*2.1,'正手放网');
   if(tier>=3){add('netcross',cross,1.25+(1-skill)*.72+margin,1.1+skill*3.5,'勾对角');add('net',straight,.78+(1-skill)*.72+margin,.85+skill*3.0,'搓网');}
   if(position.y>1.2){add('push',openX,5.05+precision*.95,1.0+skill*1.6,'推后场');add('push',bodyX,4.65,.35+skill*1.25,'推追身');}
   if(position.y>(peak?1.78:1.84)&&tier>=3){add('netkill',openX,peak?2.95:2.0,1.7+level.attack*5+peak*6,'扑球');if(tier>=6)add('netkill',cross,1.2,.35+skill*2.2,'反手封网');}
  if(tier>=7&&position.y>1.70){
   add('drive',openX,anticipatedZ<4.45?6.20:3.65,1.9+precision*3.6+peak*5.5,'抢点快抽');
  }
  if(peak&&position.y>=1.18&&anticipatedZ<4.05){
   add('push',openX,6.38,3.2+peak*17,'封网推底线');
  }
  if(tier>=8&&position.y>=1.22&&anticipatedZ>3.55){
   add('netcross',openX,1.02+(1-skill)*.38+pressure*.65,1.1+precision*3.8,'抢网放对角');
  }
  }
 }else{
  add('clear',openX,5.8,3.0-level.attack*.72,'高远拉开');
  add('clear',straight,6.0,1.05,'直线高远');
  add('clear',cross,5.35,.3+skill*.55,'斜线高远');
  add('drop',straight,1.1+(1-skill)*.7,.9+skill*1.65,'直线吊球');
  if(tier>=3){add('slicedrop',cross,1.10,.65+skill*1.55,'劈吊对角');if(tier>=6)add('slicedrop',openX,1.4,.3+skill,'滑板吊斜线');}
  if(position.y>2.4&&tier>=4)add('slicesmash',cross,3.35,.45+level.attack*2.5,'劈杀斜线');
  if(intent.signature?.straightAttack&&position.y>2.25&&tier>=4)add('smash',straight,3.8,.75+level.attack*2.2,'直线点杀');
  if(position.y>2.25){add('smash',openX,anticipatedZ>4.8?3.0:4.8,.4+level.attack*4.5,'杀空当');add('smash',bodyX,anticipatedZ>4.8?3.35:4.8,.3+level.attack*2.2,'追身点杀');}
  if(position.y>1&&position.y<2.65){add('drive',openX,4.5,.6+level.attack*1.8,'平抽压制');if(tier>=4)add('drive',bodyX,3.35,.4+skill*1.4,'突击追身');}
  if(tier>=7&&position.y>1.35&&position.y<=2.65&&anticipatedZ<3.8){
   add('drive',openX,6.07,1.4+precision*3.2,'快抽身后');
  }
  if(tier>=7&&position.y<1.45)add('lift',openX,6.03,2.2+pressure*5,'挑至底线');
 }
 // Taking a smash low is often a block or a counter-drive. A high lift
 // remains available when the receiver arrives late or takes it below tape.
 if(match.jammed&&match.incoming==='drive'){
  add('net',straight,1.28+pressure*.80,10+6*pressure,'追身挡网');
  add('lift',openX,5.48,3+4*pressure,'侧身挑高');
 }
 const incomingAttack=['smash','slicesmash','netkill'].includes(match.incoming);
 if(incomingAttack&&tier>=5&&position.y>.65&&pressure<.64+peak*.14){
  const covered=anticipatedZ>3.7;
  add('net',openX,1.15+(1-skill)*.65,(covered?3.8:1.1)*skill*(1+peak*.9),'挡杀变线');
  if(position.y>1.03)add('drive',openX,anticipatedZ<3.7?5.3:3.5,(1.0+level.anticipation*3.3)*(1-pressure),'反抽空当');
 }
 // A return taken below the shoulder in midcourt is a block, lift or
 // counter-drive. A low, stretched defender cannot manufacture a cut smash.
 if(!net&&position.y<1.72){
  if(!candidates.some(c=>c.type==='lift'))add('lift',openX,5.83,3.2+pressure*6,'解围挑高');
  add('net',straight,1.56+pressure*.61,2.7+pressure*2.6,'借力挡直线');
  if(position.y>.84&&tier>=4)add('netcross',cross,1.65+pressure*.64,1.4+skill,'卸力挡对角');
 }
 if(!net&&position.y>2.46&&tier>=4&&pressure<.36){
  // A half smash into the straight channel leaves time to follow the block.
  const lane=Math.abs(straight)>.7?Math.sign(straight):Math.sign(openX);
  add('smash',lane*1.83,4.65,1.35+level.attack,'直线半杀跟进',{pace:.63});
  if(anticipatedZ>3.4)add('drop',openX,1.62,1.5+skill,'收力吊空当');
 }
 if(net&&position.y>1.57&&position.y<2.18&&tier>=5&&pressure<.42){
  // Punch past a receiver stepping into the front, rather than lifting
  // straight to their overhead contact every time.
  add('drive',openX,5.94,1.9+skill*3.1,'平抽穿越');
 }
 if(net&&position.y>=1.57&&position.y<1.95&&tier>=4&&pressure<.46){
  add('push',openX,6.15,1.5+skill*2.6,'抢早推底角');
 }
 const last=history.at(-1),same=history.slice(-2);
 for(const candidate of candidates){
  if(!net&&position.y<1.72&&['clear','drop','slicedrop'].includes(candidate.type)){
   candidate.weight=0;continue;
  }
  // A flat full smash must be deep enough for the actual contact height.
  // Preserve angle and vary the pace when the striker is behind the baseline.
  if(precision&&['smash','slicesmash'].includes(candidate.type)){
   const depth=clamp((-position.z*1.61)/(position.y-1.59)+.14,2.15,6.16);
   candidate.target.z=Math.max(candidate.target.z,depth);
  }
  const distance=Math.hypot(candidate.target.x-anticipatedX,candidate.target.z-anticipatedZ);
  candidate.weight*=.8+distance*.17*level.anticipation;
  const openLane=Math.abs(candidate.target.x-anticipatedX)>1.55;
  const short=anticipatedZ>4.45&&candidate.target.z<2.3;
  const deep=anticipatedZ<3.25&&candidate.target.z>4.7;
  if(pressure<.45&&(short||deep||openLane)){
   candidate.weight*=1+level.anticipation**2*(short||deep?1.35:.72);
  }
  if(anticipatedZ>4.9&&candidate.target.z<2.2)candidate.weight*=1+skill*1.1;
  if(player.z<2.5&&candidate.target.z>4.7)candidate.weight*=1+level.anticipation*1.4;
  // Do not merely change the shot name: remember recent landing lanes too.
  // A same-lane repeat is still possible when it is the only sensible reply
  // (for example, a low defensive net contact), but otherwise gets downweighted.
  const repeatedLane=history.slice(-2).some(previous=>previous.target&&Math.hypot(previous.target.x-candidate.target.x,previous.target.z-candidate.target.z)<1.15);
  const winningLane=peak&&anticipatedZ<3.75&&candidate.target.z>5.7&&['push','drive'].includes(candidate.type);
  if(candidate.action===last?.action)candidate.weight*=winningLane?.76:.42;
  if(repeatedLane)candidate.weight*=winningLane?.82:.56;
  if(same.length===2&&same.every(p=>p.type===candidate.type)&&candidates.some(p=>p.type!==candidate.type))candidate.weight*=winningLane?.68:.12;
  candidate.weight*=characterWeight(candidate,{intent,pressure,position,player:{x:anticipatedX,z:anticipatedZ},last,level});
  candidate.weight*=strategyWeight(candidate,match.plan,{x:anticipatedX,z:anticipatedZ},pressure);
  if(tactic==='power'&&['smash','netkill','drive'].includes(candidate.type))candidate.weight*=1.62;
  if(tactic==='angle'&&['slicesmash','slicedrop','netcross','drop','net'].includes(candidate.type)&&Math.abs(candidate.target.x-position.x)>1.1)candidate.weight*=1.8;
  if(tactic==='rally'&&['clear','drive'].includes(candidate.type))candidate.weight*=1.28;
  if(tactic==='touch'&&['net','drop','push'].includes(candidate.type))candidate.weight*=1.58;
  const attacking=['smash','slicesmash','netkill'].includes(candidate.type);
  if(attacking&&pressure<.3&&position.y>(net?1.95:2.3)){
   candidate.weight*=1+level.anticipation*level.attack*(net?2.6:2.1);
  }
  if(energy<28&&['smash','slicesmash'].includes(candidate.type))candidate.weight*=.25;
  // Build a point over successive strokes: clear to the back then change
  // pace, or show the net then push behind a player who has committed.
  if(last?.target?.z>4.8&&anticipatedZ>3.9&&candidate.target.z<2.2)candidate.weight*=1.35+level.anticipation*.8;
  if(last?.target?.z<2.3&&anticipatedZ<3.6&&candidate.target.z>4.8)candidate.weight*=1.35+level.anticipation*.8;
  if(precision&&pressure<.57){
   const opening=attackOpening(candidate,position,{x:anticipatedX,z:anticipatedZ});
   const soft=['net','netcross','drop','slicedrop'].includes(candidate.type);
   const punish=soft&&anticipatedZ>3.8 ? .35 : 0;
   const preciseAttack=peak&&attackingStrokes.has(candidate.type)&&position.y>2.5 ? .65*peak : 0;
   const bossAttack=boss&&attackingStrokes.has(candidate.type)&&position.y>2.2 ? .65 : 0;
   // Bound the advantage of the largest opening. An exponential of the
   // raw distances otherwise makes near-identical net replies inevitable.
   const bias=(opening+punish+preciseAttack+bossAttack)*precision*(1.38+peak*.72+boss*.6)*(1-pressure);
   candidate.weight*=Math.exp(clamp(bias,-2.6,2.4));
   if(candidate.action==='追身半杀'&&Math.abs(playerVelocity.x)<1)candidate.weight*=2;
   if(reversing&&candidate.target.x*playerVelocity.x< -2.5)candidate.weight*=1.42;
   if(last?.type==='smash'&&candidate.type==='smash'&&last.action===candidate.action)candidate.weight*=.45;
  }
  if(match.jammed&&attackingStrokes.has(candidate.type))candidate.weight*=.12;
  if(net&&position.y<1.53&&candidate.type==='push'){
   // From below the tape this line would sit up for an immediate kill.
   // Take more height on the lift instead of feeding an easy put-away.
   candidate.weight=0;continue;
  }
  if(net&&position.y>1.54&&position.y<1.93&&candidate.type==='push'&&anticipatedZ<3.45)candidate.weight*=1+skill*1.8;
  if(net&&position.y<1.28&&candidate.type==='lift')candidate.weight*=1.65;
  if(net&&position.y>1.67&&pressure<.4&&candidate.type==='drive')candidate.weight*=2.4;
  if(net&&position.y>1.8&&pressure<.4&&candidate.type==='drive'&&anticipatedZ>3.3){
   // A flat counter to the short side beats the waiting receiver's
   // interception point sooner than a drive all the way to the baseline.
   candidate.target.z=clamp(anticipatedZ+.5,3.5,5.12);
  }
  if(net&&position.y>1.54&&position.y<2.32&&candidate.type==='lift')candidate.weight*=.36;
  if(net&&position.y>=1.74&&pressure<.38&&['net','netcross'].includes(candidate.type))candidate.weight*=.35;
  if(net&&position.y>1.68&&candidate.type==='push'&&pressure<.36)candidate.weight*=1.8;
  if(net&&candidate.type==='netcross'){
   // Don't try to turn a hard, late block across the court with no angle.
   const tight=position.y<1.3||pressure>.27||incomingAttack;
   if(tight)candidate.weight*=.20;
  }
  if(net&&position.y>1.45&&pressure<.28&&candidate.type==='lift'&&candidate.up<10)candidate.weight*=1.4;
  if(net&&position.y<1.53&&candidate.type==='lift'&&anticipatedZ<3.25)candidate.weight*=1.65;
  if(candidate.type==='netkill'){
   // Keep the attack steep while leaving space over the net tape.
   const minimum=-position.z*1.63/Math.max(.10,position.y-1.63);
   if(minimum>6.25){candidate.weight=0;continue;}
   candidate.target.z=clamp(Math.max(candidate.target.z,minimum+.28),1.55,6.37);
   if(pressure<.42)candidate.weight*=1.7;
  }
  if(incomingAttack&&['net','netcross'].includes(candidate.type)&&position.y<1.55)candidate.weight*=1.8;
  if(!net&&position.y>2.35&&candidate.type==='smash'&&position.z<-4.8)candidate.weight*=.50;
  if(!net&&position.y>2.35&&candidate.type==='smash'&&Math.abs(player.x-candidate.target.x)<.75)candidate.weight*=.42;
  // Step into a weak midcourt reply, but reset with depth from the back.
  if(!net&&position.y>2.25&&position.z> -4.3&&pressure<.32&&attacking)candidate.weight*=1.55;
  if(!net&&position.z< -4.7&&position.y>2.1&&candidate.type==='clear')candidate.weight*=1+2.4*skill;
  if(!net&&position.y<1.45&&candidate.type==='drive')candidate.weight*=.16;
  if(pressure>.38+peak*.12+boss*.17){
   if(attackingStrokes.has(candidate.type))candidate.weight*=.12;
   if(['lift','clear'].includes(candidate.type))candidate.weight*=1+pressure*3.2;
   if(['net','netcross'].includes(candidate.type)&&position.y<1.1)candidate.weight*=.4;
  }
 }
 const total=candidates.reduce((sum,c)=>sum+c.weight,0);let pick=clamp(random(),0,.999999)*total;
 let selected=candidates.at(-1);for(const c of candidates){if(!c.weight)continue;pick-=c.weight;if(pick<=0){selected=c;break;}}
 const action=pressure>.38&&['lift','clear'].includes(selected.type)?`被动${selected.type==='lift'?'挑球':'过渡高球'}`:selected.action;
 return {...selected,action,character:intent.character,intent:intent.phase,target:{...selected.target},backhand:position.x<-.25,spin:selected.action==='搓网'?skill:0};
}

// Keep a true short serve at the T or outside lane. A deeper flick punishes
// a receiver who has moved up before the shuttle leaves the opponent's racket.
export function opponentServePlan({level,serverSide,receiver,random=Math.random}){
 if(level.tier<=5)return {target:opponentServeTarget({level,serverSide,random}),up:6};
 const skill=clamp((level.tier-5)/5,0,1)*level.accuracy;
 const side=-Math.sign(serverSide||-1),lane=random();
 if(lane<skill*(receiver.z<3.55?.62:level.peak?.32:.18)){
  return {target:{x:side*(1.45+random()*.7),z:5.72+random()*.50},up:9.2};
 }
 const width=lane>.72?1.35+random()*.65:.25+random()*.4;
 return {target:{x:side*width,z:2.08+random()*.22},up:3.6+random()*.48};
}

export function opponentDriveSpeed(level, height, pressure){
 if(level.tier<=5||height<=1.4)return undefined;
 return (24+level.power*(level.peak?.22:.16))*clamp((height-1.2)/.74,.34,1)*(1-pressure*.27);
}

export function recoveryBase({lastContact,lastTarget,level,pattern}){
 const netShot=lastTarget&&lastTarget.z<2.3,fromNet=lastContact&&lastContact.z>-2.7;
 const readiness=clamp((level.tier-5)/5,0,1)*level.anticipation;
 const depth=pattern==='attack'?-.55*readiness:0;
 const forward=netShot ? readiness*(fromNet?.02:.56) : 0;
 return {x:clamp((lastTarget?.x||0)*.17*level.anticipation,-.65,.65),z:(netShot&&fromNet?-3.28+level.anticipation*.38:netShot?-3.65:-3.9-level.attack*.15)+depth+forward};
}

// Cover the faster straight smash after lifting. Keep the other lane
// open to a cut or a hold, particularly after a short lift.
export function coverStraightAttack(base,target,level){
 const skill=level.anticipation;
 const depth=clamp((target.z-3.1)/3,0,1);
 const lane=clamp(target.x*.22,-.48,.48);
 return {x:base.x+(lane-base.x)*skill,z:base.z+(-3.02-depth*.68-base.z)*skill};
}

function opponentTopSpeed(level, energy){
 const highTier=clamp((level.tier-5)/5,0,1);
 const cap=level.boss?Infinity:level.peak?8.35:6.45+1.40*highTier;
 return Math.min(cap,level.speed*(1.18+.14*highTier))*(.68+.32*clamp(energy/100,0,1));
}

function opponentAcceleration(level){
 const skill=clamp((level.tier-2)/8,0,1);
 return level.boss?level.acceleration*1.45:Math.min(level.peak?89:76,level.acceleration*(1.22+1.21*skill));
}

export function opponentFootwork({position,velocity,target,level,energy=100,waiting=false},dt){
 const dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);
 // A visible split-step anticipation replaces the old statue-like reaction
 // pause. Level still controls how soon the opponent commits and how fast.
 const reversing=velocity.x*dx+velocity.z*dz<0;
 const braking=reversing?.68+.50*level.anticipation:1;
 const settling=waiting&&Math.hypot(velocity.x,velocity.z)>1;
 const acceleration=waiting&&!settling?level.acceleration*.35:opponentAcceleration(level)*braking;
 const top=waiting?Math.min(.8,level.speed*.16):opponentTopSpeed(level,energy);
 const desired=Math.min(top,Math.sqrt(Math.max(0,distance-.035)*acceleration*1.65));
 const wanted={x:distance>.035?dx/distance*desired:0,z:distance>.035?dz/distance*desired:0};
 const dvx=wanted.x-velocity.x,dvz=wanted.z-velocity.z,delta=Math.hypot(dvx,dvz),factor=delta?Math.min(1,acceleration*dt/delta):0;
 const next={x:velocity.x+dvx*factor,z:velocity.z+dvz*factor};
 const mode=waiting?'split':Math.abs(dx)>.65&&dz<-.55?'crossover':target.z>-2.4&&dz>.18?'net-approach':Math.abs(dx)>.4?'chasse':distance<.3?'ready':'recover';
 return {velocity:next,position:{x:clamp(position.x+next.x*dt,-3.2,3.2),z:clamp(position.z+next.z*dt,-7.1,-.65)},mode};
}
