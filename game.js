import * as THREE from './vendor/three.module.js';

const frame=document.querySelector('.game-frame');
const byId=id=>document.getElementById(id);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const GOAL=445,RACE_SECONDS=45,ACCELERATION=17,MAX_SPEED=52,DRAG=8;
const startZ=-4,finishZ=startZ-GOAL,lanes=[-8,8];
let running=false,finished=false,accelerating=false,timeLeft=RACE_SECONDS,speed=0,lastFrame=0,currentLane=0,targetLane=0,nitroUntil=0;

const scene=new THREE.Scene();
scene.background=new THREE.Color('#72c6fa');
scene.fog=new THREE.Fog('#b7e6fa',170,760);
const camera=new THREE.PerspectiveCamera(62,1,.1,1100);
camera.position.set(0,10,19);
camera.lookAt(0,.5,-45);
const renderer=new THREE.WebGLRenderer({canvas:byId('gameCanvas'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;

scene.add(new THREE.HemisphereLight(0xc9edff,0x88785a,2.1));
const sun=new THREE.DirectionalLight(0xfff2d5,3.2);sun.position.set(-70,120,60);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=120;sun.shadow.camera.bottom=-120;scene.add(sun);
const fill=new THREE.DirectionalLight(0x8bcfff,.8);fill.position.set(80,45,-180);scene.add(fill);

const mats={
  asphalt:new THREE.MeshStandardMaterial({color:'#454752',roughness:.88}),
  sand:new THREE.MeshStandardMaterial({color:'#e8cf9c',roughness:1}),
  ocean:new THREE.MeshStandardMaterial({color:'#12a7d0',roughness:.32,metalness:.08}),
  grass:new THREE.MeshStandardMaterial({color:'#65a85e',roughness:1}),
  curbRed:new THREE.MeshStandardMaterial({color:'#e9434a',roughness:.7}),
  curbWhite:new THREE.MeshStandardMaterial({color:'#f4f1e9',roughness:.65}),
  line:new THREE.MeshStandardMaterial({color:'#f6f6ee',roughness:.8}),
  rail:new THREE.MeshStandardMaterial({color:'#c6d1d6',metalness:.62,roughness:.35}),
  railDark:new THREE.MeshStandardMaterial({color:'#758791',metalness:.5,roughness:.42}),
  palm:new THREE.MeshStandardMaterial({color:'#287a3d',roughness:.9}),
  trunk:new THREE.MeshStandardMaterial({color:'#8c623d',roughness:1}),
  glass:new THREE.MeshStandardMaterial({color:'#173849',metalness:.3,roughness:.2}),
  blue:new THREE.MeshStandardMaterial({color:'#087ce9',metalness:.32,roughness:.27}),
  blueLight:new THREE.MeshStandardMaterial({color:'#45bbff',metalness:.2,roughness:.25}),
  red:new THREE.MeshStandardMaterial({color:'#e63348',metalness:.3,roughness:.28}),
  tire:new THREE.MeshStandardMaterial({color:'#15191e',roughness:.92}),
  metal:new THREE.MeshStandardMaterial({color:'#343940',metalness:.75,roughness:.3}),
  tail:new THREE.MeshStandardMaterial({color:'#ff1b46',emissive:'#e90026',emissiveIntensity:1.6}),
};
function box(w,h,d,material,x,y,z,parent=scene){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function plane(w,h,material,x,y,z,rotationX=-Math.PI/2){const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);mesh.rotation.x=rotationX;mesh.position.set(x,y,z);mesh.receiveShadow=true;scene.add(mesh);return mesh;}

// Fixed coastal world: the player car moves through it; road and scenery do not scroll.
plane(65,720,mats.sand,-50,-.28,-205);
plane(320,720,mats.grass,181,-.3,-205);
plane(245,720,mats.ocean,-207.5,-.38,-205);
const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(8,24,16),new THREE.MeshBasicMaterial({color:'#fff0b8'}));sunDisc.position.set(-125,76,-235);scene.add(sunDisc);
const cloudMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,transparent:true,opacity:.8});
function addCloud(x,y,z,scale=1){const cloud=new THREE.Group();cloud.position.set(x,y,z);for(const [cx,cy,cz,sx,sy,sz] of [[0,0,0,8,2.8,3.3],[5,1,0,6,3.5,3.2],[-5,.4,1,5.7,2.6,3.4],[1,2.2,-1,5.4,3,3]]){const puff=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),cloudMaterial);puff.position.set(cx,cy,cz);puff.scale.set(sx*scale,sy*scale,sz*scale);cloud.add(puff);}scene.add(cloud);}
addCloud(-72,42,-135,1.2);addCloud(-12,53,-265,.8);addCloud(85,47,-190,1.05);addCloud(145,58,-335,1.25);
box(37,.35,535,mats.asphalt,0,-.17,-205);
// Concrete shoulders and the segmented red/white curb from the supplied reference.
box(2.4,.18,535,mats.railDark,-19.7,.02,-205);box(2.4,.18,535,mats.railDark,19.7,.02,-205);
for(let i=0;i<110;i++){const z=40-i*4.85,mat=i%2?mats.curbWhite:mats.curbRed;box(1.05,.16,4.8,mat,-18.35,.09,z);box(1.05,.16,4.8,mat,18.35,.09,z);}
// Long white lane dashes and the road's subtle center markings.
for(let i=0;i<36;i++)box(.24,.035,7.2,mats.line,0,.025,24-i*14.5);
// Metal safety rails and supports.
for(const side of [-1,1]){box(.34,.34,525,mats.rail,side*21.3,1.1,-205);box(.55,.18,525,mats.railDark,side*21.3,1.48,-205);for(let i=0;i<45;i++)box(.38,1.35,.42,mats.railDark,side*21.3,.62,35-i*12);}

// Repeating low-poly palms.
function addPalm(x,z,scale=1){const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);scene.add(g);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.2,.42,7,7),mats.trunk);trunk.position.y=3.5;trunk.castShadow=true;g.add(trunk);const crownY=7;for(let i=0;i<8;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(1,7,5),mats.palm);leaf.scale.set(.4,.17,3.1);leaf.rotation.y=i*Math.PI/4;leaf.rotation.x=-.22;leaf.position.set(Math.sin(i*Math.PI/4)*1.35,crownY-.1,Math.cos(i*Math.PI/4)*1.35);leaf.castShadow=true;g.add(leaf);}const coconuts=new THREE.Mesh(new THREE.SphereGeometry(.42,8,6),new THREE.MeshStandardMaterial({color:'#72502f',roughness:.9}));coconuts.position.set(0,crownY,0);g.add(coconuts);}
for(let i=0;i<16;i++){const z=20-i*31;addPalm(-27-(i%3)*2,z,.75+(i%4)*.12);if(i%2===0)addPalm(27+(i%3)*2,z-9,.7+(i%4)*.12);}

// A distant beach city skyline with simple window bands.
const buildingColors=['#658eae','#779eb8','#47779c','#8ba9bb','#46698d','#7892a3'];
for(let i=0;i<25;i++){const z=12-i*21,x=37+(i%4)*9,height=12+((i*17)%34),w=7+(i%3)*2;const building=new THREE.Mesh(new THREE.BoxGeometry(w,height,8),new THREE.MeshStandardMaterial({color:buildingColors[i%buildingColors.length],roughness:.8}));building.position.set(x,height/2-.25,z);building.castShadow=true;scene.add(building);for(let row=0;row<Math.floor(height/4);row++){const windows=new THREE.Mesh(new THREE.BoxGeometry(w*.7,.22,.05),new THREE.MeshStandardMaterial({color:'#bde9ff',emissive:'#73b9e8',emissiveIntensity:.22}));windows.position.set(x,height/2-.25-height*.15-row*2.7,z+4.03);scene.add(windows);}}
// Banners on roadside poles.
for(const [x,z,color] of [[-23,-80,'#e94b55'],[23,-145,'#f0bd31']]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,8,8),mats.railDark);pole.position.set(x,4,z);scene.add(pole);const flag=new THREE.Mesh(new THREE.PlaneGeometry(3.2,5),new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:.8}));flag.position.set(x+1.45,5.5,z);scene.add(flag);}
// Small sailboat silhouette on the water.
box(6,.45,1.6,new THREE.MeshStandardMaterial({color:'#f2f1df'}),-105,.2,-118);box(.13,8,.13,mats.railDark,-105,4.3,-118);const sail=new THREE.Mesh(new THREE.ConeGeometry(2.7,6,3),new THREE.MeshStandardMaterial({color:'#f8f6e9',side:THREE.DoubleSide}));sail.position.set(-106.6,4.5,-118);sail.rotation.z=Math.PI/2;scene.add(sail);

// Checkered finish arch well down the straight road.
box(.8,8,.8,mats.railDark,-18.2,4,finishZ);box(.8,8,.8,mats.railDark,18.2,4,finishZ);box(37,.85,1.2,mats.railDark,0,8,finishZ);
for(let row=0;row<2;row++)for(let col=0;col<22;col++){const material=(row+col)%2?mats.curbWhite:new THREE.MeshStandardMaterial({color:'#1c2733',roughness:.8});box(1.65,.85,1.3,material,-17.3+col*1.65,8.25+row*.87,finishZ+1);}
for(let i=0;i<37;i++)box(1,.06,2,i%2?mats.curbWhite:mats.metal,-18+i,0,finishZ+5);

// Glowing road pickups like the blue speed chevrons and gold bolt in the image.
const pickups=[];
function addPickup(lane,z,kind){const x=lanes[lane],isNitro=kind==='nitro',color=isNitro?'#ffd22c':'#00bfff',emissive=isNitro?'#ffae00':'#00aaff',g=new THREE.Group();g.position.set(x,.2,z);g.userData={lane,kind,collected:false};scene.add(g);const glowMat=new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:1.8,roughness:.25});const ring=new THREE.Mesh(new THREE.TorusGeometry(2.3,.16,8,40),glowMat);ring.rotation.x=-Math.PI/2;ring.position.y=.15;g.add(ring);if(kind==='boost'){for(let i=0;i<2;i++){const arrow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.4,3),glowMat);arrow.rotation.x=Math.PI/2;arrow.position.set(0,1.8+i*1.65,0);g.add(arrow);}}else{const shape=new THREE.Shape();shape.moveTo(-.3,2.5);shape.lineTo(1.1,.2);shape.lineTo(.25,.2);shape.lineTo(.75,-2.5);shape.lineTo(-1.1,.1);shape.lineTo(-.25,.1);shape.closePath();const bolt=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.45,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:1}),glowMat);bolt.position.y=2.2;g.add(bolt);}pickups.push(g);}
addPickup(0,startZ-34,'boost');addPickup(1,startZ-86,'nitro');addPickup(0,startZ-150,'nitro');addPickup(1,startZ-225,'boost');addPickup(0,startZ-315,'boost');

function makeCar(colorMat,accentMat,withLights=true){const car=new THREE.Group();car.userData.wheels=[];
  // Sculpted lower shell: the wider shoulders taper into a low nose and rear deck.
  const bottom=[[-.9,.43,-2.8],[.9,.43,-2.8],[1.38,.43,-1.9],[1.4,.43,1.4],[1.1,.43,2.65],[-1.1,.43,2.65],[-1.4,.43,1.4],[-1.38,.43,-1.9]];
  const top=[[-.72,.82,-2.55],[.72,.82,-2.55],[1.08,1.02,-1.65],[1.13,1.02,1.25],[.87,.94,2.38],[-.87,.94,2.38],[-1.13,1.02,1.25],[-1.08,1.02,-1.65]];
  const vertices=[];for(let i=0;i<8;i++){const j=(i+1)%8;vertices.push(...bottom[i],...bottom[j],...top[j],...bottom[i],...top[j],...top[i]);}
  for(let i=1;i<7;i++)vertices.push(...top[0],...top[i],...top[i+1]);
  const shellGeometry=new THREE.BufferGeometry();shellGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));shellGeometry.computeVertexNormals();const shell=new THREE.Mesh(shellGeometry,colorMat);shell.material.side=THREE.DoubleSide;shell.castShadow=true;car.add(shell);
  const cabinPaint=new THREE.Mesh(new THREE.BoxGeometry(1.75,.68,2.02),colorMat);cabinPaint.position.set(0,1.25,-.02);car.add(cabinPaint);
  const glassMat=new THREE.MeshStandardMaterial({color:'#10283b',metalness:.36,roughness:.16});
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.5,.15,1.42),colorMat);roof.position.set(0,1.68,-.02);car.add(roof);
  // Tinted rear/front windows, side glass, blue pillars and rear deck.
  const rearGlass=new THREE.Mesh(new THREE.BoxGeometry(1.35,.055,.7),glassMat);rearGlass.position.set(0,1.49,1.01);rearGlass.rotation.x=-.12;car.add(rearGlass);
  const frontGlass=new THREE.Mesh(new THREE.BoxGeometry(1.36,.055,.68),glassMat);frontGlass.position.set(0,1.5,-1.04);frontGlass.rotation.x=.14;car.add(frontGlass);
  for(const side of [-1,1]){const sideGlass=new THREE.Mesh(new THREE.BoxGeometry(.045,.34,1.25),glassMat);sideGlass.position.set(side*.89,1.35,-.03);car.add(sideGlass);const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.3,24),mats.tire);wheel.rotation.z=Math.PI/2;wheel.position.set(side*1.25,.43,-1.65);wheel.castShadow=true;car.add(wheel);const rearWheel=wheel.clone();rearWheel.position.z=1.62;car.add(rearWheel);car.userData.wheels.push(wheel,rearWheel);const mirror=new THREE.Mesh(new THREE.BoxGeometry(.32,.14,.38),colorMat);mirror.position.set(side*1.3,1.06,-.8);car.add(mirror);}
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.35,.2,.22),mats.metal);bumper.position.set(0,.48,2.66);car.add(bumper);
  if(withLights){for(const x of [-.83,.83]){const taillight=new THREE.Mesh(new THREE.BoxGeometry(.72,.16,.07),new THREE.MeshStandardMaterial({color:'#ff244c',emissive:'#fa0028',emissiveIntensity:2.2}));taillight.position.set(x,.85,2.67);car.add(taillight);}const spoiler=new THREE.Mesh(new THREE.BoxGeometry(2.05,.1,.25),accentMat);spoiler.position.set(0,1.18,2.31);car.add(spoiler);}
  car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return car;}
const playerCar=makeCar(mats.blue,mats.blueLight,true);playerCar.scale.set(2.2,1.15,2.2);playerCar.position.set(lanes[0],0,startZ);scene.add(playerCar);

// Fixed chase-style view, close to the supplied third-person composition.
function resize(){const rect=frame.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();}
function setMessage(text){byId('raceMessage').textContent=text;}
function updateHud(){const distance=clamp(startZ-playerCar.position.z,0,GOAL);byId('distance').innerHTML=`${Math.floor(distance)} <i>/ ${GOAL}</i>`;byId('timer').textContent=running?`00:${String(Math.max(0,Math.ceil(timeLeft))).padStart(2,'0')}`:'--:--';byId('laneStatus').textContent=`LANE ${currentLane+1}`;byId('laneLeft').classList.toggle('active',currentLane===0);byId('laneRight').classList.toggle('active',currentLane===1);byId('driverStatus').textContent=finished?'Finish line reached!':running?`${Math.round(speed*3.6)} km/h · ${accelerating?'accelerating':'coasting'}`:'Ready at the starting line';}
function changeLane(lane){if(lane<0||lane>1||lane===currentLane)return;currentLane=lane;targetLane=lane;setMessage(`Moving to lane ${lane+1} — collect the glowing pickups!`);updateHud();}
function collectPickups(now){for(const pickup of pickups){if(pickup.userData.collected)continue;pickup.rotation.y+=.012;pickup.position.y=.2+Math.sin(now*.003+pickup.position.z)*.3;if(Math.abs(playerCar.position.z-pickup.position.z)<4.5&&Math.abs(playerCar.position.x-pickup.position.x)<4.5){pickup.userData.collected=true;pickup.visible=false;if(pickup.userData.kind==='boost'){speed=Math.min(MAX_SPEED,speed+18);setMessage('⚡ Speed boost collected!');}else{nitroUntil=now+4200;setMessage('⚡ Nitro collected — extra speed for a few seconds!');}updateHud();}}}
function startDriving(){if(finished)return;accelerating=true;if(!running){running=true;setMessage('Hold Space to accelerate. Change lanes to collect the glowing boosts.');}byId('driveButton').classList.add('pressed');updateHud();}
function stopDriving(){accelerating=false;byId('driveButton').classList.remove('pressed');}
function finishRace(){running=false;finished=true;accelerating=false;speed=0;stopDriving();byId('driveButton').disabled=true;byId('driveButton').textContent='FINISHED';setMessage('🏁 You reached the Beachside Finish Line!');updateHud();}
function resetRace(){running=false;finished=false;accelerating=false;speed=0;timeLeft=RACE_SECONDS;currentLane=0;targetLane=0;playerCar.position.set(lanes[0],0,startZ);nitroUntil=0;for(const pickup of pickups){pickup.userData.collected=false;pickup.visible=true;}byId('driveButton').disabled=false;byId('driveButton').innerHTML='ACCELERATE <kbd>SPACE</kbd>';setMessage('Hold Accelerate or Space. Use ← / → to switch lanes.');updateHud();}
function frameLoop(now){const dt=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;if(running&&!finished){const boosted=now<nitroUntil;const maxSpeed=MAX_SPEED*(boosted?1.65:1);speed=accelerating?Math.min(maxSpeed,speed+ACCELERATION*(boosted?1.35:1)*dt):Math.max(0,speed-DRAG*dt);playerCar.position.z-=speed*dt;playerCar.position.x+=(lanes[targetLane]-playerCar.position.x)*Math.min(1,dt*8);playerCar.position.y=.025+Math.sin(now*.012)*.035*(speed/MAX_SPEED);for(const wheel of playerCar.userData.wheels)wheel.rotation.x-=speed*dt*1.8;collectPickups(now);timeLeft=Math.max(0,timeLeft-dt);if(startZ-playerCar.position.z>=GOAL)finishRace();else if(timeLeft<=0){running=false;stopDriving();speed=0;setMessage('Time is up — reset to race again.');updateHud();}if(running)updateHud();}else{playerCar.position.x+=(lanes[targetLane]-playerCar.position.x)*Math.min(1,dt*8);}const cameraZ=playerCar.position.z+21;camera.position.z+=(cameraZ-camera.position.z)*Math.min(1,dt*5);camera.position.x+=(playerCar.position.x*.45-camera.position.x)*Math.min(1,dt*4);camera.lookAt(playerCar.position.x*.35,1.2,playerCar.position.z-45);renderer.render(scene,camera);requestAnimationFrame(frameLoop);}

const driveButton=byId('driveButton');driveButton.addEventListener('pointerdown',event=>{if(event.button!==undefined&&event.button!==0)return;event.preventDefault();driveButton.setPointerCapture?.(event.pointerId);startDriving();});driveButton.addEventListener('pointerup',stopDriving);driveButton.addEventListener('pointercancel',stopDriving);driveButton.addEventListener('lostpointercapture',stopDriving);
byId('laneLeft').addEventListener('click',()=>changeLane(0));byId('laneRight').addEventListener('click',()=>changeLane(1));
byId('resetButton').addEventListener('click',resetRace);
document.addEventListener('keydown',event=>{if(event.code==='Space'){event.preventDefault();if(!event.repeat)startDriving();}if(event.key==='ArrowLeft'||event.key.toLowerCase()==='a')changeLane(0);if(event.key==='ArrowRight'||event.key.toLowerCase()==='d')changeLane(1);if(event.key==='Enter'&&finished)resetRace();});document.addEventListener('keyup',event=>{if(event.code==='Space')stopDriving();});window.addEventListener('blur',stopDriving);window.addEventListener('resize',resize);
resize();updateHud();renderer.render(scene,camera);requestAnimationFrame(frameLoop);
