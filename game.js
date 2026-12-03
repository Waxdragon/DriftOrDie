(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const frame = document.querySelector('.game-frame');
  const byId = (id) => document.getElementById(id);
  const FINISH = 40;
  const DURATION = 45;
  const BEAT_MS = 850;
  const teams = {
    blue: { progress: 0, inputs: new Set(), feedback: '4 players ready', lane: -0.2, color: '#087cf0', trim: '#64d7ff' },
    red: { progress: 0, inputs: new Set(), feedback: '4 players ready', lane: 0.2, color: '#ec3c4f', trim: '#ff9d85' },
  };
  const driveKeys = { a: ['blue','p1'], s: ['blue','p2'], d: ['blue','p3'], f: ['blue','p4'], j: ['red','p1'], k: ['red','p2'], l: ['red','p3'], ';': ['red','p4'] };
  const voteKeys = { q: ['blue','boost'], w: ['blue','skid'], o: ['red','boost'], p: ['red','skid'] };
  let width = 0, height = 0, dpr = 1, running = false, seconds = DURATION;
  let beatTimer = null, startAt = 0, nextPowerup = 0, powerupUntil = 0;
  let activeDrop = false, pressed = new Set(), noticeUntil = 0, notice = 'Both teams must coordinate their taps to accelerate!';
  let lastFrame = 0;

  function resize() {
    const rect = frame.getBoundingClientRect();
    width = rect.width; height = rect.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    draw();
  }
  function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
  function path(points,fill,stroke,lineWidth=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}}
  function roundedRect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}}
  function roadPoint(t,offset=0){const y=height*.405+t*(height*.64);const half=width*(.055+.43*t);return{x:width*.5+offset*half,y,half};}
  function drawCloud(x,y,s){ctx.fillStyle='#ffffffb8';ctx.beginPath();ctx.ellipse(x,y,s*1.2,s*.36,0,0,Math.PI*2);ctx.ellipse(x-s*.48,y+2,s*.53,s*.32,0,0,Math.PI*2);ctx.ellipse(x+s*.32,y-s*.12,s*.63,s*.44,0,0,Math.PI*2);ctx.fill();}
  function drawPalm(x,y,s){ctx.save();ctx.translate(x,y);ctx.fillStyle='#88613e';ctx.beginPath();ctx.moveTo(-s*.05,0);ctx.quadraticCurveTo(-s*.22,-s*.58,-s*.13,-s);ctx.lineTo(s*.02,-s);ctx.quadraticCurveTo(-s*.1,-s*.42,s*.13,0);ctx.fill();ctx.fillStyle='#258746';for(let i=0;i<7;i++){const a=-Math.PI*.92+i*Math.PI*1.84/6;ctx.save();ctx.rotate(a);ctx.beginPath();ctx.ellipse(0,-s*.98,s*.38,s*.105,0,0,Math.PI*2);ctx.fill();ctx.restore();}ctx.fillStyle='#79502e';ctx.beginPath();ctx.arc(0,-s*.98,s*.11,0,Math.PI*2);ctx.fill();ctx.restore();}
  function drawBuilding(x,base,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,base-h,w,h);ctx.fillStyle='#c5e8ff80';for(let y=base-h+8;y<base-7;y+=13)for(let xx=x+5;xx<x+w-3;xx+=11)ctx.fillRect(xx,y,4,5);}
  function drawBackdrop(){
    const sky=ctx.createLinearGradient(0,0,0,height*.54);sky.addColorStop(0,'#279bec');sky.addColorStop(.72,'#8edbff');sky.addColorStop(1,'#e5faff');ctx.fillStyle=sky;ctx.fillRect(0,0,width,height*.6);
    ctx.fillStyle='#fff2bd';ctx.beginPath();ctx.arc(width*.83,height*.12,Math.min(width,height)*.045,0,Math.PI*2);ctx.fill();ctx.shadowColor='#fff1af';ctx.shadowBlur=30;ctx.fill();ctx.shadowBlur=0;
    drawCloud(width*.12,height*.16,width*.075);drawCloud(width*.7,height*.25,width*.062);drawCloud(width*.38,height*.21,width*.044);
    const hz=height*.405;
    const ocean=ctx.createLinearGradient(0,hz,0,height*.83);ocean.addColorStop(0,'#38bed8');ocean.addColorStop(1,'#087fb5');ctx.fillStyle=ocean;ctx.fillRect(0,hz,width*.31,height*.47);
    for(let i=0;i<9;i++){const y=hz+10+i*height*.038;ctx.strokeStyle=`rgba(218,250,255,${.12+i*.009})`;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width*.31,y);ctx.stroke();}
    ctx.fillStyle='#f0d298';ctx.beginPath();ctx.moveTo(0,hz+height*.045);ctx.lineTo(width*.33,hz+height*.035);ctx.lineTo(width*.12,height);ctx.lineTo(0,height);ctx.fill();
    ctx.fillStyle='#7cbd72';ctx.beginPath();ctx.moveTo(width*.61,hz+height*.035);ctx.lineTo(width,hz+height*.02);ctx.lineTo(width,height);ctx.lineTo(width*.91,height);ctx.fill();
    const buildings=['#6e9dbd','#7598b2','#477ba4','#8ba9bc','#466d96','#7692a6'];
    for(let i=0;i<16;i++){const x=width*.62+i*width*.027;const bh=height*(.07+((i*37)%79)/100);drawBuilding(x,hz+height*.04,width*.022,bh,buildings[i%buildings.length]);}
    drawPalm(width*.19,hz+height*.06,height*.24);drawPalm(width*.36,hz+height*.04,height*.13);drawPalm(width*.6,hz+height*.05,height*.13);drawPalm(width*.87,hz+height*.07,height*.25);
  }
  function drawFinishArch(){
    const archW=width*.115,archY=height*.405+height*.016,archH=height*.105,tile=width*.011;
    ctx.fillStyle='#273d56';ctx.fillRect(width*.5-archW/2,archY,archW,height*.012);ctx.fillRect(width*.5-archW/2,archY,3,archH);ctx.fillRect(width*.5+archW/2-3,archY,3,archH);
    for(let r=0;r<2;r++)for(let c=0;c<10;c++){ctx.fillStyle=(r+c)%2?'#fff':'#192b40';ctx.fillRect(width*.5-archW/2+c*tile,archY+r*tile,tile,tile);}
  }
  function drawRoad(){
    const t0=0,t1=1,left0=roadPoint(t0,-1),right0=roadPoint(t0,1),left1=roadPoint(t1,-1),right1=roadPoint(t1,1);
    path([[left0.x,left0.y],[right0.x,right0.y],[right1.x,right1.y],[left1.x,left1.y]],'#555561');
    // Shoulder strips and red/white beachside curbs.
    path([[roadPoint(0,-1).x,roadPoint(0,-1).y],[roadPoint(0,-1.08).x,roadPoint(0,-1.08).y],[roadPoint(1,-1.08).x,roadPoint(1,-1.08).y],[roadPoint(1,-1).x,roadPoint(1,-1).y]],'#e6d1a9');
    path([[roadPoint(0,1).x,roadPoint(0,1).y],[roadPoint(0,1.08).x,roadPoint(0,1.08).y],[roadPoint(1,1.08).x,roadPoint(1,1.08).y],[roadPoint(1,1).x,roadPoint(1,1).y]],'#ddcfad');
    const offset=(running?((seconds*1.25)%1):0);
    for(let i=0;i<18;i++){
      const a=((i/18+offset)%1),b=Math.min(1,a+.014+.03*a);
      for(const side of [-1,1]){const pa=roadPoint(a,side),pb=roadPoint(b,side);ctx.strokeStyle=i%2?'#f4eee0':'#e9474d';ctx.lineWidth=1+7*a;ctx.beginPath();ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);ctx.stroke();}
    }
    // Dashed white lane dividers flowing toward the camera.
    for(let lane=1;lane<=3;lane++)for(let i=0;i<13;i++){
      let t=((i/13+offset*1.12)%1);const p=roadPoint(t,-1+lane*.5);const dash=2+16*t;ctx.strokeStyle='#fff9';ctx.lineWidth=1+2*t;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y+dash);ctx.stroke();
    }
    // Guardrails and posts converge at the horizon.
    for(const side of [-1,1]){ctx.strokeStyle='#e9eef2';ctx.lineWidth=2+5;ctx.beginPath();for(let i=0;i<=20;i++){const p=roadPoint(i/20,side*1.05);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}ctx.stroke();ctx.strokeStyle='#667987';ctx.lineWidth=1.4;ctx.beginPath();for(let i=0;i<=20;i++){const p=roadPoint(i/20,side*1.05);i?ctx.lineTo(p.x,p.y-5-p.y*.012):ctx.moveTo(p.x,p.y-5-p.y*.012);}ctx.stroke();
      for(let i=0;i<11;i++){const t=((i/11+offset*.8)%1);const p=roadPoint(t,side*1.05);ctx.fillStyle='#7a8790';ctx.fillRect(p.x-1,p.y-2,2+4*t,8+8*t);}}
    // Moving road sheen and subtle lane shadows.
    const sheen=ctx.createLinearGradient(0,height*.4,0,height);sheen.addColorStop(0,'#ffffff0a');sheen.addColorStop(.5,'#ffffff10');sheen.addColorStop(1,'#22243313');ctx.fillStyle=sheen;ctx.fillRect(width*.07,height*.41,width*.86,height*.59);
  }
  function drawTreeLine(){
    const scroll=(running?(seconds*1.25)%1:0);
    for(let i=0;i<5;i++){const t=((i/5+scroll)%1);if(t<.12)continue;const scale=.10+.50*t;const pL=roadPoint(t,-1.38),pR=roadPoint(t,1.34);drawPalm(pL.x-width*.045*t,pL.y+height*.008*t,height*.16*scale);if(i%2===0)drawPalm(pR.x+width*.04*t,pR.y+height*.008*t,height*.15*scale);}
  }
  function drawCar(team,t){
    const state=teams[team],p=roadPoint(clamp(t,.36,.89),state.lane);const w=width*(.048+.115*clamp(t,.36,.89)),h=w*.49,x=p.x,y=p.y;
    ctx.save();ctx.translate(x,y);ctx.scale(w/100,h/49);
    // Ground shadow and wheels.
    ctx.fillStyle='#11182770';ctx.beginPath();ctx.ellipse(0,4,55,18,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#17202a';roundedRect(-47,-2,17,37,6,'#202734');roundedRect(30,-2,17,37,6,'#202734');
    // Rear body.
    const grad=ctx.createLinearGradient(0,-36,0,28);grad.addColorStop(0,state.trim);grad.addColorStop(.27,state.color);grad.addColorStop(1,team==='blue'?'#064da7':'#9d1738');
    path([[-38,23],[-46,6],[-40,-17],[-25,-29],[25,-29],[40,-17],[46,6],[38,23]],grad,'#ffffff60',1.3);
    // Rear window, spoiler and deck highlights.
    path([[-25,-24],[-18,-34],[18,-34],[25,-24],[19,-11],[-19,-11]],'#26374c','#96ddff70',1.2);
    ctx.fillStyle=team==='blue'?'#56d8ff':'#ffbd9d';ctx.fillRect(-35,-18,70,3);
    ctx.fillStyle='#252d3a';ctx.fillRect(-39,17,78,7);
    // Tail lamps.
    ctx.shadowColor=team==='blue'?'#ff496c':'#ff334c';ctx.shadowBlur=10;ctx.fillStyle='#ff415f';roundedRect(-38,2,23,7,3,'#ff355d');roundedRect(15,2,23,7,3,'#ff355d');ctx.shadowBlur=0;
    ctx.fillStyle='#f6fcff';ctx.fillRect(-6,19,12,3);ctx.restore();
  }
  function drawPowerup(){
    if(!activeDrop)return;const t=.62,side=teams.blue.progress>teams.red.progress?-.65:.65,p=roadPoint(t,side),pulse=1+Math.sin(performance.now()/100)*.09;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(pulse,pulse);ctx.shadowColor='#ffe454';ctx.shadowBlur=22;ctx.fillStyle='#ffd62e';ctx.beginPath();ctx.ellipse(0,13,35,8,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.font=`900 ${Math.max(20,width*.028)}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.strokeStyle='#f3a900';ctx.lineWidth=4;ctx.strokeText('⚡',0,-8);ctx.fillText('⚡',0,-8);ctx.restore();
  }
  function draw(){
    if(!width||!height)return;ctx.clearRect(0,0,width,height);drawBackdrop();drawRoad();drawTreeLine();
    drawFinishArch();
    const diff=teams.red.progress-teams.blue.progress;
    // Shared chase-camera composition: the player's car is close, the rival is farther up the road.
    const blueT=.62+clamp(-diff*.003,-.12,.12);const redT=.13+clamp(diff*.003,-.08,.12);
    drawPowerup();drawCar('red',redT);drawCar('blue',blueT);
    // Large bright track pickups / speed arrows echo the supplied game reference.
    if(!activeDrop&&running){const p=roadPoint(.59,-.64);ctx.save();ctx.globalAlpha=.75;ctx.fillStyle='#11d7ff';ctx.shadowColor='#00dfff';ctx.shadowBlur=15;ctx.font=`bold ${Math.max(20,width*.035)}px Arial`;ctx.textAlign='center';ctx.fillText('»',p.x,p.y);ctx.restore();}
  }
  function say(message,ms=1900){notice=message;noticeUntil=performance.now()+ms;byId('raceMessage').textContent=message;}
  function updateHud(){byId('blueScore').textContent=`${Math.min(FINISH,teams.blue.progress)} / ${FINISH}`;byId('redScore').textContent=`${Math.min(FINISH,teams.red.progress)} / ${FINISH}`;byId('blueFeedback').textContent=teams.blue.feedback;byId('redFeedback').textContent=teams.red.feedback;byId('timer').textContent=`00:${String(Math.max(0,Math.ceil(seconds))).padStart(2,'0')}`;}
  function endRace(winner,reason){if(!running)return;running=false;activeDrop=false;clearTimeout(beatTimer);beatTimer=null;byId('startButton').textContent='RACE AGAIN';byId('startButton').classList.remove('hidden');if(winner==='tie')say(`PHOTO FINISH — IT'S A TIE! ${reason}`,6000);else say(`${winner.toUpperCase()} TEAM WINS! ${reason}`,6000);draw();}
  function applyBeat(){beatTimer=null;for(const team of ['blue','red']){const count=teams[team].inputs.size;if(count>=3){const amount=count===4?2:1;teams[team].progress+=amount;teams[team].feedback=`${count}/4 together — +${amount} race ${amount===1?'unit':'units'}!`;}else if(count>0){teams[team].feedback=`${count}/4 tapped — need 3 to move.`;}teams[team].inputs.clear();}updateHud();draw();for(const team of ['blue','red'])if(teams[team].progress>=FINISH){endRace(team,'first across the finish line');return;}}
  function drive(team,player){if(!running)return;teams[team].inputs.add(player);teams[team].feedback=`${teams[team].inputs.size}/4 players tapping together…`;updateHud();if(!beatTimer)beatTimer=setTimeout(applyBeat,BEAT_MS);}
  function launchPowerup(){if(!running||activeDrop)return;activeDrop=true;powerupUntil=performance.now()+3000;say('POWER-UP DROP! 3 of 4 teammates choose Boost or Skid!',3000);draw();}
  function vote(team,choice){if(!running||!activeDrop||performance.now()>powerupUntil)return;const key=`${team}-${choice}`;const old=window.voteCount||{};old[key]=(old[key]||0)+1;window.voteCount=old;toast(`${team.toUpperCase()} vote: ${choice.toUpperCase()} (${Math.min(4,old[key])}/4)`);if(old[key]>=3){activeDrop=false;clearTimeout(window.powerupTimer);window.voteCount={};if(choice==='boost'){teams[team].progress+=4;teams[team].feedback='⚡ BOOST! +4 race units';say(`${team.toUpperCase()} TEAM BOOSTED AHEAD!`);}else{const other=team==='blue'?'red':'blue';teams[other].progress=Math.max(0,teams[other].progress-3);teams[team].feedback='🌀 SKID! Opponent slowed';teams[other].feedback='Skidded by the other team — −3 units';say(`${team.toUpperCase()} TEAM SKIDDED THE OPPONENT!`);}updateHud();draw();for(const side of ['blue','red'])if(teams[side].progress>=FINISH){endRace(side,'after a power-up');return;}}}
  function toast(message){const node=byId('toast');node.textContent=message;node.classList.add('show');clearTimeout(node._timer);node._timer=setTimeout(()=>node.classList.remove('show'),1400);}
  function start(){clearTimeout(beatTimer);clearTimeout(window.powerupTimer);beatTimer=null;window.voteCount={};for(const team of ['blue','red']){teams[team].progress=0;teams[team].inputs.clear();teams[team].feedback='Ready — coordinate your first tap!';}running=true;activeDrop=false;seconds=DURATION;startAt=performance.now();nextPowerup=startAt+6500;byId('startButton').classList.add('hidden');say('GO! Tap together to accelerate your team car.',2200);updateHud();draw();}
  function frameLoop(now){const dt=lastFrame?Math.min((now-lastFrame)/1000,.08):0;lastFrame=now;if(running){seconds-=dt;if(seconds<=0){seconds=0;const diff=teams.blue.progress-teams.red.progress;endRace(diff===0?'tie':diff>0?'blue':'red','most distance when the timer ended');}else if(!activeDrop&&now>=nextPowerup){launchPowerup();}else if(activeDrop&&now>=powerupUntil){activeDrop=false;window.voteCount={};say('Power-up missed — stay focused on the finish!',1600);nextPowerup=now+8000;}if(now>noticeUntil&& !activeDrop)byId('raceMessage').textContent='Reach the Finish Line!';updateHud();draw();}requestAnimationFrame(frameLoop);}
  document.addEventListener('keydown',(event)=>{const key=event.key.toLowerCase();if(key==='enter'&&!event.repeat){event.preventDefault();if(!running)start();return;}if(pressed.has(key))return;pressed.add(key);if(driveKeys[key]){event.preventDefault();drive(...driveKeys[key]);}if(voteKeys[key]){event.preventDefault();vote(...voteKeys[key]);}});
  document.addEventListener('keyup',(event)=>pressed.delete(event.key.toLowerCase()));window.addEventListener('blur',()=>pressed.clear());window.addEventListener('resize',resize);byId('startButton').addEventListener('click',start);
  resize();updateHud();requestAnimationFrame(frameLoop);
})();
