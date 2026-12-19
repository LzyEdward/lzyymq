// The same IDs drive the wardrobe, cloth shaders, and moving attachments.
const collection=[
 ['redPanda','小熊猫加班','🦝','小熊猫的环纹尾巴，转身慢半拍。','FOX','88','#ee602d','#472635','#ffdf98',4],
 ['crab','横着走冠军','🦀','一跑起来，两只大钳子就开始加油。','CRAB','66','#e93939','#282144','#ffc16a',5],
 ['burger','双层加芝士','🍔','双层堡配大薯，跑两步薯条也会跳。','FRIES','02','#ffbd27','#9e2030','#fff4c3',6],
 ['dino','恐龙小短手','🦖','背鳍一路长到尾巴尖，手短拍够长。','REX','03','#14af8b','#0a4850','#dcff7b',7],
 ['ufo','球场外星人','🛸','脑袋上有飞碟，背着双筒推进器。','ORBIT','51','#8062e6','#202450','#48f6ee',5],
 ['puffer','一碰就膨胀','🐡','鼓成一颗球，身后还有一对小鱼鳍。','PUFF','08','#ff922e','#184763','#ffec94',4],
 ['ramen','加面不加练','🍜','溏心蛋、海苔和一筷子没吃完的面。','NOODLE','01','#f9ebcb','#162b47','#e7353a',6],
 ['cactus','全场带刺','🌵','两侧仙人掌会摇摆，背着一朵花。','CACTUS','77','#5fb944','#14564a','#ffd45e',7],
 ['trafficCone','正在施工冠军','🚧','头顶反光路锥，背着施工路牌；今天修的是对手的防线。','SLOW','30','#ff7029','#293740','#fff3bd',5],
 ['washingMachine','全自动洗球机','🫧','透明滚筒里转着袜子，背后还有一盒洗衣液。','RINSE','60','#a3e6e8','#304c71','#ffcf69',6],
 ['officeGoose','下班大白鹅','🪿','领带会飘，公文包会晃，头顶大鹅替你盯紧球。','OFF','18','#f2ddad','#31496d','#ec6a34',4]
];
export const festivalKits=Object.freeze(collection.map(([id,name,emoji,description,lettering,team,shirt,pants,accent,pattern])=>
 Object.freeze({id,name,emoji,description,lettering,team,shirt,pants,accent,pattern,kit:id,accessory:id,requirement:'free'})));
export const festivalKit=id=>festivalKits.find(item=>item.id===id);


// Paint each badge in cloth space once when equipping. No extra draw or
// geometry fighting the shirt as the shoulder blades turn.
export function paintBadge(c,id){
 c.clearRect(0,0,384,384);
 const kit=festivalKit(id);
 if(!kit)return;
 c.save();c.translate(192,192);
 const ink='#132b38',light='#fff5d2',gold='#ffbb21',sides=[-1,1];
 function oval(x,y,w,h,paint,angle=0){
  c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);c.fillStyle=paint;c.fill();
 }
 function stroke(points,paint,width){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
  c.strokeStyle=paint;c.lineWidth=width;c.lineCap=c.lineJoin='round';c.stroke();
 }
 oval(0,0,182,182,light);oval(0,0,171,171,ink);oval(0,0,155,155,kit.pants);
 for(let j=0;j<26;j++)oval(162*Math.cos(j*Math.PI/13),162*Math.sin(j*Math.PI/13),2.8,2.8,light);
 if(id==='redPanda'){
  for(const s of sides)oval(77*s,-69,45,56,light,s*.5);
  oval(0,0,113,91,kit.shirt);
  for(const s of sides){
   oval(s*64,30,55,32,light,-s*.66);oval(s*42,-11,13,18,ink);
   oval(s*40,-52,22,9,light,-s*.32);
  }
  oval(0,41,49,40,light);oval(0,27,21,14,ink);
 }else if(id==='crab'){
  oval(0,23,85,59,'#ff6246');
  for(const s of sides){
   stroke([[54*s,34],[104*s,22],[99*s,-29]],'#ff6246',19);
   oval(98*s,-42,38,41,'#ff6246');oval(91*s,-73,11,25,kit.pants,s*.28);
   oval(32*s,-17,19,24,light);oval(33*s,-21,9,13,ink);
   for(let i=0;i<2;i++)stroke([[s*31,56],[s*(78-12*i),64+i*13],[s*(90-15*i),76+i*21]],'#ff6246',12);
  }
 }else if(id==='burger'){
  oval(0,-32,105,70,gold);stroke([[-107,-13],[107,-13]],kit.pants,25);
  stroke([[-98,5],[-45,20],[25,5],[92,17]],'#a7df4c',15);
  stroke([[-88,40],[88,40]],ink,21);stroke([[-85,77],[85,77]],gold,33);
  for(let i=-2;i<3;i++)oval(i*32,-62+i*i*5,4,10,light,.6);
 }else if(id==='dino'){
  oval(0,39,74,63,kit.accent);oval(0,-70,24,54,kit.accent);
  for(const s of sides)oval(s*74,-41,21,47,kit.accent,.60*s);
  for(const s of sides)oval(s*34,40,9,12,ink);
 }else if(id==='ufo'){
  c.rotate(-.42);oval(0,0,142,45,kit.accent);oval(0,0,114,28,kit.pants);
  oval(0,0,79,79,'#ae90ff');stroke([[-105,18],[-57,32],[47,32],[104,18]],kit.accent,16);
  oval(83,-78,10,10,light);oval(-48,98,7,7,light);
 }else if(id==='puffer'){
  for(let i=0;i<12;i++)oval(Math.cos(i*.524)*95,Math.sin(i*.524)*95,29,8,light,i*.524);
  oval(0,0,96,96,gold);oval(-11,40,71,53,light);
  for(const s of sides)oval(s*44,-31,13,18,ink);
  oval(0,0,34,26,'#ff7044');oval(0,0,18,10,ink);
 }else if(id==='ramen'){
  for(let i=0;i<13;i++)oval(Math.cos(i*.483)*96,Math.sin(i*.483)*96,30,30,light);
  oval(0,0,99,99,light);
  stroke(Array.from({length:96},(_,i)=>[Math.cos(i*.14)*i*.93,Math.sin(i*.14)*i*.93]),'#fb6581',18);
 }else if(id==='trafficCone'){
  c.beginPath();c.moveTo(0,-110);c.lineTo(85,95);c.lineTo(-85,95);c.closePath();c.fillStyle=kit.shirt;c.fill();
  stroke([[-45,0],[45,0]],light,24);stroke([[-65,50],[65,50]],light,24);stroke([[-105,100],[105,100]],ink,20);
 }else if(id==='washingMachine'){
  c.fillStyle='#a3e6e8';c.fillRect(-105,-110,210,220);oval(0,25,78,78,ink);oval(0,25,62,62,'#67bbc8');
  stroke([[-34,3],[12,28],[-12,58]],light,20);oval(64,-78,12,12,gold);
 }else if(id==='officeGoose'){
  oval(0,44,85,56,light);stroke([[15,20],[19,-61]],light,39);oval(29,-70,43,33,light);
  oval(72,-62,34,13,gold);oval(40,-79,7,7,ink);stroke([[2,4],[-8,43],[12,62],[19,18]],kit.accent,14);
 }else if(id==='cactus'){
  stroke([[0,-76],[0,95]],'#83df71',42);
  for(const s of sides)stroke([[0,s*18],[s*67,s*18],[s*67,s*18-60]],'#83df71',32);
  for(let i=0;i<5;i++)oval(46+Math.cos(i*1.256)*23,-75+Math.sin(i*1.256)*23,17,17,'#ff6393');
  oval(46,-75,13,13,gold);
 }
 c.restore();
}
