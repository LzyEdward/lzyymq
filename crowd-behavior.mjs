const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function crowdContext({phase='serve',rally=0,score=[0,0],points=11,finished=false,winner=null,net=false}={}){
 const close=Math.max(...score)>=points-2&&Math.abs(score[0]-score[1])<=2;
 return {kind:finished?'celebrate':phase==='point'?rally>=10?'surprise':'applause':phase==='rally'&&net?'net':'watch',
  attention:phase==='rally'?clamp((rally-3)/9,0,1)*.75+(close?.2:0)+(net?.15:0):0,
  winner,close};
}
export function spectatorGesture(index,response,context={}){
 const support=index%3===0?'player':index%3===1?'opponent':null;
 const disappointed=context.winner&&support&&support!==context.winner;
 const sag=disappointed?response*.45:0;
 return {sag,clap:disappointed?.08:context.kind==='surprise'?.35:1,
  wave:disappointed?.06:context.kind==='celebrate'?1.35:context.kind==='surprise'?1.12:1,
  lean:context.kind==='net'?.035+(index%4)*.009:0};
}
