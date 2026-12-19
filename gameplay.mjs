// Court-relative movement and forgiving, readable shot-quality rules.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function shapeAxis(value) {
  const magnitude = Math.abs(value);
  if (magnitude <= .14) return 0;
  return Math.sign(value) * Math.min(1, (magnitude - .14) / .86);
}

/** W/S always mean forward/back on court, regardless of where the camera looks. */
export function movementVector({ left = false, right = false, forward = false, back = false, axisX = 0, axisY = 0 } = {}) {
  let x = Number(right) - Number(left) + shapeAxis(axisX);
  let z = Number(forward) - Number(back) + shapeAxis(axisY);
  const length = Math.hypot(x, z);
  const magnitude = Math.min(1, length);
  if (length > 0) { x /= length; z /= length; }
  return { x, z, magnitude, active: length > .1 };
}

// Each stroke has a useful height band. Moving fast into a stretched
// reach costs much more control than a small adjustment under the shuttle.
const HEIGHT_BANDS = {
 clear:[1.82,2.94],drive:[1.36,1.97],drop:[2.14,2.98],smash:[2.80,3.08],
 lift:[.96,1.46],serve:[1.05,1.25],net:[1.22,1.55],netcross:[1.29,1.62],
 push:[1.76,2.14],netkill:[2.03,2.52]
};
function contactRating(q){return q>=.92?'perfect':q>=.73?'clean':q>=.55?'neutral':'scramble';}

export function gradeContact({position,player,kind='clear',side=1,speed=0,jump=0,stamina=100,incomingSpeed=0,bodyLoad=0}) {
 const stroke=kind==='slicesmash'?'smash':kind==='slicedrop'?'drop':kind;
 const [lo,hi]=HEIGHT_BANDS[stroke]||HEIGHT_BANDS.clear;
 const smash=stroke==='smash',overhead=smash||stroke==='clear'||stroke==='drop';
 const touch=stroke==='net'||stroke==='netcross'||stroke==='drop';
 const netTouch=(stroke==='net'||stroke==='netcross')&&position.z*side<2.5;
 const lateral=Math.abs(position.x-player.x),front=(player.z-position.z)*side;
 const distance=Math.hypot(lateral,front),y=position.y-jump*(overhead?.53:1);
 const heightFit=1-clamp((Math.max(lo-y,0)+Math.max(y-hi,0)*.72)/(smash?1.13:1.25),0,1);
 const stretch=clamp((distance-.78)/.68,0,1);
 const wide=clamp((lateral-.54)/.77,0,1);
 const behind=clamp((.14-front)/.58,0,1);
 const running=clamp((speed-1.5)/5.8,0,1);
 const fatigue=clamp((68-stamina)/58,0,1);
 const pace=clamp((incomingSpeed-7.5)/17,0,1);
 const jam=pace*clamp((.41-lateral)/.41,0,1)*clamp((2.1-y)/.6,0,1);
 const balance=clamp(1-running*(.49+.21*stretch)-clamp(bodyLoad,0,1)*.18,.15,1);
 // A controlled lunge can carry momentum into a short racket action. Preserve
 // the penalties for extreme reach, low contact, fatigue and a hard reversal.
 const netControl=netTouch?clamp((1-stretch)*(.55+.45*heightFit),0,1):0;
 const load=(1-heightFit)*(smash?.39:.35)+stretch*.21+wide*.13+behind*.30+
   (1-balance)*(touch?.52-.18*netControl:.43)+fatigue*.18+pace*(stroke==='lift'?.09:netTouch?.11:.16)+jam*.09;
 const quality=clamp(1-load,.12,1);
 const heavy=smash&&quality>=.86&&position.y>=2.55&&front>=.15&&lateral<=.9&&stamina>=20&&balance>=.82;
 const rating=contactRating(quality);
 const reason=smash&&position.y<2.25?'击球点太低':front<-.08?'球落在身后':
   stretch>.64||wide>.72?'距离太远':balance<.75?'移动中失衡':jam>.34?'追身来球 · 压缩挥拍':
   fatigue>.65?'体能不足':y<lo-.25?'低点过渡':y>hi+.36?'触球偏高':pace>.4?'借力挡回':heavy?'高点击球 · 重杀机会':'站位扎实';
 return {quality,rating,heavy,reason,front,lateral,balance,heightFit};
}

/** Choose a playable stroke for the one-button, mouse-only return. */
export function smartStroke({position,player,assisted=true,speed=0,jump=0,stamina=100,aimShort=false}={}) {
 const common={position,player,assisted,speed,jump,stamina};
 if(position.y<.92)return 'lift';
 const net=gradeContact({...common,kind:'net'});
 if(position.y<=1.45&&position.z<player.z-.15&&net.quality>=.50)return 'net';
 const smash=gradeContact({...common,kind:'smash'});
 if(position.y>=2.55&&smash.heavy)return 'smash';
 const drop=gradeContact({...common,kind:'drop'});
 if(position.y>=1.45&&(aimShort||player.z<2.65)&&drop.quality>=.58)return 'drop';
 const drive=gradeContact({...common,kind:'drive'});
 const push=gradeContact({...common,kind:'push'});
 if(position.y>=1.45&&position.y<=2.35&&push.quality>=.56&&player.z<3.15)return 'push';
 if(position.y>=1.25&&position.y<=2.45&&drive.quality>=.56)return 'drive';
 if(position.y<1.48)return 'lift';
 return 'clear';
}

export function strokeOutcome({position,player,kind='clear',target,side=1,speed=0,jump=0,stamina=100,bodyLoad=0,
 assisted=true,qualityBonus=0,attackBonus=0,incomingSpeed=0,pressure=0}){
 const grade=gradeContact({position,player,kind,side,speed,jump,stamina,assisted,incomingSpeed,bodyLoad});
 const smash=['smash','slicesmash'].includes(kind),kill=kind==='netkill';
 const touch=['net','netcross','drop','slicedrop'].includes(kind);
 const cut=['slicesmash','slicedrop','netcross'].includes(kind);
 const width=Math.abs(target.x-position.x);
 const angle=clamp((width-1.35)/2.6,0,1);
 const difficulty=(cut?.07:.035)*angle*(.3+1.7*(1-grade.quality));
 const quality=clamp(grade.quality+qualityBonus-pressure*.21-difficulty,.12,1);
 const heavy=grade.heavy&&quality>=.84;
 const rating=contactRating(quality);
 let fault=null;
 if((smash&&(position.y<1.95||grade.front<-.25))||(kill&&(position.y<1.4||grade.front<-.35)))fault='net';
 else if(((smash||kill)&&grade.lateral>(smash?1.72:1.9))||(quality<.60&&(grade.lateral>1.55||grade.front<-.15)))fault='out';
 // A first reaction at full stretch can leave too little racket behind
 // the cork. Compact blocks and lifts still have a much safer margin.
 else if(touch&&quality<.25&&grade.lateral>.86&&grade.balance<.52&&incomingSpeed>13&&position.y<1.05)fault='net';
 else if(!kill&&quality<.34&&((cut&&position.y<1.08&&angle>.39)||
   (kind==='drop'&&position.y<.74&&grade.balance<.50&&angle>.4)||
   (kind==='push'&&position.y<1.04&&grade.front<.12)))fault='net';
 // When control is lost the shuttle sits up, travels short of the baseline
 // or floats past the tape. Keep a clean contact on the requested line.
 const loss=clamp((.93-quality)/.60,0,1);
 const drift=loss**1.32;
 const intended={...target};
 if(fault==='out')intended.x=(position.x-player.x>=0?1:-1)*(2.92+drift*.6);
 else {
   if(!kill)intended.x*=1-drift*(.23+.15*angle);
   if(touch)intended.z-=side*drift*(.94+angle*.34);
   else if(!kill&&!smash)intended.z+=side*drift*clamp(Math.abs(target.z)-2.85,0,kind==='lift'?2.05:1.72);
   else if(smash)intended.z+=side*drift*.56;
 }
 const speedMps=smash?(heavy?60+quality*17:18+quality*25)*(kind==='slicesmash'?.73:1):kill?18+quality*24:null;
 const attackPressure=smash?clamp((quality-.55)*1.2+(heavy?.18:0)+clamp(attackBonus,0,.35)*.55,0,1):kill?clamp((quality-.55)*.9,0,.35):0;
 const reason=!heavy&&grade.heavy?'调整中 · 控制下压':grade.reason==='站位扎实'&&quality<.73?'被动过渡':grade.reason;
 return {...grade,quality,rating,reason,heavy,target:intended,fault,speedMps,attackPressure,loss};
}

export function targetDistance(landing, target) {
  return Math.hypot(landing.x - target.x, landing.z - target.z);
}

export const SHOT_DEPTHS = Object.freeze({ clear: -5.85, drive: -4.7, drop: -1.15, slicedrop:-1.10, smash: -3.8, slicesmash:-3.5, lift: -5.5, net: -.85, netcross: -.85, push: -5.65, netkill: -1.75, auto: -5.45 });

// A technique supplies a sensible landing only until the player sets a point.
// Cross-court means opposite the *contact lane*, not opposite camera yaw.
export function techniqueTarget({position={x:0,z:3},aim=0,kind='clear',manual=null,opponent=null}={}){
 if(manual)return {...manual};
 const cross=['netcross','slicesmash','slicedrop'].includes(kind);
 const side=Math.abs(position.x)>.3?-Math.sign(position.x):Math.abs(aim)>.2?Math.sign(aim):-1;
 let straight=['net','drop'].includes(kind)&&Math.abs(aim)<.05?position.x*.94/2.45:aim;
 if(kind==='smash'&&Math.abs(aim)<.05){
  const lane=Math.abs(position.x)>.7?Math.sign(position.x):opponent?.x>.14?-1:1;
  const line=lane*2.14;
  // Use the open straight lane, or hit into the hip when the defender covers it.
  const body=(opponent?.x??0)+lane*.34;
  straight=(opponent&&Math.abs(line-opponent.x)<.95?body:line)/2.45;
 }
 const attack=kind==='smash'||kind==='slicesmash';
 const killDepth=-clamp(position.z*1.60/Math.max(.22,(position.y??1.9)-1.60)+.38,1.3,5.85);
 const deep=clamp((position.z-3.35)*.66,0,1.7);
 const powerMargin=kind==='smash'?clamp((position.z-2.9)*.2,0,.55):0;
 const depth=kind==='netkill'?killDepth:attack?SHOT_DEPTHS[kind]-deep-powerMargin:null;
 return shotTarget({aim:cross?side*.90:straight,depth,kind});
}

export function racketPowerBoost(style='control',kind='smash'){
 if(!['smash','slicesmash','netkill'].includes(kind))return 0;
 return ({control:0,attack:8,aero:4})[style]??0;
}

export function shotTarget({ aim = 0, depth = null, kind = 'clear' } = {}) {
  const requestedDepth = Number.isFinite(depth) ? depth : (SHOT_DEPTHS[kind] ?? -5.5);
  return {
    x: clamp(aim * 2.45, -2.48, 2.48),
    z: clamp(requestedDepth, -6.3, -.85),
  };
}

export class Dash {
  constructor() { this.reset(); }
  reset() { this.remaining = 0; this.elapsed = 0; this.cooldown = 0; this.x = 0; this.z = 0; }
  start(x, z, stamina = 100, maxDistance = Infinity) {
    if (this.cooldown > 0 || stamina < 14) return false;
    const length = Math.hypot(x, z);
    if (length < .01) { x = 0; z = -1; }
    else { x /= length; z /= length; }
    this.x = x; this.z = z; this.elapsed = 0; this.remaining = Math.min(.19,maxDistance/8.5); this.cooldown = 1.15;
    return true;
  }
  step(dt,steerX=0,steerZ=0) {
    // The plant commits the first step. Pushing back against the travel
    // direction then brakes the lunge without refunding energy or cooldown.
    if(this.remaining>0 && this.elapsed>=.065 && this.x*steerX+this.z*steerZ<-.55)this.remaining=0;
    const active = Math.min(Math.max(0, dt), this.remaining);
    this.elapsed+=active;
    this.remaining = Math.max(0, this.remaining - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    return { x: this.x * 8.5 * active, z: this.z * 8.5 * active };
  }
}

export const DRILL_TARGETS = Object.freeze([
  Object.freeze({ x: -2.03, z: -5.42, name: '左后场' }),
  Object.freeze({ x: 2.03, z: -5.42, name: '右后场' }),
  Object.freeze({ x: -2.03, z: -1.72, name: '左前场' }),
  Object.freeze({ x: 2.03, z: -1.72, name: '右前场' }),
  Object.freeze({ x: 0, z: -5.55, name: '中路深区' }),
  Object.freeze({ x: 0, z: -1.62, name: '网前中路' }),
]);

export function practiceFeed(index) {
  const feeds = [
    { type: 'clear', x: -2.08, z: 5.68 },
    { type: 'drive', x: 1.88, z: 4.62 },
    { type: 'drop', x: -.82, z: 1.42 },
    { type: 'lift', x: 2.12, z: 6.02 },
    { type: 'clear', x: 1.48, z: 5.94 },
    { type: 'drop', x: 1.15, z: 1.18 },
    { type: 'drive', x: -1.78, z: 4.42 },
    { type: 'lift', x: -2.18, z: 5.92 },
  ];
  return feeds[((index % feeds.length) + feeds.length) % feeds.length];
}
