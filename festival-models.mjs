import {sculpt} from './sculpt.mjs';

// Head, upper back and pelvis have separate pivots. Coordinates below are
// relative to the hat band, shoulder blades and sacrum, in metres.
export function makeFestivalOutfit(T,athlete,hat,id){
 const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.64});
 const ink='#24213a',milk='#fff3d6',peach='#ff9161',red='#ed3539',yellow='#ffc128',leaf='#10957c';
 const sides=[-1,1],parts=[],motions=[];
 const V=(...a)=>new T.Vector3(...a);
 const hood=new T.Group();hat.add(hood);hood.position.copy(V(0,1.765,.041).sub(athlete.bind.head));
 const fit=(bone,y,z)=>{
  const g=new T.Group();g.name='Kit · '+id+' · '+bone;
  const joint=athlete.bones?.[bone];
  if(joint){joint.add(g);g.position.copy(V(0,y,z).sub(athlete.bind[bone]));}
  parts.push(g);return g;
 };
 const back=fit('spine03',1.246,-.115),pelvis=fit('root',.967,-.098);
 const form=(parent,label,pos)=>sculpt(T,parent,id+' · '+label,pos,cloth);
 const h=form(hood,'headpiece'),pack=form(back,'pack');
 function eye(shape,x,y,z,r=.021){
  shape.ball(ink,[x,y,z],[r,r*1.18,r*.72]);
  shape.ball('#ffffff',[x-r*.29,y+r*.43,z+r*.60],[r*.29,r*.29,r*.19],undefined,9);
 }
 function cap(paint,rim){
  h.ball(paint,[0,.031,0],[.133,.108,.145],undefined,26);
  h.ball(paint,[0,-.015,-.052],[.121,.106,.094],undefined,22);
  for(const s of sides){
   h.ball(paint,[s*.103,-.054,-.005],[.029,.086,.064]);
   h.ball(rim,[s*.107,-.123,.002],[.023,.027,.034]);
  }
  h.curve(rim,[[-.112,-.035,.044],[-.089,-.006,.099],[0,.002,.142],[.089,-.006,.099],[.112,-.035,.044]],.009);
 }
 function smile(z,y=.03){
  h.curve(ink,[[-.026,y,z],[0,y-.011,z+.004],[.026,y,z]],.0036);
 }
 function tail(colors,radii,curve){
  const t=form(pelvis,'tail');
  for(let i=1;i<curve.length;i++){
   const c=colors[(i-1)%colors.length],p=curve[i],r=radii[i];
   t.rod(c,curve[i-1],p,radii[i-1],r,14);
   t.ball(c,p,[r,r,r],undefined,12);
  }
  const mesh=t.finish();
  motions.push((beat,kick,clock)=>mesh.rotation.set(kick*.22+.07*Math.cos(clock*3),.4*beat+.23*Math.sin(clock*3),beat*.17));
 }
 if(id==='redPanda'){
  const rust='#bf4021',orange='#f87427';
  cap(orange,milk);
  for(const s of sides){
   h.ball(milk,[s*.091,.109,-.018],[.052,.071,.035],[0,0,-s*.58]);
   h.ball('#643333',[s*.093,.113,.004],[.037,.049,.023],[0,0,-s*.58]);
   h.ball(rust,[s*.073,.041,.103],[.052,.041,.026],[0,s*.52,0]);
   h.ball(milk,[s*.087,.036,.105],[.021,.049,.017],[0,s*.45,-s*.68]);
   h.ball(milk,[s*.042,.098,.096],[.025,.012,.012],[0,s*.33,-s*.29]);
   eye(h,s*.053,.062,.133,.014);
   h.ball(milk,[s*.016,.029,.141],[.035,.026,.022]);
   h.curve(rust,[[s*.022,.124,-.057],[s*.033,.08,-.12],[s*.037,.026,-.143]],.009);
  }
  h.ball(ink,[0,.044,.163],[.016,.011,.009]);
  tail([rust,'#f29242'],[.045,.06,.068,.076,.069,.058,.043],[[0,0,0],[.045,-.045,-.088],[.122,-.08,-.161],[.216,-.079,-.208],[.285,-.04,-.239],[.329,.02,-.245],[.354,.08,-.224]]);
 }else if(id==='crab'){
  cap('#ff503b','#ffc17a');
  for(const s of sides){
   h.rod(red,[s*.047,.104,.043],[s*.059,.168,.061],.011);
   h.ball(milk,[s*.059,.168,.061],[.035,.036,.034]);eye(h,s*.06,.169,.09,.017);
   for(let i=0;i<3;i++){
    const z=-.104+i*.06;
    h.curve(red,[[s*.09,.03,z],[s*(.17+.01*i),.04-i*.012,z],[s*(.193+.006*i),-.003-i*.015,z+.01]],.011);
   }
   const p=form(hood,'pincer',[s*.105,.054,.039]);
   p.rod('#bf3239',[0,0,0],[s*.074,.043,0],.014,.019);
   p.ball(red,[s*.085,.065,0],[.046,.041,.034]);
   p.ball('#fe633e',[s*.115,.097,.004],[.024,.053,.029],[0,0,s*.26]);
   p.ball('#ff8f55',[s*.057,.108,0],[.017,.036,.022],[0,0,s*.15]);
   const claw=p.finish();motions.push((beat,kick,t)=>claw.rotation.z=s*(.17*Math.sin(t*4+s)+kick*.42)+beat*.20);
  }
  smile(.142,.065);
  pack.ball(red,[0,0,-.047],[.151,.145,.064]);pack.ball('#ff6642',[0,.009,-.068],[.137,.115,.059]);
  for(const s of sides)for(let i=0;i<3;i++)pack.curve('#b72d32',[[s*.105,.058-i*.049,-.063],[s*.181,.063-i*.055,-.046],[s*.205,.02-i*.051,-.02]],.012);
 }else if(id==='burger'){
  const bun='#f0a238';
  for(const [y,c,w] of [[0,bun,.142],[.026,'#673324',.149],[.050,'#ffb60b',.154],[.064,'#70b635',.149],[.082,red,.144],[.102,'#602e26',.146]]){
   h.ball(c,[0,y,0],[w,.025,w],undefined,26);
  }
  h.box('#ffca34',[0,.048,0],[.247,.009,.246],[0,.65,0]);
  for(let i=0;i<19;i++)h.ball('#8cce49',[.137*Math.sin(i*2.4),.068+.006*Math.sin(i),.137*Math.cos(i*2.4)],[.028,.012,.024],[0,i,0],10);
  h.ball(bun,[0,.123,0],[.146,.072,.145],undefined,30);
  for(let i=0;i<27;i++){
   const a=i*2.4,r=.126*Math.sqrt(i/27);
   h.ball(milk,[Math.sin(a)*r,.123+.072*Math.sqrt(1-(r/.146)**2),Math.cos(a)*r],[.004,.003,.009],[.2,a,0],8);
  }
  pack.cone(red,[0,-.023,-.039],.139,.103,.193,undefined,8);
  pack.ball(yellow,[0,-.022,-.161],[.058,.058,.01]);
  pack.ball(red,[0,-.02,-.171],[.04,.04,.008]);
  const fries=form(back,'fries',[0,.03,-.063]);
  for(let i=-4;i<=4;i++)fries.box(i%2?yellow:'#ffe58e',[i*.026,.082,-.017*Math.cos(i*3)],[.022,.181+.034*Math.cos(i*4),.026],[.11*Math.sin(i),i*.3,-i*.068]);
  const chips=fries.finish();motions.push((beat,kick)=>{chips.position.y=.03+kick*.033;chips.rotation.z=.10*beat});
 }else if(id==='dino'){
  cap(leaf,'#d9ff79');
  const mint='#20c29b',lime='#d7ef52';
  h.ball(mint,[0,.04,.122],[.108,.045,.088]);
  for(const s of sides){
   h.ball(mint,[s*.065,.09,.076],[.043,.049,.046]);eye(h,s*.069,.097,.12,.018);
   h.ball('#155450',[s*.034,.068,.181],[.009,.007,.009]);
   for(let i=0;i<3;i++)h.cone(milk,[s*(.017+.028*i),-.001,.18-i*i*.006],.012,.001,.033);
  }
  for(let i=0;i<5;i++)h.cone(lime,[0,.153-i*i*.011,-.019-i*.034],0,.047,.084,[-i*.37,0,0],5);
  for(let i=0;i<6;i++)pack.cone(lime,[0,.191-.077*i,-.046],.002,.055,.095,[-1.86,0,0],5);
  tail([mint,leaf],[.077,.074,.064,.047,.021,.007],[[0,0,0],[0,-.078,-.115],[0,-.141,-.248],[0,-.178,-.345],[0,-.17,-.435],[0,-.132,-.5]]);
 }else if(id==='ufo'){
  const blue='#6556dd',ice='#60f2fa';
  cap(blue,ice);
  h.ball('#90ff82',[0,.117,0],[.077,.076,.075]);
  for(const s of sides){
   eye(h,s*.03,.148,.063,.017);
   h.rod(ink,[s*.02,.17,0],[s*.045,.217,0],.004);
   h.ball(ice,[s*.045,.217,0],[.014,.014,.014]);
   pack.cone(ink,[s*.067,0,-.049],.048,.057,.241);
   pack.cone(ice,[s*.067,-.109,-.049],.054,.049,.033);
   pack.ball(blue,[s*.067,.117,-.049],[.049,.052,.049]);
   pack.cone('#a6c1e8',[s*.067,-.154,-.049],.043,.061,.055);
  }
  const r=form(hood,'flying saucer',[0,.083,0]);
  r.ball('#a5abed',[0,0,0],[.208,.037,.208],undefined,32);
  r.ring(blue,[0,0,0],.19,.016);
  for(let i=0;i<12;i++)r.ball(i%2?ice:yellow,[.203*Math.sin(i*Math.PI/6),0,.203*Math.cos(i*Math.PI/6)],[.012,.012,.012],undefined,10);
  const ring=r.finish();motions.push((beat,kick,t)=>ring.rotation.set(.08*beat,t*1.8+kick,.11*Math.cos(t*3),'ZXY'));
 }else if(id==='puffer'){
  cap('#ffaf30',milk);
  pack.ball('#ffb12d',[0,0,-.054],[.139,.138,.08]);
  for(let i=0;i<7;i++)pack.rod(milk,[.091*Math.sin(i*2.4),.091*Math.cos(i*2.4),-.09],[.117*Math.sin(i*2.4),.117*Math.cos(i*2.4),-.149],.016,.001);
  for(const s of sides){
   h.ball(milk,[s*.066,.067,.114],[.039,.047,.025]);eye(h,s*.064,.069,.135,.019);
   h.ball(peach,[s*.085,.027,.112],[.026,.012,.013]);
   for(let i=0;i<3;i++){
    const fin=form(back,'fin',[s*.119,.029,-.009]);
    fin.ball(i===1?'#ff7f42':yellow,[s*.069,0,-.015],[.098,.028,.028],[0,0,s*(i-1)*.43]);
    const m=fin.finish();motions.push((beat,kick,t)=>m.rotation.y=s*(.3+.24*Math.sin(t*6)+.28*kick));
   }
  }
  for(let i=0;i<9;i++){
   const a=i*2.4,y=i*.009+.035,x=.118*Math.sin(a),z=-.115*Math.cos(a);
   h.rod(milk,[x*.7,y*.8,z*.7],[x*1.36,y*1.65,z*1.36],.022,.001);
  }
  h.ring('#ff6454',[0,.044,.155],.022,.011,[0,0,0]);
  h.ball(ink,[0,.044,.149],[.014,.013,.009]);
 }else if(id==='ramen'){
  h.cone('#fff3dc',[0,.047,0],.166,.103,.113,undefined,36);
  h.ring(red,[0,.103,0],.161,.008);h.ring(red,[0,.083,0],.155,.004);
  h.cone('#be5621',[0,.106,0],.156,.156,.005,undefined,36);
  for(let i=0;i<7;i++)h.ring('#ffda78',[0,.111+i*.001,0],.141-i*.012,.006,[1.57,.054*Math.sin(i),0]);
  for(let i=0;i<2;i++)h.box('#194236',[-.084+i*.041,.166,-.063],[.075,.131,.008],[-.3,.1,-.22+i*.36]);
  h.ball(milk,[.067,.138,.041],[.057,.068,.023],[-.62,.43,0]);h.ball(yellow,[.076,.146,.059],[.034,.031,.016],[-.62,.43,0]);
  for(const s of sides)h.rod('#9c341d',[.028,.105,-.05],[.146+s*.027,.328,-.106],.004,.008);
  for(let i=0;i<15;i++)h.ring(leaf,[Math.sin(i*2)*.1,.12,.09*Math.cos(i*5)],.011,.003,[1.45,.1*i,0]);
  pack.ball(milk,[0,0,-.057],[.106,.121,.037]);pack.ball(yellow,[0,.006,-.089],[.069,.071,.023]);
 }else if(id==='trafficCone'){
  h.box('#303742',[0,.015,0],[.33,.035,.31],[0,.13,0]);
  h.cone('#ff7426',[0,.166,0],.027,.133,.29,undefined,32);
  for(const [y,r] of [[.11,.104],[.23,.060]])h.cone('#fff7d9',[0,y,0],r-.014,r+.014,.047,undefined,32);
  h.ring('#c53b17',[0,.025,0],.128,.009);
  const sign=form(back,'road sign',[0,.054,-.04]);
  sign.box('#293944',[0,0,0],[.25,.23,.035],[0,0,.12]);
  sign.box('#ffd15e',[0,0,-.02],[.225,.205,.008],[0,0,.12]);
  for(let i=-1;i<=1;i++)sign.box(ink,[i*.06,0,-.028],[.024,.19,.006],[0,0,-.5]);
  const board=sign.finish();motions.push((beat,kick,t)=>board.rotation.z=.07*Math.sin(t*2)+beat*.08+kick*.13);
 }else if(id==='washingMachine'){
  h.box('#bdeff0',[0,.071,-.005],[.278,.211,.248]);
  h.box('#f5ffed',[0,.16,.011],[.282,.052,.252]);
  h.ball('#ffcc63',[.086,.167,.144],[.016,.016,.012]);
  for(let i=0;i<3;i++)h.box('#438699',[-.083+i*.033,.169,.145],[.019,.009,.005]);
  h.cone('#325169',[0,.058,.127],.089,.089,.012,[Math.PI/2,0,0],32);
  h.ring('#e7f7f3',[0,.058,.139],.087,.013,[0,0,0]);
  const drum=form(hood,'spinning drum',[0,.058,.147]);
  drum.ball('#6bc7d5',[0,0,0],[.073,.073,.008],undefined,24);
  for(const s of sides){drum.box(s>0?'#fff8e1':'#ffbf72',[s*.025,s*.027,.009],[.026,.048,.008],[0,0,s*.5]);drum.ball(s>0?'#fff8e1':'#ffbf72',[s*.035,s*.008,.009],[.022,.013,.009]);}
  const washing=drum.finish();motions.push((beat,kick,t)=>washing.rotation.z=t*2.1+kick*.6);
  const glass=new T.Mesh(new T.CircleGeometry(.076,32),new T.MeshPhysicalMaterial({color:'#b1e5ed',transparent:true,opacity:.18,roughness:.15,metalness:.15,depthWrite:false}));
  glass.name='washingMachine · drum glass';glass.position.set(0,.058,.167);hood.add(glass);
  pack.box('#f1f8e7',[0,0,-.048],[.18,.20,.075]);pack.box('#ffcb74',[0,-.006,-.091],[.133,.133,.009]);
  pack.ring('#72b8c2',[0,.115,-.04],.035,.01,[0,0,0]);
 }else if(id==='officeGoose'){
  cap('#f3ecd9','#c2d7d5');
  h.ball(milk,[0,.133,-.026],[.088,.072,.103]);
  h.curve(milk,[[0,.132,.014],[0,.211,.033],[.008,.255,.064]],.037);
  h.ball(milk,[.008,.267,.077],[.058,.047,.06]);
  h.ball('#ffb749',[.01,.256,.137],[.043,.016,.047]);
  for(const s of sides){eye(h,s*.037,.281,.107,.009);h.ball('#fffef2',[s*.071,.143,-.025],[.03,.02,.068],[0,s*.3,s*.2]);}
  const tie=form(back,'loose tie',[0,.17,.30]);
  tie.box('#e56b38',[0,0,0],[.028,.07,.017],[.1,0,.18]);tie.cone('#e56b38',[0,-.065,0],.017,.026,.085,[0,0,.12],4);
  const ribbon=tie.finish();motions.push((beat,kick,t)=>ribbon.rotation.set(.1+beat*.24,.12*Math.sin(t*3),.1+kick*.3));
  const bag=form(pelvis,'briefcase',[.21,-.084,-.04]);
  bag.box('#614536',[0,-.038,0],[.16,.124,.065]);bag.ring('#b68b57',[0,.037,0],.027,.007,[0,0,0]);bag.box('#ddbe76',[0,-.034,.035],[.018,.018,.006]);
  const briefcase=bag.finish();motions.push((beat,kick,t)=>briefcase.rotation.set(beat*.25,.04*Math.sin(t*2),beat*.12));
  pack.box('#48566a',[0,.005,-.027],[.13,.17,.025]);
  pack.box('#fff9e8',[0,.002,-.043],[.107,.139,.006]);
  pack.box('#b9c9ca',[0,.085,-.043],[.052,.025,.016]);
  for(let i=0;i<3;i++)pack.box('#8faaa4',[0,.035-i*.025,-.048],[.074,.004,.004]);
 }else if(id==='cactus'){
  cap('#6ab537','#ffd055');
  for(let i=-3;i<=3;i++)h.curve('#a1db4a',[[i*.031,.005,.141-i*i*.005],[i*.03,.089,.093-i*i*.006],[i*.014,.134,-.006],[i*.033,.041,-.14+i*i*.006]],.005);
  for(const s of sides){
   const arm=form(hood,'sprout',[s*.101,.018,0]);
   arm.curve(leaf,[[0,0,0],[s*.067,.024,0],[s*.076,s===1?.15:.098,0]],.031);
   arm.ball('#fb5392',[s*.076,s===1?.156:.099,0],[.036,.036,.035]);
   for(let i=0;i<3;i++)arm.cone(milk,[s*.108,.046+i*.022,0],0,.006,.02,[0,0,-s*1.5]);
   const stem=arm.finish();motions.push((beat,kick,t)=>stem.rotation.z=.17*beat+s*.21*Math.sin(t*2)+kick*s*.2);
   eye(h,s*.04,.063,.132,.012);
  }
  smile(.143);
  for(let i=0;i<9;i++){
   const a=i*2*Math.PI/9;pack.ball('#ff6393',[.101*Math.sin(a),.101*Math.cos(a),-.04],[.041,.074,.025],[0,0,-a]);
  }
  pack.ball(yellow,[0,0,-.065],[.08,.08,.036]);
 }
 h.finish();
 if(id!=='redPanda')pack.finish();
 return {cloth,parts,update({time=0,run=0,motion=0,swing=0,landing=0,celebration=0}){
  const beat=motion*run+.09*Math.sin(time*2.7);
  const kick=Math.min(1,Math.sin(Math.min(1,swing/.45)*Math.PI)+landing*.6+celebration);
  hood.rotation.z=.031*beat;hood.position.y=1.765-athlete.bind.head.y+.005*kick;
  for(const move of motions)move(beat,kick,time);
 }};
}
