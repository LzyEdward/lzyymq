const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const short=new Set(['net','netcross','drop','slicedrop']);
const attack=new Set(['smash','slicesmash','netkill']);
export const STRATEGY_NAMES=Object.freeze({rearFront:'压后场再变短',frontBack:'引上网再推身后',backhand:'连续压反手再变线',bodyNet:'追身后跟进封网'});

// Plans last several genuine contacts. Only visible positions and completed
// strokes enter the model, and pressure can suspend a plan for a safe escape.
export class OpponentStrategy {
 constructor(){this.reset();}
 reset(){this.plan=null;this.age=0;this.stage=0;this.completed=0;this.replies=[];}
 read({player={x:0,z:3.8},energy=100,pressure=0,reply=null,profile='balanced',random=Math.random}={}){
  if(reply?.target)this.replies.push({type:reply.type,target:{...reply.target}});
  this.replies=this.replies.slice(-6);
  if(!this.plan||this.age>=4||this.completed>=2){
   const choices=player.z>4.45?['rearFront','frontBack','backhand']:
    player.z<2.7?['frontBack','rearFront','bodyNet']:['backhand','rearFront','frontBack','bodyNet'];
   if(profile==='netpress')choices.push('frontBack','bodyNet');
   if(profile==='attack')choices.push('bodyNet','backhand');
   if(energy<32)choices.push('rearFront','rearFront');
   const recent=this.replies.slice(-3);
   const highReplies=recent.filter(r=>['clear','lift'].includes(r.type)).length;
   const softReplies=recent.filter(r=>short.has(r.type)).length;
   if(highReplies>=2)choices.push('rearFront','backhand');
   if(softReplies>=2)choices.push('frontBack','frontBack');
   const last=this.plan,index=Math.min(choices.length-1,Math.floor(clamp(random(),0,.999999)*choices.length));
   this.plan=choices[index];
   if(this.plan===last&&choices.length>1)this.plan=choices[(index+1)%choices.length];
   this.age=this.stage=this.completed=0;
  }
  return {id:this.plan,stage:this.stage,label:STRATEGY_NAMES[this.plan],safe:pressure>.52,age:this.age};
 }
 record(stroke){
  this.age++;
  if(!stroke||stroke.fault)return;
  const deep=stroke.target?.z>4.75,front=stroke.target?.z<2.35;
  const setup=this.plan==='rearFront'?deep:this.plan==='frontBack'?front:
   this.plan==='backhand'?deep&&stroke.target?.x<-.85:stroke.type==='drive'||stroke.type==='smash';
  const finish=this.plan==='rearFront'?front:this.plan==='frontBack'?deep:
   this.plan==='backhand'?stroke.target?.x>1:front||stroke.type==='netkill';
  if(this.stage===0&&setup)this.stage=1;
  else if(this.stage===1&&finish){this.completed++;this.stage=0;}
 }
}

export function strategyWeight(candidate,plan,player,pressure=0){
 if(!plan||plan.safe||pressure>.52)return 1;
 const deep=candidate.target.z>4.75,front=candidate.target.z<2.35;
 const finish=plan.stage===1;
 let desired=false;
 if(plan.id==='rearFront')desired=finish?front&&short.has(candidate.type):deep;
 if(plan.id==='frontBack')desired=finish?deep&&['push','lift','clear','drive'].includes(candidate.type):front&&short.has(candidate.type);
 if(plan.id==='backhand')desired=finish?candidate.target.x>1.2:candidate.target.x< -1&&deep;
 if(plan.id==='bodyNet')desired=finish?front||candidate.type==='netkill':
  ['drive','smash'].includes(candidate.type)&&Math.abs(candidate.target.x-player.x)<.8;
 // An obvious exposed half-court still takes precedence over the plan.
 const open=player.z<2.55&&deep||player.z>4.8&&front;
 return desired?2.8:open?1.5:attack.has(candidate.type)&&candidate.type==='netkill'?1.3:.72;
}
