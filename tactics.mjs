const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const shortShots=new Set(['drop','slicedrop','net','netcross']);
const attacks=new Set(['smash','slicesmash','netkill']);
export const TACTICAL_LABELS=Object.freeze({pullDrop:'拉后吊前',netPush:'放网推后',change:'左右调动',body:'追身压制',backhand:'压反手',fatigue:'消耗体能',shortAttack:'逼出短球后抢攻',backhandChange:'连续压反手后变线',jamBlock:'追身后封网',flick:'搓网后推底角',cutBack:'拉开后劈吊',counter:'接杀勾对角',reverse:'打回头球',pinNet:'贴网压低回球',followKill:'杀上网封前场',intercept:'平抽压制后截击',holdDeep:'挡直线再推后场',counterDrive:'接杀反抽空当',splitCorner:'压底线后吊直线',tightLift:'搓网逼短再突击',crossLift:'勾对角后抢半场',secondAttack:'连续下压封空当',dropLift:'吊前场逼挑再抢攻',flatLift:'平抽压低后抢攻'});

// Read the flight relative to the defender. A drive only jams the body
// if the line passes through the hip on the way to the deep target.
export function readOpening({type,contact,target,defender,velocity={x:0,z:0},quality=1,speed=0}) {
 if(!contact||!target||!defender||quality<.58)return null;
 const dx=target.x-defender.x,dz=target.z-defender.z;
 const gap=Math.hypot(dx,dz);
 const reverse=gap>1.45 && (velocity.x*dx+velocity.z*dz)/gap < -1.85;
 const fraction=(contact.z-defender.z-.36)/(contact.z-target.z);
 const offset=contact.x+(target.x-contact.x)*fraction-defender.x;
 if(type==='drive'&&speed>19&&fraction>.12&&fraction<.95&&Math.abs(offset)<.43)return 'body';
 if(reverse && (type==='push'||type==='slicesmash'||shortShots.has(type)))return 'reverse';
 if((type==='net'||type==='netcross')&&contact.z<2.25&&contact.y>1&&target.z> -1.05&&gap>1.2)return 'pinNet';
 return null;
}

export function rallyConstruction(rally){
 const last=rally.at(-1),reply=rally.at(-2),setup=rally.at(-3);
 if(last?.hitter!=='player'||last.fault||setup?.hitter!=='player'||setup.fault||reply?.hitter!=='opponent'||reply.fault)return null;
 if(last.quality>=.56&&last.target&&setup.target){
  const atTape=last.position?.z<2.13&&last.position?.y>=1.76;
  if(['smash','slicesmash'].includes(setup.type)&&shortShots.has(reply.type)&&last.type==='netkill'&&atTape)return 'followKill';
  if(['drive','push'].includes(setup.type)&&last.type==='netkill'&&atTape&&reply.position?.y<1.65)return 'intercept';
  if(setup.type==='net'&&setup.position?.z>2.05&&Math.abs(setup.position.x-setup.target.x)<.7&&
    reply.position?.z> -2.2&&last.type==='push'&&last.target.z< -4.9)return 'holdDeep';
  if(attacks.has(reply.type)&&last.type==='drive'&&last.position?.y<1.82&&Math.abs(last.target.x-reply.position?.x)>1.6)return 'counterDrive';
  if(['clear','push'].includes(setup.type)&&setup.target.z< -5.2&&last.type==='drop'&&last.target.z> -2&&
   reply.position?.z< -4.15&&Math.abs(last.target.x-last.position?.x)<.9)return 'splitCorner';
 }
 const shortReply=['clear','lift','push','drive'].includes(reply.type)&&reply.target?.z>0&&reply.target.z<4.45;
 const pressed=(reply.pressureStrength??0)>.3;
 if(shortReply&&pressed&&attacks.has(last.type)&&last.quality>=.73&&last.position?.y>=1.9){
  // Identify the shot that forced a weak lift, even when the same kind
  // of overhead finished the point. Keep the actual winner as the method.
  if(reply.type==='lift'&&reply.position?.y<1.48&&setup.quality>=.55){
   if(setup.type==='net'&&setup.target?.z> -1.45&&reply.position.z> -2.2)return 'tightLift';
   if(setup.type==='netcross'&&setup.position?.x*setup.target?.x<-.75)return 'crossLift';
   if(['drop','slicedrop'].includes(setup.type)&&reply.position.z> -2.45)return 'dropLift';
   if(['drive','push'].includes(setup.type)&&setup.target?.z< -4)return 'flatLift';
   if(attacks.has(setup.type)&&Math.abs(last.target?.x-reply.position.x)>1.5)return 'secondAttack';
  }
  return 'shortAttack';
 }
 const mine=rally.filter(s=>s.hitter==='player'&&!s.fault).slice(-3);
 if(last.quality>=.7&&last.target&&setup.target){
  const front=last.target.z> -2.05,wide=Math.abs(last.target.x)>1.6;
  if(setup.type==='drive'&&setup.pressure?.key==='body'&&reply.position?.y<1.68&&front&&shortShots.has(last.type))return 'jamBlock';
  if(['net','netcross'].includes(setup.type)&&setup.target.z>-1.5&&last.type==='push'&&wide&&last.target.z<-5&&reply.position?.z> -2.65)return 'flick';
  if(['clear','push'].includes(setup.type)&&setup.target.z<-5&&last.type==='slicedrop'&&front&&wide&&last.target.x*setup.target.x< -1.2&&reply.position?.z< -3.8)return 'cutBack';
  if(['smash','slicesmash'].includes(reply.type)&&last.type==='netcross'&&front&&wide&&last.position?.y<1.7)return 'counter';
 }
 if(mine.length===3&&mine.slice(0,2).every(s=>s.target?.x< -1.35&&s.target.z<-3.6)&&last.target?.x>1.35&&(last.pressure?.strength??0)>.3)return 'backhandChange';
 return null;
}

export function pointAdvice({playerWon,lastHitter,last,reply,playerPosition,reason}){
 if(playerWon)return {cause:null,tip:'保持准备，观察对手是否改变回位。'};
 if(lastHitter==='player'&&last?.fault){
  const why=last.contactReason||'出手位置不合适';
  return {cause:why,tip:why.includes('太低')?'低点先挑球或放网，等高点再杀。':why.includes('身后')?'先退到球后，再向前触球。':why.includes('太远')?'先向落点靠近；勉强救球优先高远或挑球。':why.includes('失衡')?'变向后稍稳住身体，再打细腻落点。':'先用智能回球过渡，再争取主动。'};
 }
 if(lastHitter==='player')return {cause:reason||'回球未能过网或出界',tip:'先保证过网；站位稳住后再压边线。'};
 if(reply?.target&&playerPosition){
  const gap=Math.hypot(reply.target.x-playerPosition.x,reply.target.z-playerPosition.z);
  if(reply.target.z<2.3&&playerPosition.z>3.7)return {cause:'网前启动偏晚',tip:'对手在高点准备轻吊时，别一直守在底线。'};
  if(reply.target.z>4.7&&playerPosition.z<2.8)return {cause:'上网后身后被推空',tip:'放网后准备后退，别持续冲向球网。'};
  if(gap>2.3)return {cause:'回位留下空当',tip:'出球后向中间回动，预留反向启动空间。'};
 }
 if(last&&lastHitter==='opponent'&&reply?.type==='netkill'&&(last.quality??1)<.65)
  return {cause:'回球冒高被扑',tip:'低点用 U 挑高脱困，站稳后再用 5 贴网。'};
 if(last&&lastHitter==='opponent'&&attacks.has(reply?.type)&&['clear','lift','push'].includes(last.type)&&last.target?.z> -4.5)
  return {cause:'后场球不到位',tip:'被动时先打直线挑高。等击球点回到身前，再推对角。'};
 if((last?.quality??1)<.65)return {cause:'上一拍勉强回球，主动权丢失',tip:'被动时先打高、打深，争取回位时间。'};
 return {cause:reply?.action?`对手${reply.action}得分`:'这一拍未能接回',tip:'稍早准备击球；来球时按一次左键即可准备回球。'};
}

const defensiveZone=z=>z< -3.9?'back':z> -2.7?'front':'middle';
// Memory contains observed shuttle placements only, never pending controls.
// Repeating a corner shifts the base towards it; changing direction then
// exploits that commitment through ordinary acceleration and travel distance.
export class OpponentMemory {
 constructor(){this.reset();}
 reset(){this.shots=[];this.reads={front:[],middle:[],back:[]};this.coverage={x:0,z:-3.9};this.confidence=0;this.pressure=null;}
 // Learn which reply follows a particular defensive position. A defender
 // caught deep can start covering the net, leaving the rear open to a flick.
 read(position,level){
  const row=this.reads[defensiveZone(position.z)],skill=level?.anticipation??0;
  if(row.length<2||skill<.3)return null;
  const last=row.at(-1),same=row.filter(s=>s.short===last.short);
  if(same.length<2||same.length/row.length<.65)return null;
  const weight=Math.min(1,(same.length-1)*.48)*skill*same.length/row.length;
  const away=same.filter(s=>s.away).length/same.length;
  const x=away>.74&&Math.abs(position.x)>.35?-Math.sign(position.x)*1.85:same.reduce((sum,s)=>sum+s.x,0)/same.length;
  return {x:clamp(x,-1.85,1.85),z:last.short?-1.65:-5.22,weight};
 }
 observe({type,target,position,velocity={x:0,z:0},quality=1,fault=null,energy=100,level,contact=null,launchSpeed=0}){
  const prev=this.shots.at(-1),gap=distance(position,target),q=clamp(quality,0,1);
  const direction={x:target.x-position.x,z:target.z-position.z},speed=Math.hypot(velocity.x,velocity.z);
  const opposing=speed>.5?clamp(-(direction.x*velocity.x+direction.z*velocity.z)/Math.max(.01,gap*speed),0,1):0;
  let key=null;
  if(prev&&prev.target.z<-4.6&&target.z>-2.2&&shortShots.has(type)&&position.z<-3.6)key='pullDrop';
  else if(prev&&prev.target.z>-2.3&&target.z<-4.7&&position.z>-3.3)key='netPush';
  else if(prev&&prev.target.x*target.x<-.8&&Math.abs(target.x-prev.target.x)>2.8&&gap>2.3)key='change';
  else if(['push','drive','smash','slicesmash'].includes(type)&&Math.abs(target.x-position.x)<.55&&gap<2.5)key='body';
  else if(target.x< -1.35&&target.z<-3.6&&gap>1.4)key='backhand';
  else if(energy<38&&gap>2.5)key='fatigue';
  const opening=readOpening({type,contact,target,defender:position,velocity,quality:q,speed:launchSpeed});
  if(opening)key=opening;
  const displacement=clamp((gap-1.2)/4.2,0,1);
  const jam=opening==='body'?clamp((launchSpeed-19)/12,0,1)*.36:0;
  const strength=fault?0:q*clamp(displacement*.55+opposing*.22+(key?.22:0)+jam,0,1);
  this.pressure={key,strength,gap,opposing,type,quality:q,target:{...target},fault};
  if(!fault&&q>.55&&type!=='serve'){
   const row=this.reads[defensiveZone(position.z)];
   row.push({x:target.x,short:target.z>-2.3,away:position.x*target.x<-.40});
   if(row.length>5)row.shift();
   this.shots.push({type,target:{...target}});this.shots=this.shots.slice(-8);
   const recent=this.shots.slice(-3),same=recent.length>=2&&recent.every(s=>distance(s.target,target)<1.55);
   this.confidence=same?clamp(this.confidence+.22,0,.85):this.confidence*.45;
   this.coverage.x=clamp(target.x*.34*this.confidence,-.68,.68);
   this.coverage.z=clamp(-3.9+(target.z+3.9)*.30*this.confidence,-4.55,-3.25);
  }
  const susceptibility=1-(level?.anticipation??.4)*.68;
  // An early split in the wrong direction costs a braking step. Repeated
  // placements are read earlier. This changes travel time, never the score.
  const disguise=opening==='reverse'?.088:type==='slicedrop'?.065:opening==='pinNet'?.04:0;
  // Delay the first step only when a change of pace contradicts the last
  // shot or the defender's movement. Repeats lose this advantage.
  const wrongFoot=opening==='reverse'||key==='pullDrop'||key==='netPush'||
    (type==='netcross'&&Math.abs(position.x-target.x)>2.5)||
    (opening==='pinNet'&&prev?.target.z< -4.5);
  const touch=shortShots.has(type);
  const wrongStep=!fault&&wrongFoot?clamp((q-.57)/.31,0,1)*(1-this.confidence)*
    (touch?.155:.078)*clamp((gap-1.6)/2.3,0,1):0;
  return {...this.pressure,wrongStep,delay:strength*susceptibility*.18+(fault?0:disguise*q*(1-this.confidence)*(.55+susceptibility*.45)),speedFactor:1-strength*susceptibility*.11,qualityPenalty:strength*susceptibility*.24};
 }
 pattern(){
  const recent=this.shots.slice(-4);
  if(recent.length<4)return null;
  if(recent.filter(s=>shortShots.has(s.type)&&s.target.z>-2.4).length>=3)return 'front';
  if(recent.filter(s=>attacks.has(s.type)).length>=3)return 'attack';
  if(recent.filter(s=>s.target.z<-4.7).length>=3)return 'rear';
  return null;
 }
 base(base,level){
  const pattern=this.pattern(),anticipation=level?.anticipation??.4;
  const depth=(pattern==='front'?.52:pattern==='rear'?-.42:pattern==='attack'?-.27:0)*anticipation;
  const amount=.45+(level?.anticipation??.4)*.55;
  return {x:clamp(base.x+this.coverage.x*amount,-1.05,1.05),z:clamp(base.z+(this.coverage.z+3.9)*amount+depth,-4.85,-2.45)};
 }
}

export function movementEnergyRate({speed=0,sprinting=false,staminaSkill=1,resting=false}={}){
 const skill=clamp(staminaSkill,.4,1.6);
 if(resting)return 12*(.75+skill*.25);
 const effort=Math.max(0,speed-1.2);
 return (effort<.3?6.5:1.7-effort*.95-(sprinting?7:0))*(1.2-.2*skill);
}

// Initial displacement creates a race. A defender who wins that race earns
// their normal technique back; do not keep penalising an early, settled catch.
export function contactPressure({initial=0,distance=0,reach=1,height=2,speed=0,energy=100,chased=0}={}){
 const stretch=clamp((distance/Math.max(.1,reach)-.35)/.65,0,1);
 const low=clamp((1.5-height)/1.2,0,1),rushing=clamp((speed-2.5)/5,0,1);
 const fatigue=clamp((38-energy)/38,0,1);
 const lunge=clamp((chased-1.45)/2.4,0,1)*low*(.22+.54*clamp(speed/4.4,0,1));
 return clamp(initial*(.08+stretch*.48+low*.55+rushing*.40+fatigue*.22)+lunge,0,1);
}

export function directionalTarget({position,kind,mode='natural',natural,opponent}){
 if(mode==='open')return {x:opponent.x>.25?-2.08:opponent.x<-.25?2.08:position.x>.1?-2.08:2.08,z:natural.z};
 const lane=Math.abs(position.x)>.42?Math.sign(position.x):1;
 if(mode==='straight')return {x:lane*1.96,z:natural.z};
 if(mode==='cross')return {x:-lane*2.08,z:natural.z};
 return {...natural};
}

export const MATCH_OBJECTIVES=Object.freeze([
 {key:'nonSmash',name:'巧打得分',description:'不使用杀球或扑杀，靠落点和调动赢下 3 分',goal:3},
 {key:'combination',name:'调动大师',description:'拉后吊前、放网推后或左右调动赢下 2 分',goal:2},
 {key:'variety',name:'球路万花筒',description:'一场里用 4 种不同球路得分',goal:4},
]);

const strokeNames={clear:'高远球',smash:'杀球',slicesmash:'劈杀',netkill:'网前扑杀',drop:'吊球',slicedrop:'劈吊',netcross:'勾对角',net:'网前搓球',push:'推后场',drive:'平抽',lift:'挑球'};
export function matchHighlight(points){
 let best=null,weight=-1;
 for(const p of points){
  if(!p.scoreBefore)continue;
  const critical=Math.max(...p.scoreBefore)>=(p.goal||11)-2&&Math.abs(p.scoreBefore[0]-p.scoreBefore[1])<=1;
  const value=(p.playerWon?80:0)+(p.construction?45:0)+(strokeNames[p.method]?20:0)+(critical?26:0)+Math.min(17,p.rallyLength||0);
  if(value>=weight){best=p;weight=value;}
 }
 if(!best)return '';
 const [a,b]=best.scoreBefore,when=a===b?a+' 平时':a+' 比 '+b+' 时';
 if(!best.playerWon)return when+(best.rallyLength>1?'，你与对手周旋到第 '+best.rallyLength+' 拍。':'，对手拿下这一分。');
 const action=best.construction==='shortAttack'?'逼出短球，随后'+(strokeNames[best.method]||'抢攻')+'得分':best.construction==='backhandChange'?'压住反手后变线得分':TACTICAL_LABELS[best.construction]?TACTICAL_LABELS[best.construction]+'得分':best.forced?'用'+(strokeNames[best.shot]||'落点')+'逼出回球失误':strokeNames[best.method]?'用'+strokeNames[best.method]+'拿下这一分':'拿下这一分';
 return when+'，你'+action+'。';
}
export class MatchTactics {
 constructor(){this.reset();}
 reset(){this.points=[];this.methods={};this.counts={nonSmash:0,combination:0,variety:0};this.rally=[];this.lastResult=null;}
 newRally(){this.rally=[];}
 stroke(event){
  this.rally.push({...event,target:event.target?{...event.target}:null});
  if(this.rally.length>40)this.rally.shift();
 }
 finish({playerWon,lastHitter,reason='落地',opponentEnergy=100,playerPosition=null}){
  const mine=this.rally.filter(s=>s.hitter==='player'),last=mine.at(-1);
  const pressure=last?.pressure,valid=last&&!last.fault&&last.type!=='serve';
  const reply=this.rally.at(-1);
  const construction=rallyConstruction(this.rally);
  const forced=valid&&lastHitter==='opponent'&&(reply?.pressureStrength??pressure?.strength??0)>.30;
  let method='opponentError',label='对手失误',detail=reason;
  if(playerWon&&valid&&(lastHitter==='player'||forced)){
   method=last.type;
   label=forced?'逼迫失误':shortShots.has(last.type)?'网前制胜':attacks.has(last.type)?'进攻制胜':'落点制胜';
   detail=construction?TACTICAL_LABELS[construction]:pressure?.key&&pressure.strength>.28?TACTICAL_LABELS[pressure.key]:opponentEnergy<30?'持续调动耗尽对手体能':forced?'压出被动回球':shortShots.has(last.type)?'短球落入网前空当':'击中防守空当';
   this.methods[method]=(this.methods[method]||0)+1;
   if(!attacks.has(last.type))this.counts.nonSmash++;
   if(construction||['pullDrop','netPush','change'].includes(pressure?.key)&&pressure.strength>.28)this.counts.combination++;
   this.counts.variety=Object.keys(this.methods).length;
  }else if(!playerWon){method='lost';label=last?.fault&&lastHitter==='player'?'我方击球失误':'对手得分';}
  const before=this.points.length?this.points.at(-1).completed:[];
  const completed=MATCH_OBJECTIVES.filter(o=>this.counts[o.key]>=o.goal).map(o=>o.key);
  const unlocked=completed.filter(key=>!before.includes(key));
  const advice=pointAdvice({playerWon,lastHitter,last,reply,playerPosition,reason});
  if(!playerWon&&advice.cause)detail=advice.cause;
  const scoring=!playerWon?'lost':forced&&valid?'forced':lastHitter==='player'&&(valid||!last)?'winner':'unforced';
  const result={playerWon,scoring,method,label,detail,tip:advice.tip,construction,forced,completed,unlocked,shot:last?.type||null};
  this.points.push(result);if(this.points.length>120)this.points.shift();this.lastResult=result;return result;
 }
}
