(()=>{
'use strict';
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
const W=960,H=600, pigments=[
 {name:'AMBER',color:'#e7ad55',glow:'#ffd18b'},
 {name:'JADE',color:'#67c58a',glow:'#a5f2b8'},
 {name:'CYAN',color:'#62c7ce',glow:'#a5f4f0'},
 {name:'VIOLET',color:'#a78be0',glow:'#d5baff'}
];
const stages=[
 {name:'LEVEL 01 · GUIDED FLOW',desc:'A calm section of the vine network. Learn to tune one vessel and release the gate at the matching level.',targets:[{node:0,pig:0,level:65}],nodes:[{name:'Vine A',x:250,y:275,level:40,flow:1.2,pig:0}],sentry:false,eyes:false},
 {name:'LEVEL 02 · SENTINEL NETWORK',desc:'Three linked vessels. Sentries patrol the walkway and camouflage eyes sweep between stations. Keep adjustments measured, and move when an eye fixes on your node.',targets:[{node:0,pig:1,level:58},{node:1,pig:2,level:76},{node:2,pig:3,level:44}],nodes:[{name:'Vine A',x:185,y:270,level:34,flow:1.4,pig:1},{name:'Vine B',x:480,y:245,level:48,flow:1.1,pig:2},{name:'Vine C',x:775,y:275,level:62,flow:1.3,pig:3}],sentry:true,eyes:true}
];
let level=0,nodes=[],targetIndex=0,selected=0,noise=0,gameState='intro',last=0,time=0,sentryX=480,eyeTimer=0,eyeNode=-1,eyeAlert=0,eyeCooldown=2.5,score=0,sound=false,particles=[];
function resetStage(idx){
 level=idx;const st=stages[level];nodes=st.nodes.map(n=>({...n,phase:Math.random()*6}));targetIndex=0;selected=0;noise=0;time=0;sentryX=480;eyeTimer=0;eyeNode=-1;eyeAlert=0;eyeCooldown=3.5;score=0;gameState='playing';
 $('intro').style.display='none';
 $('end').style.display='none';
 $('levelTag').textContent=st.name;$('instruction').textContent=st.desc;
 $('fieldNotes').textContent=level===0?'Keep the flow gentle. The level indicator changes continuously; the target band is shown beside the gate.':'Noise builds when you change settings. Let it settle before the sentry hears you. When a predator eye locks onto your station, switch nodes before its gaze completes.';
 $('end').style.display='none';updateHud();draw();
}
function currentTarget(){return stages[level].targets[targetIndex]||null}
function addNoise(amount){noise=Math.min(100,noise+amount);if(sound&&amount>0){try{const ac=new (window.AudioContext||window.webkitAudioContext)(),o=ac.createOscillator(),g=ac.createGain();o.connect(g);g.connect(ac.destination);o.frequency.value=160+amount*18;g.gain.value=.025;o.start();o.stop(ac.currentTime+.055);o.onended=()=>ac.close()}catch(e){}}}
function changeFlow(delta){if(gameState!=='playing')return;const n=nodes[selected];n.flow=Math.max(-2.8,Math.min(3.5,n.flow+delta));addNoise(7);updateHud()}
function changePigment(delta){if(gameState!=='playing')return;nodes[selected].pig=(nodes[selected].pig+delta+4)%4;addNoise(9);updateHud()}
function chooseNode(i){if(gameState!=='playing'||!nodes[i])return;selected=i;updateHud()}
function openGate(){
 if(gameState!=='playing')return;
 const n=nodes[selected],t=currentTarget();
 if(!t){return}
 if(t.node!==selected){addNoise(5);$('fieldNotes').textContent='Wrong station. Follow the glowing vine connection to the required node.';return}
 const pigmentOK=n.pig===t.pig,levelOK=Math.abs(n.level-t.level)<=5;
 if(pigmentOK&&levelOK){
  score+=1000;particles.push({x:480,y:170,life:1.3,text:'GATE ALIGNED'});targetIndex++;
  if(targetIndex>=stages[level].targets.length){finish(true);return}
  $('fieldNotes').textContent='Gate released. Follow the next chromatic vine to its vessel.';
  addNoise(3);
 }else{
  addNoise(18);
  $('fieldNotes').textContent=!pigmentOK?'Pigment mismatch. Shift the vessel to the gate colour.':'Level mismatch. Adjust flow until the liquid sits inside the target band.';
 }
 updateHud();draw();
}
function finish(win){
 gameState=win?'won':'lost';$('end').style.display='flex';
 if(win){$('endEyebrow').textContent='Simulation cleared';$('endTitle').textContent=level===0?'Starter route mastered':'Network synchronized';$('endText').textContent=level===0?'You matched the pigment and vessel level. The deeper chromatic jungle is now open.':'All three clepsydra nodes released their gates. You crossed the sentry route without being caught.';$('endBtn').textContent=level===0?'ENTER LEVEL 02':'PLAY AGAIN';}
 else{$('endEyebrow').textContent='Signal detected';$('endTitle').textContent='The sentry has awakened';$('endText').textContent='Your adjustment noise crossed the sentry threshold. Restart and make smaller, more deliberate changes.';$('endBtn').textContent='RETRY LEVEL';}
}
function updateHud(){
 const n=nodes[selected],t=currentTarget();
 $('nodeStat').textContent=n?n.name:'—';$('levelStat').textContent=n?Math.round(n.level)+'%':'—';
 $('targetStat').textContent=t?pigments[t.pig].name+' · '+t.level+'%':'COMPLETE';
 $('noiseStat').textContent=Math.round(noise)+'%';
 $('noiseStat').style.color=noise>65?'#ee8b72':'#e9f0e8';
 $('gateBtn').disabled=gameState!=='playing';
}
function drawBackground(){
 const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#10281d');g.addColorStop(.52,'#0a1b15');g.addColorStop(1,'#08120f');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 // Layered jungle foliage silhouettes.
 for(let layer=0;layer<3;layer++){ctx.globalAlpha=.22+layer*.12;for(let i=0;i<18;i++){let x=(i*79+layer*31)%W,y=35+(i*47+layer*53)%430,r=35+((i*17)%42);ctx.fillStyle=['#1b4931','#245238','#326344'][layer];ctx.beginPath();ctx.ellipse(x,y,r*.72,r,Math.sin(i)*.4,0,Math.PI*2);ctx.fill()}}ctx.globalAlpha=1;
 // Hanging vines and luminous leaves.
 for(let i=0;i<15;i++){let x=i*71+12;ctx.strokeStyle='rgba(93,157,93,.45)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x-30,110,x+35,150,x+Math.sin(i)*40,260);ctx.stroke();ctx.fillStyle='rgba(112,178,104,.5)';ctx.beginPath();ctx.ellipse(x+Math.sin(i)*24,130+(i%4)*25,8,19,.7,0,Math.PI*2);ctx.fill()}
 // Central walkway.
 ctx.fillStyle='#26352d';ctx.beginPath();ctx.moveTo(0,390);ctx.lineTo(960,390);ctx.lineTo(960,520);ctx.lineTo(0,520);ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(180,194,160,.16)';ctx.lineWidth=2;for(let i=0;i<12;i++){ctx.beginPath();ctx.moveTo(i*90,390);ctx.lineTo(i*90-20,520);ctx.stroke()}
 ctx.fillStyle='#35483a';ctx.fillRect(0,385,960,8);
 // Distant mist.
 const mist=ctx.createLinearGradient(0,270,0,430);mist.addColorStop(0,'rgba(125,175,127,0)');mist.addColorStop(1,'rgba(125,175,127,.12)');ctx.fillStyle=mist;ctx.fillRect(0,250,960,190);
}
function drawNode(n,i){
 const target=currentTarget(),isTarget=target&&target.node===i,sel=i===selected;
 // Vine network cable.
 ctx.strokeStyle=sel?'#b9d48a':'#567b56';ctx.lineWidth=sel?5:3;ctx.beginPath();ctx.moveTo(n.x,385);ctx.bezierCurveTo(n.x-25,340,n.x+28,330,n.x,300);ctx.stroke();
 // Vessel housing.
 ctx.save();ctx.translate(n.x,n.y);
 ctx.fillStyle='#101b17';ctx.strokeStyle=sel?'#d5c28d':'#789078';ctx.lineWidth=sel?3:2;
 ctx.beginPath();ctx.roundRect(-48,-62,96,128,17);ctx.fill();ctx.stroke();
 // Glass vessel.
 ctx.fillStyle='rgba(180,210,183,.08)';ctx.strokeStyle='rgba(199,220,190,.42)';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(-29,-43,58,88,9);ctx.fill();ctx.stroke();
 const p=pigments[n.pig],top=34-(n.level/100)*72;
 ctx.save();ctx.beginPath();ctx.roundRect(-27,-41,54,84,7);ctx.clip();
 const liquid=ctx.createLinearGradient(0,top,0,44);liquid.addColorStop(0,p.glow);liquid.addColorStop(1,p.color);ctx.fillStyle=liquid;ctx.fillRect(-27,top,54,50);
 ctx.globalAlpha=.35;ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-26,top+2);ctx.quadraticCurveTo(0,top-3,26,top+2);ctx.stroke();ctx.restore();
 // Target band on the vessel.
 if(isTarget){let ty=34-(target.level/100)*72;ctx.strokeStyle='#fff0b5';ctx.setLineDash([3,3]);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-36,ty);ctx.lineTo(36,ty);ctx.stroke();ctx.setLineDash([])}
 // Pigment bead.
 ctx.fillStyle=p.color;ctx.shadowColor=p.glow;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(0,-52,7,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
 ctx.fillStyle='#dce8d8';ctx.font='600 11px Inter,Arial';ctx.textAlign='center';ctx.fillText(n.name.toUpperCase(),0,84);
 ctx.fillStyle='#a9bba9';ctx.font='10px Inter,Arial';ctx.fillText(Math.round(n.level)+'%',0,98);
 if(sel){ctx.strokeStyle='#e4d4a5';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,61,0,Math.PI*2);ctx.stroke()}
 ctx.restore();
}
function drawGate(){
 const t=currentTarget(),open=targetIndex>0;
 ctx.save();ctx.translate(480,145);
 ctx.strokeStyle='#6e8d69';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-105,48);ctx.lineTo(-105,-35);ctx.quadraticCurveTo(0,-110,105,-35);ctx.lineTo(105,48);ctx.stroke();
 ctx.strokeStyle='#b4c69a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-92,40);ctx.lineTo(-92,-30);ctx.quadraticCurveTo(0,-94,92,-30);ctx.lineTo(92,40);ctx.stroke();
 ctx.fillStyle='#101c15';ctx.fillRect(-70,-6,140,55);
 if(t){ctx.fillStyle=pigments[t.pig].color;ctx.shadowColor=pigments[t.pig].glow;ctx.shadowBlur=16;ctx.fillRect(-54,12,108,8);ctx.shadowBlur=0;ctx.fillStyle='#e8e2c8';ctx.font='600 11px Inter,Arial';ctx.textAlign='center';ctx.fillText('GATE '+(targetIndex+1)+' / '+stages[level].targets.length,0,39);ctx.fillStyle='#aebca8';ctx.font='9px Inter,Arial';ctx.fillText(pigments[t.pig].name+'  ·  '+t.level+'%',0,58)}
 else{ctx.fillStyle='#a7d39c';ctx.textAlign='center';ctx.font='600 12px Inter,Arial';ctx.fillText('NETWORK ALIGNED',0,35)}
 ctx.restore();
}
function drawSentry(){
 const st=stages[level];if(!st.sentry)return;
 ctx.save();ctx.translate(sentryX,366);
 ctx.fillStyle='#101613';ctx.beginPath();ctx.ellipse(0,0,25,32,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#34483a';ctx.beginPath();ctx.arc(0,-23,17,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#d7c18b';ctx.beginPath();ctx.arc(-6,-25,2.5,0,Math.PI*2);ctx.arc(6,-25,2.5,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#647b5d';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-13,8);ctx.lineTo(-23,31);ctx.moveTo(13,8);ctx.lineTo(23,31);ctx.stroke();
 ctx.fillStyle=noise>55?'rgba(220,105,78,.18)':'rgba(172,194,141,.09)';ctx.beginPath();ctx.arc(0,-12,54,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function drawEyes(){
 if(!stages[level].eyes)return;
 for(let i=0;i<3;i++){const x=170+i*310,y=92+Math.sin(time*1.7+i*2)*14;const active=eyeNode===i;
  ctx.save();ctx.translate(x,y);ctx.globalAlpha=active?.95:.42;
  ctx.fillStyle=active?'#d5b87c':'#8da77b';ctx.shadowColor=active?'#f3d08b':'#6b9b69';ctx.shadowBlur=active?22:8;
  ctx.beginPath();ctx.ellipse(0,0,24,11,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#172019';ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f2e7c4';ctx.beginPath();ctx.arc(2,-2,2.5,0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 if(eyeNode>=0){ctx.fillStyle='rgba(231,179,104,.10)';ctx.fillRect(0,0,W,H);ctx.fillStyle='#f3d7a4';ctx.font='600 12px Inter,Arial';ctx.textAlign='center';ctx.fillText('PREDATOR GAZE — REPOSITION!',480,555)}
}
function draw(){
 drawBackground();drawGate();drawEyes();
 nodes.forEach(drawNode);drawSentry();
 // Floating flow arrows / node selection cues.
 nodes.forEach((n,i)=>{ctx.fillStyle=pigments[n.pig].color;ctx.globalAlpha=.65;ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText(n.flow>=0?'↑':'↓',n.x,n.y-83);ctx.globalAlpha=1});
 // HUD strip within the world.
 ctx.fillStyle='rgba(5,13,10,.65)';ctx.fillRect(18,18,220,34);ctx.fillStyle='#dce6d5';ctx.font='10px Inter,Arial';ctx.textAlign='left';ctx.fillText('CHROMATIC VINE NETWORK',30,39);
 ctx.fillStyle='rgba(5,13,10,.65)';ctx.fillRect(720,18,220,34);ctx.fillStyle='#c9d7c6';ctx.textAlign='right';ctx.fillText('GATES '+targetIndex+'/'+stages[level].targets.length,925,39);
 // Noise meter.
 ctx.fillStyle='#14221a';ctx.fillRect(24,565,180,10);ctx.fillStyle=noise>65?'#dc765e':'#c2b17c';ctx.fillRect(24,565,180*noise/100,10);ctx.strokeStyle='#71856d';ctx.strokeRect(24,565,180,10);ctx.fillStyle='#aebca8';ctx.textAlign='left';ctx.font='9px Inter,Arial';ctx.fillText('NOISE',24,557);
}
function tick(ts){
 if(!last)last=ts;const dt=Math.min(.04,(ts-last)/1000);last=ts;
 if(gameState==='playing'){
  time+=dt;noise=Math.max(0,noise-dt*8);
  nodes.forEach((n,i)=>{n.level=Math.max(0,Math.min(100,n.level+n.flow*dt*5));});
  if(stages[level].sentry){sentryX=480+Math.sin(time*.8)*260;if(noise>90)finish(false)}
  if(stages[level].eyes){
   eyeCooldown-=dt;
   if(eyeCooldown<=0&&eyeNode<0){eyeNode=Math.floor(Math.random()*nodes.length);eyeAlert=1.7;eyeCooldown=5+Math.random()*2}
   if(eyeNode>=0){eyeAlert-=dt;if(selected===eyeNode){/* staying in the gaze raises risk */}else{eyeAlert-=dt*.9}
    if(eyeAlert<=0){if(selected===eyeNode)finish(false);else{eyeNode=-1;eyeCooldown=3.5}}
   }
  }
  updateHud();
 }
 draw();requestAnimationFrame(tick);
}
function pointer(e){
 const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
 let best=-1,dist=1e9;nodes.forEach((n,i)=>{const d=Math.hypot(x-n.x,y-n.y);if(d<85&&d<dist){dist=d;best=i}});
 if(best>=0)chooseNode(best);
}
canvas.addEventListener('click',pointer);
window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();
 if(k==='enter'){
  e.preventDefault();
  if(gameState==='intro'){resetStage(0);return}
  if(gameState==='won' && level===0){resetStage(1);return}
  if(gameState==='won' && level===1){resetStage(0);return}
  if(gameState==='lost'){resetStage(level);return}
 }
 if([' ','arrowup','arrowdown'].includes(k))e.preventDefault();
 if(gameState!=='playing')return;
 if(k>='1'&&k<='3')chooseNode(Number(k)-1);
 if(k==='w'||k==='arrowup')changeFlow(.25);
 if(k==='s'||k==='arrowdown')changeFlow(-.25);
 if(k==='q')changePigment(-1);if(k==='e')changePigment(1);
 if(k===' ')openGate();
 if(k==='r')resetStage(level);
});
$('flowUp').onclick=()=>changeFlow(.25);$('flowDown').onclick=()=>changeFlow(-.25);
$('pigmentPrev').onclick=()=>changePigment(-1);$('pigmentNext').onclick=()=>changePigment(1);
$('gateBtn').onclick=openGate;$('restartBtn').onclick=()=>resetStage(level);
$('startBtn').addEventListener('click',()=>resetStage(0));
$('endBtn').onclick=()=>{if(gameState==='won'&&level===0)resetStage(1);else if(gameState==='won'&&level===1)resetStage(0);else resetStage(level)};
$('soundBtn').onclick=()=>{sound=!sound;$('soundBtn').textContent='SOUND: '+(sound?'ON':'OFF')};
requestAnimationFrame(tick);
})();
