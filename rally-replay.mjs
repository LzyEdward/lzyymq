const copy=p=>p?{x:p.x,y:p.y??0,z:p.z}:null;
const mix=(a,b,u)=>a&&b?{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u}:a||b;
// A diagnosis uses only observed input and the closest sampled position.
// It is an estimate, since pose and timing can change between frames.
export class ReceiveReview {
 constructor(){this.reset();}
 reset(){this.closest=null;this.pressed=null;this.contact=null;this.planned=null;}
 press(time,kind){this.pressed={time,kind};}
 sample(time,ball,player,jump=0){
  if(ball.z<.38||ball.y<.075)return;
  const front=player.z-ball.z,dx=ball.x-player.x-.16;
  const y=ball.y-jump,crouch=Math.max(0,Math.min(.46,(1.32-y)*.52));
  const gap=Math.hypot(dx,front-.16,y-(1.42-crouch));
  if(!this.closest||gap<this.closest.gap)this.closest={time,position:copy(ball),player:copy(player),gap,front};
 }
 hit(time,quality){this.contact={time,quality};}
 diagnosis(){
  if(this.contact)return null;
  if(!this.pressed)return '没有检测到回球按键';
  if(!this.closest)return '球没有进入可观察的接球区域';
  if(this.closest.front<-.35)return '最近采样点在身后，可能需要更早移动';
  if(this.closest.gap>1.31)return '最近采样点可能超出接球范围';
  return '球进入附近但未触拍，检查出拍时机和移动';
 }
}
export class RallyRecorder {
 constructor(){this.reset();this.last=null;}
 reset(){this.frames=[];this.events=[];this.started=null;this.next=-Infinity;}
 sample(time,{ball,player,opponent,rally=0},force=false){
  if(!Number.isFinite(time)||!force&&time<this.next)return;
  this.started??=time;this.next=time+1/30-.00001;
  this.frames.push({time:time-this.started,ball:copy(ball),player:copy(player),opponent:copy(opponent),rally});
  if(this.frames.length>720)this.frames.shift();
 }
 stroke(time,event){
  this.started??=time;
  this.events.push({...event,time:time-this.started,position:copy(event.position),target:copy(event.target),player:copy(event.player),opponent:copy(event.opponent),planned:copy(event.planned)});
 }
 finish(result={}){
  if(!this.frames.length)return this.last;
  const start=this.frames[0].time;
  this.last={frames:this.frames.map(f=>({...f,time:f.time-start})),events:this.events.filter(e=>e.time>=start).map(e=>({...e,time:e.time-start})),
   result:{...result},duration:this.frames.at(-1).time-start};
  return this.last;
 }
}
export function replayAt(replay,time){
 const frames=replay?.frames;if(!frames?.length)return null;
 const t=Math.max(0,Math.min(time,replay.duration));
 let low=0,high=frames.length-1;
 while(low+1<high){const mid=(low+high)>>1;if(frames[mid].time<=t)low=mid;else high=mid;}
 const a=frames[low],b=frames[high],u=Math.max(0,Math.min(1,(t-a.time)/Math.max(1e-8,b.time-a.time)));
 return {time:t,ball:mix(a.ball,b.ball,u),player:mix(a.player,b.player,u),opponent:mix(a.opponent,b.opponent,u),rally:a.rally,
  event:replay.events.filter(e=>e.time<=t+.001).at(-1)||null};
}

export function createRallyReplay({recorder,onOpen,onClose}){
 const dialog=document.createElement('dialog');dialog.id='rally-replay';dialog.className='rally-replay';
 dialog.setAttribute('aria-labelledby','rally-replay-title');
 dialog.innerHTML=`<header><div><small>记录实际比赛轨迹</small><h2 id="rally-replay-title">关键回合 · 战术回放</h2></div><button type="button" data-replay-close aria-label="关闭战术回放">×</button></header><p class="replay-explanation"></p><canvas width="600" height="740" aria-label="俯视球场，显示双方站位、球的位置和本拍落点"></canvas><div class="replay-controls"><button type="button" data-replay-play>播放</button><select aria-label="回放速度"><option value=".25">0.25×</option><option value=".5" selected>0.5×</option><option value="1">1×</option></select><input type="range" min="0" max="1" step=".005" value="0" aria-label="回放进度"><output></output></div><p class="replay-contact" aria-live="off"></p><ol class="replay-events"></ol><p class="replay-legend">绿点是我方 · 橙点是对手 · 白点是球 · 虚线为出球目标<br>黄圈是低位接球范围的近似投影，黄点为预计触球点，并非实际球拍位置。漏接分析基于采样，仅供参考。<br>单打场地 13.40 × 5.18 米 · 球网高 1.524 米</p>`;
 document.body.append(dialog);
 const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),slider=dialog.querySelector('input'),play=dialog.querySelector('[data-replay-play]');
 const speed=dialog.querySelector('select'),out=dialog.querySelector('output'),list=dialog.querySelector('ol');
 let replay=null,time=0,running=false,raf=0,last=0;
 const X=x=>300+x*45,Z=z=>366+z*45;
 const names={serve:'发球',clear:'高远',drop:'吊球',slicedrop:'劈吊',smash:'杀球',slicesmash:'劈杀',drive:'平抽',lift:'挑球',net:'搓网',netcross:'勾对角',push:'推后场',netkill:'扑球',press:'按下回球',prepare:'准备触球',miss:'漏接分析'};
 function draw(){
  const f=replayAt(replay,time);if(!f)return;
  ctx.fillStyle='#142d31';ctx.fillRect(0,0,600,740);
  ctx.fillStyle='#226866';ctx.fillRect(X(-2.59),Z(-6.7),5.18*45,13.4*45);
  ctx.strokeStyle='#d5e4ce';ctx.lineWidth=2;
  ctx.strokeRect(X(-2.59),Z(-6.7),5.18*45,13.4*45);
  for(const z of [-1.98,1.98]){ctx.beginPath();ctx.moveTo(X(-2.59),Z(z));ctx.lineTo(X(2.59),Z(z));ctx.stroke();}
  for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(X(0),Z(s*1.98));ctx.lineTo(X(0),Z(s*6.7));ctx.stroke();}
  ctx.strokeStyle='#f8f2d0';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(X(-3.05),Z(0));ctx.lineTo(X(3.05),Z(0));ctx.stroke();
  const path=replay.frames.filter(p=>p.time>=time-.65&&p.time<=time);
  ctx.strokeStyle='#f5f4d6aa';ctx.lineWidth=2;ctx.beginPath();path.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](X(p.ball.x),Z(p.ball.z)));ctx.stroke();
  if(f.event?.target&&f.event?.position){
   ctx.setLineDash([7,8]);ctx.strokeStyle='#bcf7be99';ctx.beginPath();ctx.moveTo(X(f.event.position.x),Z(f.event.position.z));ctx.lineTo(X(f.event.target.x),Z(f.event.target.z));ctx.stroke();ctx.setLineDash([]);
  }
  for(const [p,color,label] of [[f.player,'#9aeda2','我方'],[f.opponent,'#ffad80','对手']]){
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(X(p.x),Z(p.z),12,0,Math.PI*2);ctx.fill();
   ctx.font='18px sans-serif';ctx.textAlign='center';ctx.fillText(label,X(p.x),Z(p.z)+31);
  }
  // A court projection of approximate low reach, not animated racket geometry.
  if(f.event?.hitter==='player'&&['press','prepare','miss'].includes(f.event.type)&&f.event.player){
   const p=f.event.player;ctx.setLineDash([4,5]);ctx.lineWidth=2;ctx.strokeStyle='#f6d779';ctx.beginPath();ctx.arc(X(p.x+.16),Z(p.z-.16),1.21*45,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
   if(f.event.planned){ctx.fillStyle='#f6d779';ctx.beginPath();ctx.arc(X(f.event.planned.x),Z(f.event.planned.z),5,0,Math.PI*2);ctx.fill();}
  }
  ctx.fillStyle='#051c2288';ctx.beginPath();ctx.ellipse(X(f.ball.x),Z(f.ball.z),8,4,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fffbe5';ctx.beginPath();ctx.arc(X(f.ball.x),Z(f.ball.z)-Math.min(36,f.ball.y*5),6,0,Math.PI*2);ctx.fill();
  ctx.font='17px sans-serif';ctx.textAlign='left';ctx.fillText('球高 '+f.ball.y.toFixed(2)+' m',22,29);
  const e=f.event;
  dialog.querySelector('.replay-contact').textContent=e?`${e.hitter==='player'?'我方':'对手'} · ${names[e.type]||e.type}${Number.isFinite(e.quality)?' · 球质 '+Math.round(e.quality*100)+'%':''}${e.reason?' · '+e.reason:''}`:'发球准备';
  slider.value=replay.duration?time/replay.duration:0;out.value=time.toFixed(1)+' / '+replay.duration.toFixed(1)+' s';
 }
 function tick(now){if(!dialog.open)return;const dt=last?Math.min(.1,(now-last)/1000):0;last=now;if(running){time=Math.min(replay.duration,time+dt*Number(speed.value));if(time>=replay.duration){running=false;play.textContent='重播';}}draw();raf=requestAnimationFrame(tick);}
 play.onclick=()=>{if(time>=replay.duration)time=0;running=!running;play.textContent=running?'暂停':'播放';};
 slider.oninput=()=>{time=Number(slider.value)*replay.duration;draw();};
 dialog.querySelector('[data-replay-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{cancelAnimationFrame(raf);running=false;onClose?.();});
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 return {dialog,open:()=>{
  replay=recorder.last;if(!replay?.frames.length)return false;
  onOpen?.();time=Math.max(0,replay.duration-6);running=true;last=0;play.textContent='暂停';
  dialog.querySelector('.replay-explanation').textContent=[replay.result.detail,replay.result.tip].filter(Boolean).join('。')||'观察击球点与回位，找到下一拍的空当。';
  list.replaceChildren(...replay.events.slice(-10).map(e=>{const row=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent=`${e.time.toFixed(1)} s · ${e.hitter==='player'?'我方':'对手'}${names[e.type]||e.type}`;button.onclick=()=>{time=e.time;running=false;play.textContent='播放';draw();};row.append(button);return row;}));
  dialog.showModal();draw();raf=requestAnimationFrame(tick);return true;
 }};
}
